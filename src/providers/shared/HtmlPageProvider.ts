import type { ProviderResult } from '../../core/domain/ExtractionResult.ts';
import type { ExtractionContext, ImageProvider } from '../../core/ports/ImageProvider.ts';

/**
 * Base class for providers that read a single HTML page (Template Method pattern).
 *
 * {@link extract} downloads the page and hands its HTML to {@link parse}, which subclasses
 * implement as a pure function; this keeps I/O out of the parsing logic and makes it easy
 * to test with fixtures. Providers backed by an API can implement `ImageProvider` directly.
 */
export abstract class HtmlPageProvider implements ImageProvider {
  abstract readonly id: string;
  abstract readonly displayName: string;
  abstract readonly pageHosts: readonly string[];
  abstract readonly assetHosts: readonly string[];

  abstract exampleUrl(locale: string): string;

  abstract canHandle(url: URL): boolean;

  /** Downloads the page and delegates its parsing to the subclass. */
  async extract(url: URL, { http, signal }: ExtractionContext): Promise<ProviderResult> {
    const html = await http.getText(this.pageUrl(url), { signal });
    return this.parse(html, url);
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
