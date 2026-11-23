import type {StoreMedia} from './storeMedia.ts';
import {collectStoreMedia} from './storeMedia.ts';

/**
 * Readers for the add-on (DLC) data that PlayStation pages embed.
 *
 * Store and PlayStation.com pages embed Apollo caches as JSON: `{ "cache": { "ROOT_QUERY": …,
 * "Product:<id>": …, "Concept:<id>": … } }`, where objects point to each other with
 * `{ "__ref": "Product:<id>" }`. The add-ons of a product come from the root query
 * `addOnProductsByProductIdRetrieve(…)`, which lists up to 48 products.
 */

/** An add-on listed by a product page. */
export interface StoreAddOn {
	/** Store product id, e.g. `JP0005-PPSA07651_00-ADDCONTENT100012`. */
	readonly productId: string;
	readonly name: string;
	/** Kind of add-on in the page language, e.g. "追加アイテム" or "Costume". */
	readonly kind?: string;
	/** Square cover of the add-on, used when its own page cannot be read. */
	readonly boxArtUrl?: string;
}

const ADD_ON_QUERY_PREFIX = 'addOnProductsByProductIdRetrieve';

/**
 * Lists the add-ons of the product shown by a page, in store order, without duplicates.
 * @param documents - Parsed JSON scripts of the page.
 * @returns The add-ons, or an empty list when the page does not list any.
 */
export function findAddOnProducts(documents: readonly unknown[]): StoreAddOn[] {
	const addOns = new Map<string, StoreAddOn>();
	for (const cache of apolloCaches(documents)) {
		const root = asRecord(cache.ROOT_QUERY);
		if (!root) continue;
		for (const [key, value] of Object.entries(root)) {
			if (!key.startsWith(ADD_ON_QUERY_PREFIX)) continue;
			const list = asRecord(value)?.addOnProducts;
			if (!Array.isArray(list)) continue;
			for (const entry of list) {
				const addOn = toAddOn(resolve(cache, entry));
				if (addOn && !addOns.has(addOn.productId)) addOns.set(addOn.productId, addOn);
			}
		}
	}
	return [...addOns.values()];
}

/**
 * Tells whether a page lists the add-ons of its product, even when the list is empty.
 * @param documents - Parsed JSON scripts of the page.
 */
export function hasAddOnList(documents: readonly unknown[]): boolean {
	return apolloCaches(documents).some((cache) => Object.keys(asRecord(cache.ROOT_QUERY) ?? {}).some((key) => key.startsWith(ADD_ON_QUERY_PREFIX)));
}

/**
 * Id of the main product of a concept page (`Concept.defaultProduct`). Concept pages do not
 * list add-ons; the page of this product does.
 * @param documents - Parsed JSON scripts of the page.
 */
export function findDefaultProductId(documents: readonly unknown[]): string | null {
	for (const cache of apolloCaches(documents)) {
		for (const [key, value] of Object.entries(cache)) {
			if (!key.startsWith('Concept:')) continue;
			const defaultProduct = asRecord(value)?.defaultProduct;
			// The pointer names the product, which is often stored in another script of the page.
			const ref = asRecord(defaultProduct)?.['__ref'];
			if (typeof ref === 'string' && ref.startsWith(PRODUCT_REF) && ref.length > PRODUCT_REF.length) return ref.slice(PRODUCT_REF.length);
			const product = asRecord(resolve(cache, defaultProduct));
			if (typeof product?.id === 'string') return product.id;
		}
	}
	return null;
}

const PRODUCT_REF = 'Product:';

/**
 * Media of one product only. Product pages also embed the media of the game (its concept),
 * so a walk of the whole page would mix the art of the game with the art of the add-on.
 * @param documents - Parsed JSON scripts of the product page.
 * @param productId - Product whose media are wanted.
 */
export function findProductMedia(documents: readonly unknown[], productId: string): StoreMedia[] {
	const media: unknown[] = [];
	for (const cache of apolloCaches(documents)) {
		const product = asRecord(cache[`Product:${productId}`]);
		if (product) media.push(product.media, asRecord(product.personalizedMeta)?.media);
	}
	// The same media are listed twice (`media` and `personalizedMeta.media`): keep the first of each URL.
	const seen = new Set<string>();
	return collectStoreMedia(media).filter(({url}) => !seen.has(url) && Boolean(seen.add(url)));
}

