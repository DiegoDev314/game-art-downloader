import type {HttpClient} from '../ports/HttpClient.ts';
import type {DiscoveredImage, ImageAsset, ImageClassification} from './ImageAsset.ts';

/**
 * Something the user should know about a result, to be translated by the interface:
 * - `addOnsNotListed`: the page does not list the add-ons (DLC) of the game, although another
 *   page of the same game may do so (`alternativeUrl`).
 * - `storeBlocked`: the site refused the requests (HTTP 403 or 429) while the add-ons were being
 *   read, so the search stopped early and the add-ons are incomplete.
 */
export interface ProviderNotice {
	readonly code: 'addOnsNotListed' | 'storeBlocked';
	/** A page where the missing information may be, e.g. a search on the publisher's site. */
	readonly alternativeUrl?: string;
}

/** What a provider returns after reading a page. */
export interface ProviderResult {
	/** Game title published by the page, or `null` when it cannot be found. */
	readonly title: string | null;
	/** Images referenced by the page, without duplicates. */
	readonly images: readonly DiscoveredImage[];
	/** Information for the user about the result. */
	readonly notices?: readonly ProviderNotice[];
	/** Set when the art of the game can also be searched in the stores of other languages. */
	readonly languageSearch?: LanguageSearch;
	/** Set when older versions of the art of the game can be searched. */
	readonly olderArtSearch?: OlderArtSearch;
}

/** UI-ready outcome of an extraction. */
export interface ExtractionResult {
	/** Identifier of the provider that read the page. */
	readonly providerId: string;
	/** Display name of that provider, e.g. "PlayStation Store". */
	readonly providerName: string;
	/** Normalised URL of the page that was read. */
	readonly sourceUrl: string;
	/** Game title, or `null` when the page does not expose one. */
	readonly title: string | null;
	/** Images sorted by group and category, each one with a stable file stem. */
	readonly assets: readonly ImageAsset[];
	/** Information for the user about the result. */
	readonly notices: readonly ProviderNotice[];
	/** Set when the page was read from a Wayback Machine snapshot (`sourceUrl` is then the snapshot). */
	readonly snapshot?: PageSnapshot;
	/**
	 * Set when the art can also be searched in the stores of other languages. Never set for a
	 * Wayback Machine snapshot: the archive rarely has those pages.
	 */
	readonly languageSearch?: LanguageSearch;
	/** Set when older versions of the art can be searched. Never set for a Wayback Machine snapshot. */
	readonly olderArtSearch?: OlderArtSearch;
	/**
	 * `false` for the first, partial result: the images of the game itself, shown while the
	 * related images (add-ons) are still being found. `true` for the final result.
	 */
	readonly isComplete: boolean;
}

/** A page read as the Internet Archive captured it. */
export interface PageSnapshot {
	/** Capture timestamp, `YYYYMMDDhhmmss` (possibly shorter). */
	readonly timestamp: string;
	/** Capture date as ISO 8601, or `null` when the timestamp is not a valid date. */
	readonly capturedAt: string | null;
	/** URL of the page on its own site. */
	readonly originalUrl: string;
}

/**
 * Kinds of related images, searched one after the other:
 * - `addOns`: the add-ons (DLC) of the game, in the language of the page.
 * - `languages`: the art of the game in the stores of other languages.
 * - `olderArt`: older versions of the art of the game.
 */
export type RelatedStage = 'addOns' | 'languages' | 'olderArt';

/** How far the search for related images is. */
export interface RelatedProgress {
	readonly stage: RelatedStage;
	/** Pages read so far, successfully or not. */
	readonly done: number;
	/** Pages to read; it can grow while the search finds more pages. */
	readonly total: number;
	/** Set while a busy source is waited for: seconds before it is asked again. */
	readonly retryInSeconds?: number;
}

/** What the user asked for when searching the art in other languages. */
export interface LanguageSearchRequest {
	/** Store locales to read, e.g. `ja-jp`. */
	readonly locales: readonly string[];
	/** Also looks for the art of the add-ons (DLC) in those stores. */
	readonly includeAddOns: boolean;
}

/** Dependencies of one search in other languages, or of older art (method injection). */
export interface LanguageSearchContext {
	/** Client used to download pages; it already knows how to bypass CORS. */
	readonly http: HttpClient;
	/** Cancels the search when aborted. */
	readonly signal?: AbortSignal;
	/** Ends the search early when aborted, keeping the images found until then (unlike `signal`). */
	readonly stopSignal?: AbortSignal;
	/** Progress of the search (stage `languages` or `olderArt`). */
	readonly onProgress?: (progress: RelatedProgress) => void;
	/**
	 * Receives images as soon as they are found, for a search that can take minutes. Every image
	 * given here is also in the final outcome.
	 */
	readonly onImages?: (images: readonly DiscoveredImage[]) => void;
}

