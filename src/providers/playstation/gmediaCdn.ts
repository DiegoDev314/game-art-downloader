import type { DiscoveredImage, ImageClassification } from '../../core/domain/ImageAsset.ts';
import { unescapeEmbeddedUrls } from '../shared/html.ts';

/**
 * Helpers for `gmedia.playstation.com`, the Adobe Scene7 CDN used by PlayStation.com.
 *
 * Scene7 serves renditions through named presets in the query string:
 * - `$400px$`, `$800px$`, `$1600px$`… resize to that width (the bare URL is only 400 px wide);
 * - `$native$` returns the original resolution;
 * - the `--t` suffix (`$native--t$`) keeps transparency (PNG), which logos need;
 * - `bfc=off` disables the automatic WebP conversion, so the original JPEG/PNG is served.
 */

const GMEDIA_ASSET_BASE = 'https://gmedia.playstation.com/is/image/SIEPDC/';

/**
 * Matches Scene7 URLs. Group 1 is the asset id, which may end with a locale suffix such
 * as `$en`; group 2 is the optional query string, e.g. `$1600px$` or `$native--t$`.
 */
const GMEDIA_URL_PATTERN =
  /https:\/\/gmedia\.playstation\.com\/is\/image\/SIEPDC\/([A-Za-z\d][\w.~%-]*(?:\$[A-Za-z]{2}(?:-[A-Za-z]{2})?)?)(?:\?([^\s"'<>\\,]*))?/g;

/** Site chrome that is not game art: favicons, brand logos, loading spinners and UI icons. */
const SITE_CHROME_PATTERN = /^icon-|(?:^|-)(?:favicon|ps-logo|playstation-family|ps-plus-logo|loader|spinner)(?:-|$)/i;

const PREVIEW_PRESET = '400px';
const PREVIEW_PRESET_2X = '800px';
const LARGE_PREVIEW_PRESET = '1600px';
const ORIGINAL_PRESET = 'native';

/** Everything a page reveals about one Scene7 asset. */
export interface GmediaAsset {
  /** Asset id, e.g. `god-of-war-ragnarok-logo-01-09sep21$en`. */
  readonly id: string;
  /** Presets the page requested it with, without dollar signs (`1600px`, `native--t`…). */
  readonly presets: ReadonlySet<string>;
}

/** Options of {@link gmediaRendition}. */
export interface GmediaRenditionOptions {
  /** Requests the transparent (`--t`) flavour of the preset. */
  readonly transparent: boolean;
  /** Disables the automatic WebP conversion to get the original file format. */
  readonly originalFormat?: boolean;
}

/**
 * Finds every Scene7 asset referenced by a page (in `src`, `srcset`, `data-*` attributes or
 * JSON), together with the presets it was requested with.
 */
export function scanGmediaAssets(html: string): GmediaAsset[] {
  const presetsById = new Map<string, Set<string>>();
  for (const [, id = '', query = ''] of unescapeEmbeddedUrls(html).matchAll(GMEDIA_URL_PATTERN)) {
    let presets = presetsById.get(id);
    if (!presets) {
      presets = new Set();
      presetsById.set(id, presets);
    }
    const preset = /^\$([^$]+)\$/.exec(query)?.[1];
    if (preset) presets.add(preset);
  }
  return Array.from(presetsById, ([id, presets]) => ({ id, presets }));
}

/**
 * URL of a rendition of a Scene7 asset.
 * @param assetId - Asset id as found by {@link scanGmediaAssets}.
 * @param preset - Preset name without dollar signs, e.g. `native` or `1600px`.
 * @param options - Rendition flavour.
 * @param options.transparent - Whether to request the transparent (`--t`) flavour of the preset.
 * @param options.originalFormat - Whether to disable the automatic WebP conversion and get the original file format.
 * @example gmediaRendition('logo-01', 'native', { transparent: true, originalFormat: true })
 *   // 'https://gmedia.playstation.com/is/image/SIEPDC/logo-01?$native--t$&bfc=off'
 */
export function gmediaRendition(assetId: string, preset: string, { transparent, originalFormat = false }: GmediaRenditionOptions): string {
  const flavour = transparent ? '--t' : '';
  const format = originalFormat ? '&bfc=off' : '';
  return `${GMEDIA_ASSET_BASE}${assetId}?$${preset}${flavour}$${format}`;
}

/**
 * Guesses the category of a Scene7 asset from the words in its name, because PlayStation.com
 * publishes no structured roles. Names are descriptive, e.g. `…-screenshot-03-…`.
 */
export function classifyGmediaAsset(assetId: string): ImageClassification {
  const name = assetId.toLowerCase();
  const variant = /(?:^|-)mobile(?:-|$)/.test(name) ? { variant: 'mobile' as const } : {};
  if (name.includes('screenshot')) return { category: 'screenshot', ...variant };
  if (/(?:^|-)logo(?:-|$|\$)/.test(name)) return { category: 'logo' };
  if (/packshot|box-?art|cover|store-art|thumbnail/.test(name)) return { category: 'cover', ...variant };
  if (/key-?art|hero|banner|background|wallpaper|backdrop|(?:^|-)bg(?:-|$)|visual|artwork/.test(name)) {
    return { category: 'artwork', ...variant };
  }
  return { category: 'other', ...variant };
}

/**
 * Builds a {@link DiscoveredImage} for a Scene7 asset.
 * @returns `null` for assets that are not game art (favicons, brand logos…).
 */
export function createGmediaImage(asset: GmediaAsset): DiscoveredImage | null {
  if (isIconOnly(asset) || SITE_CHROME_PATTERN.test(asset.id)) return null;

  const transparent = needsTransparency(asset);
  const preview = gmediaRendition(asset.id, PREVIEW_PRESET, { transparent });
  return {
    id: `${GMEDIA_ASSET_BASE}${asset.id}`,
    ...classifyGmediaAsset(asset.id),
    previewUrl: preview,
    previewSrcSet: `${preview} 400w, ${gmediaRendition(asset.id, PREVIEW_PRESET_2X, { transparent })} 800w`,
    largePreviewUrl: gmediaRendition(asset.id, LARGE_PREVIEW_PRESET, { transparent }),
    downloadUrl: gmediaRendition(asset.id, ORIGINAL_PRESET, { transparent, originalFormat: true }),
    sourceName: asset.id,
  };
}

/** Logos and assets the page already requests with transparency are downloaded as PNG. */
function needsTransparency(asset: GmediaAsset): boolean {
  return [...asset.presets].some((preset) => preset.endsWith('--t')) || classifyGmediaAsset(asset.id).category === 'logo';
}

/** Favicons are only ever requested with `icon-…` presets. */
function isIconOnly(asset: GmediaAsset): boolean {
  return asset.presets.size > 0 && [...asset.presets].every((preset) => preset.startsWith('icon-'));
}
