import type {LanguageSearch, ProviderNotice, ProviderResult} from '../../core/domain/ExtractionResult.ts';
import type {DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import type {ExtractionContext, ImageProvider} from '../../core/ports/ImageProvider.ts';

/** Images found on other pages the main page points to, and what the user should know about them. */
export interface RelatedImages {
	readonly images: readonly DiscoveredImage[];
	readonly notices?: readonly ProviderNotice[];
	/** Search of the same game in the stores of other languages, when the page allows it. */
	readonly languageSearch?: LanguageSearch;
}

const NO_RELATED_IMAGES: RelatedImages = {images: []};

/**
 * Base class for providers that read a single HTML page (Template Method pattern).
 *
 * {@link extract} downloads the page and hands its HTML to {@link parse}, which subclasses
 * implement as a pure function; this keeps I/O out of the parsing logic and makes it easy
 * to test with fixtures. Pages that point to more images on other pages (for example the
 * add-ons of a game) can read them in {@link extractRelated}: the images of the page itself
 * are handed over first (`onPartialResult`), so the user does not wait for the other pages.
 * Providers backed by an API can implement `ImageProvider` directly.
 */
export abstract class HtmlPageProvider implements ImageProvider {
	abstract readonly id: string;
	abstract readonly displayName: string;
	abstract readonly pageHosts: readonly string[];
	abstract readonly assetHosts: readonly string[];

	abstract exampleUrl(locale: string): string;

	abstract canHandle(url: URL): boolean;

	/** Downloads the page, delegates its parsing to the subclass and adds the related images. */
	async extract(url: URL, context: ExtractionContext): Promise<ProviderResult> {
		const html = await context.http.getText(this.pageUrl(url), {signal: context.signal});
		const result = this.parse(html, url);
		context.onPartialResult?.(result);
		if (context.pageOnly) return result;
		const related = await this.extractRelated(html, url, context, result);
		return {
			...result,
			images: [...result.images, ...related.images],
			notices: [...(result.notices ?? []), ...(related.notices ?? [])],
			...(related.languageSearch ? {languageSearch: related.languageSearch} : {}),
		};
	}

	/**
	 * Hook that finds images on other pages the main page points to. By default there are none.
	 * It must not throw for a missing or broken page: a smaller result is better than no result.
	 * @param _html - Downloaded HTML document.
	 * @param _url - URL of the page.
	 * @param _context - HTTP client, cancellation signal and progress callback.
	 * @param _base - What {@link parse} found on the page itself.
	 */
	protected extractRelated(_html: string, _url: URL, _context: ExtractionContext, _base: ProviderResult): Promise<RelatedImages> {
		return Promise.resolve(NO_RELATED_IMAGES);
	}

	/**
	 * Hook that chooses the URL to download. Defaults to the given URL without its fragment.
	 * @param url - URL entered by the user, already normalised.
	 */
	protected pageUrl(url: URL): string {
		const pageUrl = new URL(url);
		pageUrl.hash = '';
		return pageUrl.href;
	}

	/**
	 * Extracts the title and the images from the page. It must not perform any I/O.
	 * @param html - Downloaded HTML document.
	 * @param url - URL of the page.
	 */
	protected abstract parse(html: string, url: URL): ProviderResult;
}
