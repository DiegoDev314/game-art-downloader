import {isAbortError} from '../domain/AppError.ts';
import type {LanguageSearchContext, OlderArtOutcome, OlderArtRequest, OlderArtSearch} from '../domain/ExtractionResult.ts';
import type {ArtVersion, DiscoveredImage} from '../domain/ImageAsset.ts';
import type {HttpClient, HttpProbe, HttpRequestOptions} from '../ports/HttpClient.ts';
import type {ImageExtractor} from '../ports/ImageProvider.ts';
import {cdxQueryUrl, type MonthlyCaptures, monthsByRecency, parseCaptureTimes, parseSparkline, rawSnapshotUrl, snapshotDate, sparklineUrl} from '../utils/archive.ts';
import {ArchivedHttpClient} from './ArchivedHttpClient.ts';
import {type ArchiveRetryOptions, ArchiveSources, isJson, readArchiveText} from './archiveRequests.ts';

/**
 * Search of older art in the copies of the page of a game that the Internet Archive kept, for
 * the stores whose images have their own address for each version (PlayStation, Nintendo): an
 * old page names the old art, and the store usually still has it.
 *
 * 1. The counts of captures of the page per month (the "sparkline" of the Wayback Machine) tell
 *    which months the archive has. For a range of days (`OlderArtRequest.range`), the CDX server
 *    lists instead the first capture of each day of the range.
 * 2. The page of each month (the capture nearest to the 15th), or of each day of the range, is
 *    read by the provider of the page itself, as it reads a snapshot that the user gives
 *    (`isArchive`), without other pages (`pageOnly`): the most recent first, because the art that
 *    the store replaced last is the one that the user misses first.
 * 3. Each image that the result does not have yet is checked on the store, and else taken from
 *    the archive, at the time of the page. It is dated by the oldest page that shows it: when an
 *    older page is read later, the image is given again with that date.
 *
 * As in the search of Steam, every request to the archive is tried again for minutes, a page
 * that still fails is left for a later search, and images are given as soon as they are found.
 */

/** The page whose archived copies are read. */
export interface ArchivedPagesTarget {
	/** Provider of the page: it reads the archived copies too. */
	readonly extractor: ImageExtractor;
	/** URL of the page, as the provider received it. */
	readonly url: URL;
	/** Address that the provider downloads for that page: the archive keys its captures by it. */
	readonly pageUrl: string;
	/** Ids of the images that the result already has: they are not checked again. */
	readonly knownIds: Iterable<string>;
	/**
	 * Store of the page, when it is the page of the game in the store of another language: the
	 * images found carry it, like the images of the search in other languages.
	 */
	readonly locale?: string;
}

/** One capture per day: art rarely changes twice in a day, and a busy page is captured many times. */
const CAPTURES_PER_DAY = 'timestamp:8';

/** A day of a range (`YYYY-MM-DD`) as the CDX server reads it (`YYYYMMDD`, the whole day). */
function archiveDay(day: string): string {
	return day.replaceAll('-', '');
}

/** Implementation of the search; see the description of this module. */
export class ArchivedPagesOlderArtSearch implements OlderArtSearch {
	readonly byDate = true;
	readonly #target: ArchivedPagesTarget;
	readonly #retry: ArchiveRetryOptions;
	readonly #sources = new ArchiveSources();
	/** Ids of the images of the result. */
	readonly #known: Set<string>;
	/** Images found, by id, with the date of the oldest page that shows them. */
	readonly #found = new Map<string, DiscoveredImage>();
	/** Months of captures of the page, once known. */
	#months: readonly MonthlyCaptures[] | null = null;
	/** Captures of each range of days listed (key `captures:<from>/<to>`), the most recent first. */
	readonly #rangeCaptures = new Map<string, readonly string[]>();

	constructor(target: ArchivedPagesTarget, retry: ArchiveRetryOptions = {}) {
		this.#target = target;
		this.#retry = retry;
		this.#known = new Set(target.knownIds);
	}

