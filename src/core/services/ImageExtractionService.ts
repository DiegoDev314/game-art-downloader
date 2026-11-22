import { AppError } from '../domain/AppError.ts';
import type { ExtractionResult, ProviderResult } from '../domain/ExtractionResult.ts';
import { sortImagesByGroup, type DiscoveredImage } from '../domain/ImageAsset.ts';
import type { FileNamingStrategy } from '../ports/FileNamingStrategy.ts';
import type { HttpClient } from '../ports/HttpClient.ts';
import type { RelatedProgress } from '../ports/ImageProvider.ts';
import { parseUserUrl } from '../utils/url.ts';
import type { ProviderRegistry } from './ProviderRegistry.ts';

/** Collaborators of {@link ImageExtractionService}. */
export interface ImageExtractionDependencies {
  readonly registry: ProviderRegistry;
  readonly http: HttpClient;
  readonly naming: FileNamingStrategy;
}

/** Receives the progress of an extraction. */
export interface ExtractionListener {
  /** The images of the game itself, while related images are still being found. */
  readonly onPartialResult?: (result: ExtractionResult) => void;
  /** Progress of the search for related images (add-on pages read so far). */
  readonly onRelatedProgress?: (progress: RelatedProgress) => void;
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
   * @param listener - Receives the partial result (the images of the game itself) and the
   *   progress of the search for related images, so the interface can show them at once.
   * @throws {AppError} With a code describing what went wrong.
   */
  async extract(input: string, signal?: AbortSignal, listener: ExtractionListener = {}): Promise<ExtractionResult> {
    const url = parseUserUrl(input);
    const resolution = this.#registry.resolve(url);
    if (resolution.kind !== 'supported') {
      throw new AppError(resolution.kind, `No provider can read ${url.href}`, { host: url.hostname });
    }

    const { provider } = resolution;
    const normalise = (result: ProviderResult, isComplete: boolean): ExtractionResult => ({
      providerId: provider.id,
      providerName: provider.displayName,
      sourceUrl: url.href,
      title: result.title?.trim() || null,
      assets: this.#naming.assignStems(sortImagesByGroup(uniqueById(result.images))),
      notices: result.notices ?? [],
      isComplete,
    });

    let result: ProviderResult;
    try {
      result = await provider.extract(url, {
        http: this.#http,
        signal,
        onPartialResult: (partial) => {
          if (partial.images.length > 0 && !signal?.aborted) listener.onPartialResult?.(normalise(partial, false));
        },
        onRelatedProgress: (progress) => {
          if (!signal?.aborted) listener.onRelatedProgress?.(progress);
        },
      });
    } catch (error) {
      throw AppError.from(error);
    }

    const extraction = normalise(result, true);
    if (extraction.assets.length === 0) {
      throw new AppError('noImages', `No images found at ${url.href}`, { host: url.hostname });
    }
    return extraction;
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
