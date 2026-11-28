import type {DiscoveredImage, ImageClassification} from '../../core/domain/ImageAsset.ts';
import type {HttpClient} from '../../core/ports/HttpClient.ts';
import {isAbortError} from '../../core/domain/AppError.ts';
import {mapSettledWithConcurrency} from '../../core/utils/concurrency.ts';
import {unescapeEmbeddedUrls} from '../shared/html.ts';
import {NINTENDO_HOSTS} from './hosts.ts';

/**
 * Helpers for the media files of Nintendo of Europe (`www.nintendo.com/eu/media/images/…`),
 * which its game pages and its search API use.
 *
 * The files are named by hand, in folders by kind: `11_square_images/…/1x1_NSwitch_<Game>.jpg`,
 * `10_share_images/…/2x1_…`, `06_screenshots/…`, `08_content_images/…` (the art of the game page),
 * and since the Nintendo Switch 2, `assets/nintendo_switch_2_games/<game>/…`. The names changed
 * over the years (`SQ_`, `H2x1_` and `PS_` before 2022), so the kind is read from both.
 *
 * The server does not resize: the CMS publishes copies at fixed widths, with a suffix such as
 * `_image500w`. Without the suffix, the URL usually serves the original file (for example
 * 1080 × 1080 instead of 500 × 500), but not always, so an original that the page does not
 * mention is checked before it is used ({@link resolveEuropeMediaDownloads}).
 */

export const EUROPE_MEDIA_BASE = `https://${NINTENDO_HOSTS.website}/eu/media/images/`;

