import {AppError} from '../../core/domain/AppError.ts';
import type {LanguageSearchContext, LanguageSearchOutcome, OlderArtSearch} from '../../core/domain/ExtractionResult.ts';
import type {ArtVersion, DiscoveredImage, ImageClassification} from '../../core/domain/ImageAsset.ts';
import {cdxQueryUrl, type MonthlyCaptures, monthsByCaptures, parseSparkline, rawSnapshotUrl, snapshotDate, sparklineUrl} from '../../core/utils/archive.ts';
import {mapSettledWithConcurrency} from '../../core/utils/concurrency.ts';
import {type ArchiveRetryOptions, ArchiveSources, isJson, readArchiveText} from '../../core/services/archiveRequests.ts';
import {asArray, asText} from '../shared/json.ts';
import {STEAM_ASSET_HOSTS, STEAM_HOSTS, STEAM_LEGACY_ASSET_FOLDERS} from './hosts.ts';
import {isSteamLanguage, steamStoreLocale} from './languages.ts';
import {fileName, legacyArtUrl} from './storeImages.ts';

/**
 * Search of the older art of a Steam game. Nothing of it is requested until the user asks, and
 * it can take many minutes: the goal is to find every version that still exists somewhere.
 *
 * 1. **Past seasonal art.** For a sale or an event, the store replaces the header and the main
 *    capsule with seasonal art, numbered per game (`header_alt_assets_<n>.jpg`). The files of past
 *    events often stay on the CDN at that fixed path, so `HEAD` requests find them.
 * 2. **Lists of captures.** One CDX query per former CDN lists every capture of the art files of
 *    the game, with the digest of its content: each different file is kept once, dated by its
 *    first capture, including the library art (cover, hero, logo) that store pages do not show.
 * 3. **Archived store pages**, only for the CDNs whose list did not answer. The counts of
 *    captures of the store page per month (the "sparkline" of the Wayback Machine) tell where
 *    the archive has the most. The page of each month is read, from the month with the most
 *    captures down to the one with the fewest, and the art files that it names on those CDNs are
 *    kept. A file replaced in place keeps its name, and its `?t=` changes whenever any art of the
 *    game changes, so its versions are told apart by their size (a `HEAD` request).
 *
 * The archive is often busy, so every request is tried again for minutes (see
 * `readArchiveText`); a source that still fails is left for a later search, which reads only
 * what is missing. Images are given as soon as they are found (`onImages`).
 *
 * Files with unique names (screenshots, description images, files in hash folders) usually stay
 * on the Steam CDN, so they are downloaded from there when it still has them. Files that the store
 * replaced in place (`header.jpg`…) only exist in the archive. Every image carries a `version`.
 */

/** Files of the seasonal art, with their category. */
const SEASONAL_FILES: readonly {readonly name: string; readonly classification: ImageClassification}[] = [
	{name: 'header', classification: {category: 'cover', variant: 'wide'}},
	{name: 'capsule_616x353', classification: {category: 'cover', variant: 'wide'}},
];

/** Without an active seasonal art, the search stops after this many missing numbers in a row. */
const SEASONAL_MISSES_TO_STOP = 3;
/** Highest seasonal number checked. */
const MAX_SEASONAL_NUMBER = 30;
/** `HEAD` requests in flight on the Steam CDN. */
const SEASONAL_CONCURRENCY = 4;
/** Most rows read from one CDX query. */
const ARCHIVE_ROW_LIMIT = 10_000;

/**
 * Art files that the store replaces in place, by name, with their category. Longer names first,
 * so that `page_bg_generated_v6b` is not read as `page_bg_generated`.
 */
const NAMED_FILES: Readonly<Record<string, ImageClassification>> = {
	page_bg_generated_v6b: {category: 'artwork', variant: 'background'},
	page_bg_generated: {category: 'artwork', variant: 'background'},
	page_bg_raw: {category: 'artwork', variant: 'background'},
	capsule_616x353: {category: 'cover', variant: 'wide'},
	capsule_467x181: {category: 'cover', variant: 'wide'},
	library_600x900: {category: 'cover', variant: 'portrait'},
	library_capsule: {category: 'cover', variant: 'portrait'},
	library_hero: {category: 'artwork', variant: 'background'},
	hero_capsule: {category: 'cover', variant: 'portrait'},
	header: {category: 'cover', variant: 'wide'},
	logo: {category: 'logo'},
};

