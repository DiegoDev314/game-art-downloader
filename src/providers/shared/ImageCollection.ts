import type { DiscoveredImage } from '../../core/domain/ImageAsset.ts';

/**
 * Accumulates discovered images, keeping insertion order and removing duplicates.
 *
 * When the same image is found twice, the most descriptive entry wins: a known category
 * beats `other`, a variant beats none and alternative text beats none.
 */
export class ImageCollection {
  readonly #images = new Map<string, DiscoveredImage>();

  /** Number of distinct images collected so far. */
  get size(): number {
    return this.#images.size;
  }

  /** Adds an image, or upgrades an existing one with the same id. */
  add(image: DiscoveredImage): void {
    const current = this.#images.get(image.id);
    if (!current || informationScore(image) > informationScore(current)) {
      this.#images.set(image.id, image);
    }
  }

  /** Adds several images, in order. */
  addAll(images: Iterable<DiscoveredImage>): void {
    for (const image of images) this.add(image);
  }

  /** The collected images, in the order they were first found. */
  toArray(): DiscoveredImage[] {
    return [...this.#images.values()];
  }
}

/** How descriptive an entry is; higher scores replace lower ones. */
function informationScore(image: DiscoveredImage): number {
  return (image.category === 'other' ? 0 : 4) + (image.variant ? 2 : 0) + (image.altText ? 1 : 0);
}