/** What a search in other languages found. */
export interface LanguageSearchOutcome {
	/** Images found, each one with the locales where it was found. */
	readonly images: readonly DiscoveredImage[];
	/**
	 * `true` when the site refused the requests (for example HTTP 403 or 429) and the search
	 * stopped early: `images` holds what was found until then.
	 */
	readonly blocked: boolean;
	/**
	 * `true` when some sources could not be read, even after trying again for minutes. A new
	 * search reads only what is missing.
	 */
	readonly incomplete?: boolean;
}

/**
 * Capability of a result whose game is also sold in the stores of other regions, often with
 * art of its own (a translated logo, a localised cover). The search is opt-in: the user picks
 * the stores, because every store means more requests to the site.
 */
export interface LanguageSearch {
	/** Store locale of the page itself (its art is already in the result), or `null`. */
	readonly pageLocale: string | null;
	/**
	 * Stores of the regions, in display order. They include {@link pageLocale} when the page is one
	 * of them: it is shown as already read, and a search never reads it again.
	 */
	readonly locales: readonly string[];
	/**
	 * Kinds of art that the stores of this site usually publish. The interface points out the ones
	 * that the page lacks, because another store may have them. Without it, the interface uses a
	 * default list, made for the PlayStation Store.
	 */
	readonly expectedImageTypes?: readonly ImageClassification[];
	/**
	 * Reads the given stores. A store that cannot be read only makes the result smaller; a
	 * refusal of the site stops the search (see {@link LanguageSearchOutcome.blocked}).
	 * @throws When the signal is aborted.
	 */
	search(request: LanguageSearchRequest, context: LanguageSearchContext): Promise<LanguageSearchOutcome>;
	/**
	 * Address of the page of the game in a store, as a provider of the application reads it: its
	 * archived copies hold the older art of that store. Some sites know it only once the store
	 * was searched.
	 * @param locale - A store of {@link locales}.
	 * @returns The address, or `null` when it is not known.
	 */
	storePage?(locale: string): string | null;
}

/** What the user asked for when searching older art. */
export interface OlderArtRequest {
	/**
	 * Stores of other languages whose older art is searched too, besides the store of the page.
	 * A search that reads every language at once ignores it (see {@link OlderArtSearch.perStore}).
	 */
	readonly locales: readonly string[];
	/** Ids of the images that the result already has: they are not checked again. */
	readonly knownIds: readonly string[];
	/**
	 * Days whose archived pages are all read, instead of one page per month (only for a search
	 * {@link OlderArtSearch.byDate}).
	 */
	readonly range?: OlderArtDateRange;
}

/** Days of a search for older art, both included, as `YYYY-MM-DD` (the archive dates in UTC). */
export interface OlderArtDateRange {
	readonly from: string;
	readonly to: string;
}

/** What a search for older art found. */
export interface OlderArtOutcome extends LanguageSearchOutcome {
	/**
	 * Stores of other languages whose older art is read in full, by this search or an earlier one
	 * (only for a search {@link OlderArtSearch.perStore}). A store that is missing is searched
	 * again by a later search, which reads only what is missing.
	 */
	readonly completeLocales?: readonly string[];
}

/**
 * Capability of a result whose game has older art that can still be found: seasonal art of
 * past events, or earlier versions of files that the store replaced (for example in the
 * Internet Archive). The search is opt-in, because it adds requests. The images it finds carry
 * a `version` (see `ArtVersion`), so the interface can label them.
 */
export interface OlderArtSearch {
	/**
	 * `true` when the older art is read store by store (the archived copies of the page of each
	 * store): a store whose art the user adds later needs a search of its own. Without it, one
	 * search covers every language (Steam).
	 */
	readonly perStore?: boolean;
	/**
	 * `true` when the search reads archived pages and can read every day of a range (see
	 * {@link OlderArtRequest.range}): art that lasted less than a month between two pages that
	 * the monthly search reads. Without it, one search already finds every version (Steam).
	 */
	readonly byDate?: boolean;
	/**
	 * Looks for the older art. A source that cannot be read only makes the result smaller; a
	 * refusal of a source stops the search (see {@link LanguageSearchOutcome.blocked}).
	 * @param request - The stores to read, for a search {@link perStore}, and the days to read, for
	 *   a search {@link byDate}.
	 * @throws When the signal is aborted.
	 */
	search(context: LanguageSearchContext, request?: OlderArtRequest): Promise<OlderArtOutcome>;
}