	async search(context: LanguageSearchContext, request?: OlderArtRequest): Promise<OlderArtOutcome> {
		const {http, signal, stopSignal, onImages} = context;
		// Images added to the result since (other stores, other searches) are not checked again. The
		// images that this search found stay out: an older page can still date them earlier.
		for (const id of request?.knownIds ?? []) if (!this.#found.has(id)) this.#known.add(id);
		const {extractor, url, pageUrl} = this.#target;
		const images: DiscoveredImage[] = [];
		const range = request?.range;
		const rangeKey = range ? `captures:${range.from}/${range.to}` : null;
		const pagesBefore = rangeKey ? this.#rangeCaptures.get(rangeKey) : this.#months;
		const run = this.#sources.start(context, 1 + (pagesBefore?.length ?? 0));
		const read = (address: string) => readArchiveText(http, address, {
			...this.#retry,
			signal,
			stopSignal,
			isComplete: address.includes('/web/') ? (text) => text.length > 0 : isJson,
			onRetry: (seconds) => run.report(seconds),
		});

		let timestamps: readonly string[];
		if (range && rangeKey) {
			await run.runAll([{
				key: rangeKey,
				run: async () => {
					const listed = parseCaptureTimes(await read(cdxQueryUrl({
						url: pageUrl,
						fields: ['timestamp'],
						filters: ['statuscode:200'],
						collapse: CAPTURES_PER_DAY,
						from: archiveDay(range.from),
						to: archiveDay(range.to),
					})));
					this.#rangeCaptures.set(rangeKey, listed.toSorted().toReversed());
				},
			}]);
			timestamps = this.#rangeCaptures.get(rangeKey) ?? [];
		} else {
			await run.runAll([{
				key: 'sparkline',
				run: async () => {
					this.#months = parseSparkline(await read(sparklineUrl(pageUrl)));
				},
			}]);
			// The capture nearest to the middle of each month, the most recent month first: the art
			// that the store replaced last is the one that the user misses first.
			timestamps = monthsByRecency(this.#months ?? []).map(({month}) => `${month}15`);
		}
		run.setTotal(1 + timestamps.length);
		await run.runAll(timestamps.map((timestamp) => ({
			key: `page:${timestamp}`,
			run: async () => {
				const archive = new PatientPages(http, read);
				let found: readonly DiscoveredImage[] = [];
				try {
					const page = await extractor.extract(url, {http: new ArchivedHttpClient(archive, timestamp), signal, isArchive: true, pageOnly: true});
					found = await this.#resolve(context, page.images, timestamp);
				} catch (error) {
					if (signal?.aborted || isAbortError(error)) throw error;
					// A page that the archive did not give is read again later; a page that the
					// provider cannot read (another layout) is not.
					if (archive.failure === undefined) return;
				}
				if (found.length > 0) {
					images.push(...found);
					onImages?.(found);
				}
				if (archive.failure !== undefined) throw archive.failure;
			},
		})));
		signal?.throwIfAborted();
		return {images, blocked: false, incomplete: run.failed};
	}

	/**
	 * The images of an archived page that are new, or that are older than they seemed. An image
	 * that the store still has is taken from there; another one from the archive, at the time of
	 * the page. An image found nowhere is not marked as found: another page or a later search may
	 * find it.
	 */
	async #resolve({http, signal, stopSignal}: LanguageSearchContext, images: readonly DiscoveredImage[], timestamp: string): Promise<DiscoveredImage[]> {
		const date = snapshotDate(timestamp);
		const version: ArtVersion = {kind: 'archived', ...(date ? {date} : {})};
		const {locale} = this.#target;
		const tagged = (image: DiscoveredImage): DiscoveredImage => (locale ? {...image, locales: [locale]} : image);
		const found: DiscoveredImage[] = [];
		for (const image of images) {
			signal?.throwIfAborted();
			if (stopSignal?.aborted) break;
			if (this.#known.has(image.id)) continue;
			const earlier = this.#found.get(image.id);
			if (earlier) {
				// Already found on a later page: it is given again, dated by this one.
				if (date && (!earlier.version?.date || date < earlier.version.date)) {
					const redated = {...earlier, version};
					this.#found.set(image.id, redated);
					found.push(redated);
				}
				continue;
			}
			let resolved: DiscoveredImage | null = null;
			if (await http.exists(image.downloadUrl, {signal})) resolved = tagged({...image, version});
			else {
				const archived = rawSnapshotUrl(timestamp, image.downloadUrl);
				if (await http.exists(archived, {signal})) {
					resolved = tagged({...image, previewUrl: archived, largePreviewUrl: archived, downloadUrl: archived, version});
				}
			}
			if (!resolved || this.#found.has(image.id)) continue;
			this.#found.set(image.id, resolved);
			found.push(resolved);
		}
		return found;
	}
}

/**
 * Client of the archived pages: they are read patiently (see `readArchiveText`), and the last
 * failure is kept, because a provider may go on without a page that it could not read.
 */
class PatientPages implements HttpClient {
	readonly #http: HttpClient;
	readonly #read: (url: string) => Promise<string>;
	/** Failure of a page that the archive did not give, if any. */
	failure: unknown;

	constructor(http: HttpClient, read: (url: string) => Promise<string>) {
		this.#http = http;
		this.#read = read;
	}

	async getText(url: string): Promise<string> {
		try {
			return await this.#read(url);
		} catch (error) {
			if (!isAbortError(error)) this.failure = error;
			throw error;
		}
	}

	getBlob(url: string, options?: HttpRequestOptions): Promise<Blob> {
		return this.#http.getBlob(url, options);
	}

	exists(url: string, options?: HttpRequestOptions): Promise<boolean> {
		return this.#http.exists(url, options);
	}

	probe(url: string, options?: HttpRequestOptions): Promise<HttpProbe> {
		return this.#http.probe(url, options);
	}
}