const NAMES = Object.keys(NAMED_FILES).join('|');
/** `<name>[_alt_assets_<n>][_<language>][_2x].(jpg|png)`, e.g. `capsule_616x353_alt_assets_3_french.jpg`. */
const NAMED_FILE = new RegExp(`^(${NAMES})(?:_alt_assets_\\d+)?(?:_([a-z]+))?(?:_2x)?\\.(?:jpg|png)$`);
/** A screenshot, at its original size or at a size that the CDN makes from it. */
const SCREENSHOT_FILE = /^ss_([0-9a-f]{40})(?:\.\d+x\d+)?\.jpg$/;
/** An image of the description of the store page. GIF animations are left out. */
const EXTRA_FILE = /^extras\/([^/]+\.(?:png|jpe?g))$/i;
/** A file in a hash folder: the current art, which keeps its path for good. */
const HASHED_FILE = /^([0-9a-f]{40})\/([^/]+)$/;

/** An art file found in a page or in a list of captures. */
interface ArtFile {
	/** Identity of this version of the file: each one is turned into an image once. */
	readonly key: string;
	readonly classification: ImageClassification;
	/** Store locale of a localised file. */
	readonly locale?: string;
	/** Address on the current Steam CDN, for a file that may still be there. */
	readonly cdnUrl?: string;
	/** Address of the file as the archive captured it (or the page named it), with its query string. */
	readonly original: string;
	/** Path of the file in the folder of the app, without the query string. */
	readonly path: string;
	readonly name: string;
}

/**
 * Reads the part of an art URL after the folder of the app.
 * @param appid - Steam app id.
 * @param rest - E.g. `header.jpg?t=1636646834` or `ss_<hash>.1920x1080.jpg`.
 * @param original - The whole URL.
 * @returns The file, or `null` when it is not art that the search keeps (small capsules, panels…).
 */
export function readArtFile(appid: string, rest: string, original: string): ArtFile | null {
	const [path = '', query = ''] = rest.split('?');
	const time = new URLSearchParams(query).get('t');

	const screenshot = SCREENSHOT_FILE.exec(path);
	if (screenshot) {
		const file = `ss_${screenshot[1]}.jpg`;
		return {key: `ss:${screenshot[1]}`, classification: {category: 'screenshot'}, cdnUrl: legacyArtUrl(appid, file), original, path, name: file};
	}
	const extra = EXTRA_FILE.exec(path);
	if (extra) {
		const name = extra[1] ?? '';
		return {key: `extra:${name}`, classification: {category: 'other'}, cdnUrl: legacyArtUrl(appid, `extras/${name}`), original, path, name};
	}
	const hashed = HASHED_FILE.exec(path);
	const name = hashed ? hashed[2] ?? '' : path;
	const named = NAMED_FILE.exec(name);
	if (!named) return null;
	const classification = NAMED_FILES[named[1] ?? ''];
	const language = named[2];
	// A suffix that is not a language is another file (`library_hero_blur.jpg`).
	if (!classification || (language !== undefined && !isSteamLanguage(language))) return null;
	const locale = language && language !== 'english' ? steamStoreLocale(language) : undefined;
	const common = {classification, original, path, name, ...(locale ? {locale} : {})};
	// A file in a hash folder keeps its path for good: the CDN still has it.
	if (hashed) return {...common, key: `hash:${path}`, cdnUrl: legacyArtUrl(appid, path)};
	// A file replaced in place. Its `?t=` changes with any art of the game: a list of captures tells
	// its versions apart by their digest, and the pages by their size (see `#resolve`).
	return {...common, key: time ? `${path}?t=${time}` : `${path}@${original}`};
}

/** The address of every art file of the app that a page names (also in escaped JSON). */
export function findArtUrls(html: string, appid: string): {readonly rest: string; readonly url: string}[] {
	const hosts = STEAM_ASSET_HOSTS.map((host) => host.replaceAll('.', '\\.')).join('|');
	const pattern = new RegExp(`https?://(?:${hosts})/(?:store_item_assets/)?steam/apps/${appid}/([^"'\\s<>()\\\\]+)`, 'g');
	const text = html.replaceAll('\\/', '/').replaceAll('&amp;', '&');
	const found = new Map<string, string>();
	for (const match of text.matchAll(pattern)) found.set(match[0], match[1] ?? '');
	return [...found].map(([url, rest]) => ({url, rest}));
}