/** Group 1 is the path of the file below `/eu/media/images/`. GIF files are animations of the page. */
const MEDIA_URL_PATTERN = /\/eu\/media\/images\/([^\s"'<>\\()?#]+?\.(?:jpe?g|png|webp))(?=[\s"'<>\\()?#]|$)/gi;

/** Suffix of the copies that the CMS publishes at a fixed width. */
const RENDITION_SUFFIX = /_image(\d+)w(\.[a-z]+)$/i;

/** Widths that the CMS publishes, tried when the original of a copy is missing. */
const KNOWN_WIDTHS: readonly number[] = [1600, 1280, 950];

/** Folders of the site design and of other pages (hubs of a series, teasers). */
const SITE_FOLDERS = /^(?:01_website_elements\/|03_teaser_module|[^/]+\/portals_|other_\d+\/character_hubs\/)/i;

/** Parts of a page layout, not art: separators, frames, patterns, icons and thumbnails of a gallery. */
const DECORATION_WORD = /^(?:separator|border|pattern|divider|icons?|arrows?|buttons?|thumbs|mask|texture|favicon|placeholder|grey)$/i;

/** One file of the media library, with the copies of it that a page or the search mentions. */
export interface EuropeMediaFile {
	/** Path below `/eu/media/images/`, without the width suffix. */
	readonly path: string;
	/** URL of the original file (without the width suffix). */
	readonly originalUrl: string;
	/** Whether the original URL itself was mentioned. */
	readonly isOriginalMentioned: boolean;
	/** Widths of the copies that were mentioned, from the smallest. */
	readonly widths: readonly number[];
}

/**
 * Collects the media files mentioned by a text (an HTML page or a JSON document), grouping the
 * copies of the same file.
 * @param texts - Texts to scan; files mentioned by several texts are merged.
 * @returns The files, in the order they were first mentioned.
 */
export function scanEuropeMedia(...texts: readonly string[]): EuropeMediaFile[] {
	const files = new Map<string, { original: boolean; widths: Set<number> }>();
	for (const text of texts) {
		for (const [, rawPath = ''] of unescapeEmbeddedUrls(text).matchAll(MEDIA_URL_PATTERN)) {
			const rendition = RENDITION_SUFFIX.exec(rawPath);
			const path = rendition ? `${rawPath.slice(0, rendition.index)}${rendition[2]}` : rawPath;
			let file = files.get(path);
			if (!file) {
				file = {original: false, widths: new Set()};
				files.set(path, file);
			}
			if (rendition) file.widths.add(Number(rendition[1]));
			else file.original = true;
		}
	}
	return Array.from(files, ([path, {original, widths}]) => ({
		path,
		originalUrl: `${EUROPE_MEDIA_BASE}${path}`,
		isOriginalMentioned: original,
		widths: [...widths].toSorted((a, b) => a - b),
	}));
}

/**
 * Guesses the kind of a media file from its folder and its name.
 * @returns `null` for files that are not art of the game (site design, page decoration, teasers).
 */
export function classifyEuropeMedia(path: string): ImageClassification | null {
	if (SITE_FOLDERS.test(path)) return null;
	const name = fileStem(path);
	const words = name.split(/[_\-\s]+/).filter(Boolean);
	if (/_TM_Standard$/i.test(name) || /^TM_/i.test(name)) return null;
	if (words.some((word) => DECORATION_WORD.test(word))) return null;

	const folder = path.toLowerCase();
	const lowerName = name.toLowerCase();
	if (folder.startsWith('05_packshots/') || lowerName.startsWith('ps_')) return {category: 'cover', variant: 'portrait'};
	if (folder.startsWith('11_square_images/') || /^(?:1x1|sq)_/.test(lowerName)) return {category: 'cover', variant: 'square'};
	if (folder.startsWith('10_share_images/') || /^(?:2x1|h2x1|si|16x9)_/.test(lowerName)) return {category: 'cover', variant: 'wide'};
	if (folder.startsWith('06_screenshots/')) return {category: 'screenshot'};

	const lowerWords = words.map((word) => word.toLowerCase());
	if (lowerWords.some((word) => /^(?:screenshots?|screen|scr)\d*$/.test(word) || /scr\d*$/.test(word))) return {category: 'screenshot'};
	if (lowerWords.some((word) => word.startsWith('logo') || word.endsWith('logo'))) return {category: 'logo'};
	if (lowerWords.some((word) => /^char(?:acters?|s)?\d*$/.test(word) || /^char[a-z]+$/.test(word))) {
		return {category: 'artwork', variant: 'character'};
	}
	if (lowerWords.some((word) => /^(?:bg|background)\d*$/.test(word) || /bg\d*$/.test(word))) return {category: 'artwork', variant: 'background'};
	if (lowerWords.some((word) => /^(?:keyart|keyvisual|artwork|wallpaper)\d*$/.test(word))) return {category: 'artwork'};
	return {category: 'other'};
}

/**
 * Builds the image of a media file.
 * @param file - The file and the copies of it that were mentioned.
 * @param classification - Its kind, from {@link classifyEuropeMedia}.
 * @param downloadUrl - File to download; by default the original when it was mentioned, else the
 *   largest copy (see {@link resolveEuropeMediaDownloads} to find a missing original).
 */
export function createEuropeMediaImage(
	file: EuropeMediaFile,
	classification: ImageClassification,
	downloadUrl: string = provisionalDownloadUrl(file),
): DiscoveredImage {
	// The server does not resize: the grid shows the smallest copy that is not a thumbnail.
	const previewWidth = file.widths.find((width) => width >= 400);
	return {
		id: file.originalUrl,
		...classification,
		previewUrl: previewWidth ? renditionUrl(file, previewWidth) : downloadUrl,
		largePreviewUrl: downloadUrl,
		downloadUrl,
		sourceName: fileStem(file.path),
	};
}

/**
 * Finds the best file to download for the media files whose original was not mentioned: the
 * original when it exists, else the largest copy that exists. Each check is an HTTP `HEAD`.
 * @param files - Media files; those whose original was mentioned need no check.
 * @param http - Client for the checks.
 * @param signal - Cancels the checks when aborted.
 * @returns The download URL of each checked file, by original URL. A file whose checks all fail keeps
 *   its provisional URL (not in the map).
 */
export async function resolveEuropeMediaDownloads(
	files: readonly EuropeMediaFile[],
	http: HttpClient,
	signal?: AbortSignal,
): Promise<Map<string, string>> {
	const unresolved = files.filter((file) => !file.isOriginalMentioned);
	const resolved = new Map<string, string>();
	const results = await mapSettledWithConcurrency(
		unresolved,
		4,
		async (file) => {
			const largestKnown = file.widths.at(-1) ?? 0;
			const candidates = [file.originalUrl, ...KNOWN_WIDTHS.filter((width) => width > largestKnown).map((width) => renditionUrl(file, width))];
			for (const candidate of candidates) {
				if (await existsOrFalse(http, candidate, signal)) return candidate;
			}
			return undefined;
		},
		signal,
	);
	results.forEach((result, index) => {
		const file = unresolved[index];
		if (file && result.status === 'fulfilled' && result.value) resolved.set(file.originalUrl, result.value);
	});
	return resolved;
}

/** The original when it was mentioned, else the largest copy that was mentioned. */
function provisionalDownloadUrl(file: EuropeMediaFile): string {
	const largest = file.widths.at(-1);
	return file.isOriginalMentioned || largest === undefined ? file.originalUrl : renditionUrl(file, largest);
}

/** URL of the copy of a file at a given width, e.g. `…/1x1_Game_image500w.jpg`. */
function renditionUrl(file: EuropeMediaFile, width: number): string {
	const dot = file.originalUrl.lastIndexOf('.');
	return `${file.originalUrl.slice(0, dot)}_image${width}w${file.originalUrl.slice(dot)}`;
}

/** A failed check only means that the candidate is not used; a cancellation stops everything. */
async function existsOrFalse(http: HttpClient, url: string, signal?: AbortSignal): Promise<boolean> {
	try {
		return await http.exists(url, {signal});
	} catch (error) {
		if (isAbortError(error) || signal?.aborted) throw error;
		return false;
	}
}

function fileStem(path: string): string {
	const name = path.slice(path.lastIndexOf('/') + 1);
	const dot = name.lastIndexOf('.');
	return dot > 0 ? name.slice(0, dot) : name;
}