const CONCEPT_PATH = /\/concept\/(\d+)(?:\/|$)/;
const CONCEPT_QUERY = /^conceptRetrieve\(\{"conceptId":"(\d+)"/;
const PRODUCT_PATH = /\/product\/([^/?#]+)/;

/**
 * Id of the concept (the game, across platforms of one generation and across regions) shown by
 * a PlayStation page. The same concept id is used by every regional Store, so it gives access to
 * the art of the game in other languages.
 *
 * It comes, by priority, from the URL of a concept page, from the concept query of a
 * PlayStation.com page, from the product of the URL, or from the concept the page mentions most.
 * @param documents - Parsed JSON scripts of the page.
 * @param pageUrl - URL of the page.
 * @returns The concept id, or `null` when the page does not name one.
 */
export function findConceptId(documents: readonly unknown[], pageUrl: URL): string | null {
	const fromPath = CONCEPT_PATH.exec(pageUrl.pathname)?.[1];
	if (fromPath) return fromPath;

	const caches = apolloCaches(documents);
	for (const cache of caches) {
		for (const key of Object.keys(asRecord(cache.ROOT_QUERY) ?? {})) {
			const fromQuery = CONCEPT_QUERY.exec(key)?.[1];
			if (fromQuery) return fromQuery;
		}
	}

	const productId = decodeURIComponentSafe(PRODUCT_PATH.exec(pageUrl.pathname)?.[1] ?? '');
	for (const cache of caches) {
		const ref = asRecord(asRecord(cache[`Product:${productId}`])?.concept)?.['__ref'];
		if (typeof ref === 'string' && ref.startsWith('Concept:')) return ref.slice('Concept:'.length);
	}

	const counts = new Map<string, number>();
	for (const cache of caches) {
		for (const key of Object.keys(cache)) {
			if (key.startsWith('Concept:')) counts.set(key.slice('Concept:'.length), (counts.get(key.slice('Concept:'.length)) ?? 0) + 1);
		}
	}
	return [...counts].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * Key that joins the regional versions of an add-on. Each region publishes the same add-on as a
 * product of its own (`EP0177-…`, `UP0177-…`, `JP0005-…`), but the last part of the product id,
 * its label, stays the same: `ADDCONTENT100012`, `ELDENRINGDLC0000`…
 * @param productId - Store product id, e.g. `JP0005-PPSA07651_00-ADDCONTENT100012`.
 * @returns The label, or the whole id when it does not have the usual three parts.
 */
export function addOnGroupKey(productId: string): string {
	const parts = productId.split('-');
	return parts.length >= 3 && parts.at(-1) ? `dlc:${parts.slice(2).join('-')}` : productId;
}

function decodeURIComponentSafe(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

/** The Apollo caches embedded in a page. */
function apolloCaches(documents: readonly unknown[]): Record<string, unknown>[] {
	return documents.flatMap((document) => {
		const cache = asRecord(asRecord(document)?.cache);
		return cache ? [cache] : [];
	});
}

/** Follows a `{ "__ref": "…" }` pointer; any other value is returned as is. */
function resolve(cache: Record<string, unknown>, value: unknown): unknown {
	const ref = asRecord(value)?.['__ref'];
	return typeof ref === 'string' ? cache[ref] : value;
}

function toAddOn(value: unknown): StoreAddOn | null {
	const product = asRecord(value);
	if (!product || typeof product.id !== 'string') return null;
	const name = [product.name, product.invariantName].find((candidate): candidate is string => typeof candidate === 'string' && candidate.trim() !== '');
	const kind = product.localizedStoreDisplayClassification;
	const boxArtUrl = asRecord(product.boxArt)?.url;
	return {
		productId: product.id,
		name: name?.trim() ?? product.id,
		...(typeof kind === 'string' && kind.trim() !== '' ? {kind: kind.trim()} : {}),
		...(typeof boxArtUrl === 'string' ? {boxArtUrl} : {}),
	};
}

function asRecord(value: unknown): Record<string, unknown> | null {
	return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}
