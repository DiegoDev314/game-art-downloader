import type {ProviderResult, RelatedProgress} from '../domain/ExtractionResult.ts';

export type {LanguageSearch, LanguageSearchContext, RelatedProgress, RelatedStage} from '../domain/ExtractionResult.ts';
import type {HttpClient} from './HttpClient.ts';

/**
 * Static information about a provider.
 *
 * It is side-effect free so that non-browser code can consume it too: the proxy derives
 * its host allow-list from it (Interface Segregation: it does not need the behaviour).
 */
export interface ProviderDescriptor {
	/** Unique and stable identifier, in kebab-case. */
	readonly id: string;
	/** Site name shown to users. It is a brand name, so it is not translated. */
	readonly displayName: string;
	/** Hosts whose pages this provider reads. */
	readonly pageHosts: readonly string[];
	/** Hosts serving the images this provider returns. */
	readonly assetHosts: readonly string[];

	/**
	 * A representative page the provider supports, used by the "Try an example" action.
	 * @param locale - BCP 47 tag of the interface language, so the example can match it.
	 */
	exampleUrl(locale: string): string;
}

/** Dependencies handed to a provider for a single extraction (method injection). */
export interface ExtractionContext {
	/** Client used to download pages; it already knows how to bypass CORS. */
	readonly http: HttpClient;
	/** Cancels the extraction when aborted. */
	readonly signal?: AbortSignal;
	/**
	 * Receives the images of the page itself as soon as they are known, before the provider
	 * looks for related images on other pages (for example the add-ons of a game).
	 */
	readonly onPartialResult?: (result: ProviderResult) => void;
	/** Progress of the search for related images, e.g. the add-on pages read so far. */
	readonly onRelatedProgress?: (progress: RelatedProgress) => void;
	/**
	 * `true` when the page is read from a Wayback Machine snapshot (`http` then reads the archive).
	 * Providers then read no other live pages, such as the Stores of other regions.
	 */
	readonly isArchive?: boolean;
	/**
	 * `true` to get only the images of the page itself, without reading other pages (add-ons…),
	 * as when the search for older art reads many archived copies of the page.
	 */
	readonly pageOnly?: boolean;
}


/** Behaviour of a provider: recognising its URLs and extracting their images. */
export interface ImageExtractor {
	/**
	 * Tells whether this provider can extract images from the given page.
	 * It must be synchronous and cheap, because it is called for every provider on each search.
	 */
	canHandle(url: URL): boolean;

	/**
	 * Reads the page and returns the images it references.
	 * @throws {AppError} When the page cannot be downloaded.
	 */
	extract(url: URL, context: ExtractionContext): Promise<ProviderResult>;
}

/**
 * Integration with one website (Strategy pattern).
 *
 * Supporting a new site means writing a new `ImageProvider` (usually by extending
 * `HtmlPageProvider`) and registering it in `src/providers/index.ts`. Nothing else changes:
 * the UI, the use cases and the proxy allow-list adapt automatically (Open/Closed Principle).
 */
export interface ImageProvider extends ProviderDescriptor, ImageExtractor {
}
