import type { ImageProvider, ProviderDescriptor } from '../ports/ImageProvider.ts';

/** Outcome of looking up the provider for a URL. */
export type ProviderResolution =
  /** A provider can read the page. */
  | { readonly kind: 'supported'; readonly provider: ImageProvider }
  /** The site is known, but this particular page is not supported. */
  | { readonly kind: 'unsupportedPage'; readonly provider: ImageProvider }
  /** No provider knows the site. */
  | { readonly kind: 'unsupportedSite' };

/**
 * Keeps the available providers and picks the right one for a URL.
 *
 * It combines the Registry pattern with a Chain of Responsibility: providers are asked
 * in registration order and the first one that can handle the URL wins.
 */
export class ProviderRegistry {
  readonly #providers: ImageProvider[] = [];

  /** @param providers - Providers to register, in priority order. */
  constructor(providers: Iterable<ImageProvider> = []) {
    for (const provider of providers) this.register(provider);
  }

  /**
   * Adds a provider. Providers registered first take precedence.
   * @returns The registry itself, to allow chaining.
   * @throws {Error} When another provider already uses the same id.
   */
  register(provider: ImageProvider): this {
    if (this.#providers.some(({ id }) => id === provider.id)) {
      throw new Error(`A provider with id "${provider.id}" is already registered`);
    }
    this.#providers.push(provider);
    return this;
  }

  /** Descriptors of every registered provider, in priority order. */
  list(): readonly ProviderDescriptor[] {
    return [...this.#providers];
  }

  /**
   * Finds the provider able to read a page.
   * @param url - Normalised page URL.
   */
  resolve(url: URL): ProviderResolution {
    const provider = this.#providers.find((candidate) => candidate.canHandle(url));
    if (provider) return { kind: 'supported', provider };

    const host = url.hostname.toLowerCase();
    const owner = this.#providers.find((candidate) => candidate.pageHosts.includes(host));
    return owner ? { kind: 'unsupportedPage', provider: owner } : { kind: 'unsupportedSite' };
  }
}