/** The game whose older art is searched. */
export interface SteamOlderArtGame {
	readonly appid: string;
	/** Number of the seasonal art that the store shows now, or `null`. */
	readonly activeSeasonal: number | null;
}

/** Implementation of the search; see the description of this module. */
export class SteamOlderArtSearch implements OlderArtSearch {
	readonly #game: SteamOlderArtGame;
	readonly #retry: ArchiveRetryOptions;
	/** Sources read completely: a new search does not read them again. */
	readonly #sources = new ArchiveSources();
	/** Versions already turned into images (and files of pages already checked). */
	readonly #seen = new Set<string>();
	/** Months of captures of the store page, once known. */
	#months: readonly MonthlyCaptures[] | null = null;

	constructor(game: SteamOlderArtGame, retry: ArchiveRetryOptions = {}) {
		this.#game = game;
		this.#retry = retry;
	}

	async search(context: LanguageSearchContext): Promise<LanguageSearchOutcome> {
		const {signal, stopSignal, onImages} = context;
		const {appid} = this.#game;
		const folders = STEAM_LEGACY_ASSET_FOLDERS;
		const images: DiscoveredImage[] = [];
		const run = this.#sources.start(context, 1 + folders.length);
		const keep = (found: readonly DiscoveredImage[]) => {
			if (found.length === 0) return;
			images.push(...found);
			onImages?.(found);
		};
		const read = (url: string) => readArchiveText(context.http, url, {
			...this.#retry,
			signal,
			stopSignal,
			isComplete: isJsonOrPage(url),
			onRetry: (seconds) => run.report(seconds),
		});

		await run.runAll([{key: 'seasonal', run: async () => keep(this.#unseen(await findPastSeasonalArt(context, this.#game)))}]);

		// 1. The lists of captures: every art file of every CDN, each different content once.
		await run.runAll(folders.map(({host, folder}) => ({
			key: `cdx:${host}`,
			run: async () => {
				const captures = parseArchivedArt(await read(archiveQueryUrl(host, folder, appid)), appid);
				keep(await this.#resolveCaptures(context, captures));
			},
		})));

		// 2. Only when a list did not answer: the archived store pages, for the files of those CDNs.
		const listed = new Set(folders.filter(({host}) => this.#sources.has(`cdx:${host}`)).map(({host}) => host));
		if (listed.size < folders.length && !stopSignal?.aborted) {
			const steps = 1 + folders.length + 1;
			run.setTotal(steps + (this.#months?.length ?? 0));
			await run.runAll([{
				key: 'sparkline',
				run: async () => {
					this.#months = parseSparkline(await read(sparklineUrl(storePageUrl(appid))));
				},
			}]);
			const months = monthsByCaptures(this.#months ?? []);
			run.setTotal(steps + months.length);
			await run.runAll(months.map(({month}) => ({
				key: `page:${month}`,
				run: async () => {
					const timestamp = `${month}15`;
					const html = await read(rawSnapshotUrl(timestamp, storePageUrl(appid)));
					const files = findArtUrls(html, appid).flatMap(({rest, url}) => {
						const file = readArtFile(appid, rest, url);
						return file && !listed.has(hostOf(url)) ? [file] : [];
					});
					keep(await this.#resolve(context, files, timestamp));
				},
			})));
		}
		signal?.throwIfAborted();
		return {images, blocked: false, incomplete: run.failed};
	}

	/** The images of versions not given yet; they are marked as given. */
	#unseen(images: readonly DiscoveredImage[]): DiscoveredImage[] {
		return images.filter(({id}) => !this.#seen.has(id) && Boolean(this.#seen.add(id)));
	}

	/**
	 * Turns the files of one archived page into images. A file that the Steam CDN still has is
	 * taken from there; another one from the archive, at the time of the page. A file replaced in
	 * place keeps its name, and its `?t=` changes whenever any art of the game changes, so its
	 * versions are told apart by their size. A file that cannot be found is not marked as seen:
	 * another page or a later search may find it.
	 */
	async #resolve({http, signal, stopSignal}: LanguageSearchContext, files: readonly ArtFile[], timestamp: string): Promise<DiscoveredImage[]> {
		const fresh = [...new Map(files.filter(({key}) => !this.#seen.has(key)).map((file) => [file.key, file])).values()];
		const found: DiscoveredImage[] = [];
		for (const file of fresh) {
			signal?.throwIfAborted();
			if (stopSignal?.aborted) break;
			let url = file.cdnUrl;
			let key = file.key;
			if (!file.cdnUrl || !(await http.exists(file.cdnUrl, {signal}))) {
				url = rawSnapshotUrl(timestamp, file.original);
				const {ok, size} = await http.probe(url, {signal});
				if (!ok) continue;
				if (!file.cdnUrl && size !== null) key = `${file.path}#${size}`;
			}
			// Another `?t=` of a file already found, with the same size.
			const known = key !== file.key && this.#seen.has(key);
			this.#seen.add(file.key).add(key);
			if (!url || known) continue;
			found.push(artImage({...file, key}, url, versionFromTime(file)));
		}
		return found;
	}

	/**
	 * Turns the captures of a CDX list into images: one per different file (by digest), dated by
	 * its first capture. A file that the Steam CDN still has is taken from there.
	 */
	async #resolveCaptures({http, signal, stopSignal}: LanguageSearchContext, captures: readonly ArchivedCapture[]): Promise<DiscoveredImage[]> {
		const found: DiscoveredImage[] = [];
		for (const capture of firstCaptures(captures)) {
			signal?.throwIfAborted();
			if (stopSignal?.aborted) break;
			const {file, timestamp, digest} = capture;
			// Named files are told apart by their content; the others by their unique name.
			const key = file.cdnUrl ? file.key : digest;
			if (this.#seen.has(key)) continue;
			const date = snapshotDate(timestamp);
			const version: ArtVersion = {kind: 'archived', ...(date ? {date} : {})};
			const onCdn = file.cdnUrl !== undefined && (await http.exists(file.cdnUrl, {signal}));
			if (this.#seen.has(key)) continue;
			this.#seen.add(key);
			found.push(artImage({...file, key}, onCdn && file.cdnUrl ? file.cdnUrl : rawSnapshotUrl(timestamp, file.original), version));
		}
		return found;
	}
}

/** Host of an address, in lower case, or an empty string for a malformed one. */
function hostOf(url: string): string {
	try {
		return new URL(url).hostname.toLowerCase();
	} catch {
		return '';
	}
}

/** The store page of a game, as the archive keys it. */
function storePageUrl(appid: string): string {
	return `https://${STEAM_HOSTS.store}/app/${appid}/`;
}

/**
 * The version of a file named by a page: the time of its `?t=`, which is when some art of the game
 * last changed (this file or another one).
 */
function versionFromTime(file: ArtFile): ArtVersion {
	const time = Number(new URLSearchParams(file.original.split('?')[1] ?? '').get('t'));
	const date = Number.isFinite(time) && time > 1_000_000_000 ? new Date(time * 1000).toISOString() : null;
	return {kind: 'archived', ...(date ? {date} : {})};
}

/** An image of an art file. */
function artImage(file: ArtFile, url: string, version: ArtVersion): DiscoveredImage {
	return {
		id: file.cdnUrl && url === file.cdnUrl ? file.cdnUrl : `archive:${file.key}`,
		...file.classification,
		previewUrl: url,
		largePreviewUrl: url,
		downloadUrl: url,
		sourceName: file.name,
		version,
		...(file.locale ? {locales: [file.locale]} : {}),
	};
}

/** The CDX server and the sparkline answer JSON; an archived page answers anything but a cut body. */
function isJsonOrPage(url: string): ((text: string) => boolean) | undefined {
	return url.includes('/web/') ? (text) => text.length > 0 : isJson;
}

/** Finds the seasonal art of past events that is still on the CDN (see the description of this module). */
async function findPastSeasonalArt(
	{http, signal, stopSignal}: LanguageSearchContext,
	{appid, activeSeasonal}: SteamOlderArtGame,
): Promise<DiscoveredImage[]> {
	const check = async (number: number): Promise<DiscoveredImage[]> => {
		const found = await mapSettledWithConcurrency(
			SEASONAL_FILES,
			SEASONAL_FILES.length,
			async ({name, classification}): Promise<DiscoveredImage | null> => {
				const url = legacyArtUrl(appid, `${name}_alt_assets_${number}.jpg`);
				if (!(await http.exists(url, {signal}))) return null;
				return {
					id: url,
					...classification,
					previewUrl: url,
					largePreviewUrl: url,
					downloadUrl: url,
					sourceName: fileName(url),
					version: {kind: 'pastSeasonal'},
				};
			},
			signal,
		);
		return found.flatMap((result) => (result.status === 'fulfilled' && result.value ? [result.value] : []));
	};

	if (activeSeasonal !== null) {
		// Every number below the active one is a past event (some are missing: not every event has art).
		const numbers = Array.from({length: Math.min(activeSeasonal, MAX_SEASONAL_NUMBER + 1) - 1}, (_, index) => index + 1);
		const found = await mapSettledWithConcurrency(numbers, SEASONAL_CONCURRENCY / SEASONAL_FILES.length, (number) =>
			stopSignal?.aborted ? Promise.resolve([]) : check(number), signal);
		return found.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
	}
	const images: DiscoveredImage[] = [];
	let misses = 0;
	for (let number = 1; number <= MAX_SEASONAL_NUMBER && misses < SEASONAL_MISSES_TO_STOP; number += 1) {
		if (stopSignal?.aborted) break;
		const found = await check(number);
		misses = found.length > 0 ? 0 : misses + 1;
		images.push(...found);
	}
	return images;
}

/** CDX query of the archived art of an app on one CDN. */
export function archiveQueryUrl(host: string, folder: string, appid: string): string {
	return cdxQueryUrl({
		url: `${host}/${folder}${appid}/`,
		matchType: 'prefix',
		fields: ['timestamp', 'original', 'digest'],
		filters: [
			'statuscode:200',
			'mimetype:image/.*',
			// The art files of the app folder (or of a hash folder in it), any query string.
			`original:.*/${appid}/(([0-9a-f]{40}/)?(${NAMES})(_alt_assets_[0-9]+)?(_[a-z]+)?(_2x)?\\.(jpg|png)`
			+ `|ss_[0-9a-f]{40}(\\.1920x1080)?\\.jpg|extras/[^/]+\\.(png|PNG|jpg|JPG|jpeg|JPEG))(\\?.*)?`,
		],
		limit: ARCHIVE_ROW_LIMIT,
	});
}

/** One capture of an art file, from a CDX row. */
export interface ArchivedCapture {
	/** Capture time, `YYYYMMDDhhmmss`. */
	readonly timestamp: string;
	/** Digest of the content: two captures with the same digest are the same file. */
	readonly digest: string;
	readonly file: ArtFile;
}

/**
 * Reads a CDX answer (`timestamp`, `original`, `digest` rows after a header row).
 * @returns The captures of art files; malformed rows are left out.
 * @throws {AppError} `invalidContent` when the answer is not a list (a cut or HTML answer).
 */
export function parseArchivedArt(json: string, appid: string): ArchivedCapture[] {
	let rows: unknown;
	try {
		rows = JSON.parse(json) as unknown;
	} catch {
		throw new AppError('invalidContent', 'The list of captures is not JSON');
	}
	const marker = `/${appid}/`;
	return asArray(rows).slice(1).flatMap((row) => {
		const [timestamp, original, digest] = asArray(row).map(asText);
		if (!timestamp || !/^\d{14}$/.test(timestamp) || !original || !digest) return [];
		// Some captures have a broken URL, with the address repeated in its query string.
		if (original.indexOf('://') !== original.lastIndexOf('://')) return [];
		const start = original.indexOf(marker);
		const file = start === -1 ? null : readArtFile(appid, original.slice(start + marker.length), original);
		return file ? [{timestamp, digest, file}] : [];
	});
}

/** The first capture of each different file (by digest, or by name for unique names), oldest first. */
export function firstCaptures(captures: readonly ArchivedCapture[]): ArchivedCapture[] {
	const first = new Map<string, ArchivedCapture>();
	for (const capture of captures) {
		const key = capture.file.cdnUrl ? capture.file.key : capture.digest;
		const known = first.get(key);
		if (!known || capture.timestamp < known.timestamp) first.set(key, capture);
	}
	return [...first.values()].toSorted((a, b) => a.timestamp.localeCompare(b.timestamp));
}

