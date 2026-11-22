import { AppError } from '../domain/AppError.ts';
import type { ExtractionResult, ProviderResult } from '../domain/ExtractionResult.ts';
import { IMAGE_CATEGORIES, type DiscoveredImage } from '../domain/ImageAsset.ts';
import type { FileNamingStrategy } from '../ports/FileNamingStrategy.ts';
import type { HttpClient } from '../ports/HttpClient.ts';
import { parseUserUrl } from '../utils/url.ts';
import type { ProviderRegistry } from './ProviderRegistry.ts';

/** Collaborators of {@link ImageExtractionService}. */
export interface ImageExtractionDependencies {
  readonly registry: ProviderRegistry;
  readonly http: HttpClient;
  readonly naming: FileNamingStrategy;
}

/**
 * Use case: "find every image of the game shown at this URL".
 *
 * It validates the URL, delegates the extraction to the matching provider and normalises
 * the result (no duplicates, category order and stable file names), so every provider
 * behaves the same from the UI's point of view.
 */
export class ImageExtractionService {
  readonly #registry: ProviderRegistry;
  readonly #http: HttpClient;
  readonly #naming: FileNamingStrategy;

  constructor({ registry, http, naming }: ImageExtractionDependencies) {
    this.#registry = registry;
    this.#http = http;
    this.#naming = naming;
  }

  /**
   * @param input - URL typed or pasted by the user.
   * @param signal - Cancels the extraction when aborted.
   * @throws {AppError} With a code describing what went wrong.
   */
  async extract(input: string, signal?: AbortSignal): Promise<ExtractionResult> {
    const url = parseUserUrl(input);
    const resolution = this.#registry.resolve(url);
    if (resolution.kind !== 'supported') {
      throw new AppError(resolution.kind, `No provider can read ${url.href}`, { host: url.hostname });
    }

    const { provider } = resolution;
    let result: ProviderResult;
    try {
      result = await provider.extract(url, { http: this.#http, signal });
    } catch (error) {
      throw AppError.from(error);
    }

    const images = sortByCategory(uniqueById(result.images));
    if (images.length === 0) {
      throw new AppError('noImages', `No images found at ${url.href}`, { host: url.hostname });
    }

    return {
      providerId: provider.id,
      providerName: provider.displayName,
      sourceUrl: url.href,
      title: result.title?.trim() || null,
      assets: this.#naming.assignStems(images),
    };
  }
}

/** Removes images with a repeated id, keeping the first occurrence. */
function uniqueById(images: readonly DiscoveredImage[]): DiscoveredImage[] {
  const seen = new Set<string>();
  return images.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Stable sort following the order of {@link IMAGE_CATEGORIES}. */
function sortByCategory(images: readonly DiscoveredImage[]): DiscoveredImage[] {
  return images.toSorted((a, b) => IMAGE_CATEGORIES.indexOf(a.category) - IMAGE_CATEGORIES.indexOf(b.category));
}
