import {isBlockedError} from '../../core/domain/AppError.ts';
import type {LanguageSearchContext, LanguageSearchOutcome, OlderArtSearch} from '../../core/domain/ExtractionResult.ts';
import type {DiscoveredImage, ImageClassification} from '../../core/domain/ImageAsset.ts';
import {cdxQueryUrl, rawSnapshotUrl, snapshotDate} from '../../core/utils/archive.ts';
import {mapSettledWithConcurrency} from '../../core/utils/concurrency.ts';
import {asArray, asText} from '../shared/json.ts';
import {STEAM_LEGACY_ASSET_FOLDERS} from './hosts.ts';
import {fileName, legacyArtUrl} from './storeImages.ts';

/**
 * Search of the older art of a Steam game. Nothing of it is requested until the user asks.
 *
 * 1. **Past seasonal art.** For a sale or an event, the store replaces the header and the main
 *    capsule with seasonal art, numbered per game (`header_alt_assets_<n>.jpg`). The files of past
 *    events often stay on the CDN at that fixed path, so `HEAD` requests find them: numbers below
 *    the active one, or, when none is active, up to {@link SEASONAL_MISSES_TO_STOP} missing numbers
 *    in a row. Recent seasonal art lives only at hashed paths that cannot be guessed.
 * 2. **The Internet Archive.** Before the current hashed paths, the store replaced its files in
 *    place (`header.jpg`, `capsule_616x353.jpg`, `library_hero.jpg`, `logo.png`…), so their former
 *    versions are gone from the CDN. The Wayback Machine captured them on the former CDNs: one
 *    CDX query per CDN lists the captures of the files of the game, and each different file (by
 *    digest) is kept once, with the date of its first capture.
 *
 * The images found carry a `version` (`pastSeasonal` or `archived`), so the interface labels
 * them. Copies of the current art are hidden by the usual duplicate detection.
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
/** `HEAD` requests in flight. */
const SEASONAL_CONCURRENCY = 4;
/** CDX queries in flight: the Wayback Machine is slow and limits its clients. */
const ARCHIVE_CONCURRENCY = 2;
/** Most rows read from one CDX query. */
const ARCHIVE_ROW_LIMIT = 5000;

/**
 * Category of each file of the archive, by its name without size, language or seasonal suffix.
 * Other files (screenshots, small capsules) are left out: their names change with each version.
 */
const ARCHIVED_FILES: Readonly<Record<string, ImageClassification>> = {
	header: {category: 'cover', variant: 'wide'},
	capsule_616x353: {category: 'cover', variant: 'wide'},
	hero_capsule: {category: 'cover', variant: 'portrait'},
	library_600x900: {category: 'cover', variant: 'portrait'},
	library_capsule: {category: 'cover', variant: 'portrait'},
	library_hero: {category: 'artwork', variant: 'background'},
	logo: {category: 'logo'},
};

/** Name of an archived file: `<hash>/` optional, then the name, seasonal and size suffixes, and the extension. */
const ARCHIVED_FILE = /^([a-z_0-9]+?)(?:_alt_assets_\d+)?(?:_2x)?\.(?:jpg|png)$/;

/** The game whose older art is searched. */
export interface SteamOlderArtGame {
	readonly appid: string;
	/** Number of the seasonal art that the store shows now, or `null`. */
	readonly activeSeasonal: number | null;
}

/** Implementation of the search; see the description of this module. */
export class SteamOlderArtSearch implements OlderArtSearch {
	readonly #game: SteamOlderArtGame;

	constructor(game: SteamOlderArtGame) {
		this.#game = game;
	}

	async search(context: LanguageSearchContext): Promise<LanguageSearchOutcome> {
		const {signal, stopSignal, onProgress} = context;
		const total = 1 + STEAM_LEGACY_ASSET_FOLDERS.length;
		let done = 0;
		const step = () => {
			done += 1;
			onProgress?.({stage: 'olderArt', done, total});
		};
		onProgress?.({stage: 'olderArt', done, total});

		const seasonal = await findPastSeasonalArt(context, this.#game);
		step();

		let blocked = false;
		const archived = await mapSettledWithConcurrency(
			STEAM_LEGACY_ASSET_FOLDERS,
			ARCHIVE_CONCURRENCY,
			async ({host, folder}) => {
				if (blocked || stopSignal?.aborted) return [];
				try {
					return parseArchivedArt(await context.http.getText(archiveQueryUrl(host, folder, this.#game.appid), {signal}));
				} catch (error) {
					if (isBlockedError(error)) blocked = true;
					throw error;
				} finally {
					step();
				}
			},
			signal,
		);
		const captures = archived.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
		return {images: [...seasonal, ...archivedImages(captures)], blocked};
	}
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
	const names = Object.keys(ARCHIVED_FILES).join('|');
	return cdxQueryUrl({
		url: `${host}/${folder}${appid}/`,
		matchType: 'prefix',
		fields: ['timestamp', 'original', 'digest'],
		filters: [
			'statuscode:200',
			'mimetype:image/.*',
			// The files of the app folder (or of a hash folder in it), any query string.
			`original:.*/${appid}/([0-9a-f]{40}/)?(${names})(_alt_assets_[0-9]+)?(_2x)?\\.(jpg|png)(\\?.*)?`,
		],
		limit: ARCHIVE_ROW_LIMIT,
	});
}

/** One capture of a file, from a CDX row. */
export interface ArchivedCapture {
	/** Capture time, `YYYYMMDDhhmmss`. */
	readonly timestamp: string;
	/** URL of the file as captured. */
	readonly original: string;
	/** Digest of the content: two captures with the same digest are the same file. */
	readonly digest: string;
	readonly classification: ImageClassification;
}

/**
 * Reads a CDX answer (`timestamp`, `original`, `digest` rows after a header row).
 * @returns The captures of known files; malformed rows are left out.
 */
export function parseArchivedArt(json: string): ArchivedCapture[] {
	let rows: unknown;
	try {
		rows = JSON.parse(json) as unknown;
	} catch {
		return [];
	}
	return asArray(rows).slice(1).flatMap((row) => {
		const [timestamp, original, digest] = asArray(row).map(asText);
		if (!timestamp || !/^\d{14}$/.test(timestamp) || !original || !digest) return [];
		// Some captures have a broken URL, with the address repeated in its query string.
		if (original.indexOf('://') !== original.lastIndexOf('://')) return [];
		const name = ARCHIVED_FILE.exec(fileName(original))?.[1];
		const classification = name ? ARCHIVED_FILES[name] : undefined;
		return classification ? [{timestamp, original, digest, classification}] : [];
	});
}

/**
 * One image per different file: the first capture of each digest, served raw by the archive.
 * Images are ordered by category, then by date.
 */
export function archivedImages(captures: readonly ArchivedCapture[]): DiscoveredImage[] {
	const first = new Map<string, ArchivedCapture>();
	for (const capture of captures) {
		const known = first.get(capture.digest);
		if (!known || capture.timestamp < known.timestamp) first.set(capture.digest, capture);
	}
	return [...first.values()]
		.toSorted((a, b) => a.timestamp.localeCompare(b.timestamp))
		.map(({timestamp, original, digest, classification}) => {
			const url = rawSnapshotUrl(timestamp, original);
			const date = snapshotDate(timestamp);
			return {
				id: `archive:${digest}`,
				...classification,
				previewUrl: url,
				largePreviewUrl: url,
				downloadUrl: url,
				sourceName: fileName(original),
				version: {kind: 'archived', ...(date ? {date} : {})},
			};
		});
}
