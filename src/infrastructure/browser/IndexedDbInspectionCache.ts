import type { ImageInspection } from '../../core/domain/ImageInspection.ts';
import type { InspectionCache } from '../../core/ports/InspectionCache.ts';

const DATABASE_NAME = 'game-art-downloader';
const DATABASE_VERSION = 1;
const STORE_NAME = 'inspections';

/** Entries older than this are inspected again, in case a CDN reused a URL. */
const DEFAULT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** What is stored for each key. */
interface StoredInspection {
  readonly inspection: ImageInspection;
  readonly savedAt: number;
}

/** Options of {@link IndexedDbInspectionCache}. */
export interface IndexedDbInspectionCacheOptions {
  /** Maximum age of an entry, in milliseconds. Defaults to 30 days. */
  readonly maxAgeMs?: number;
  /** Clock, injectable for tests. */
  readonly now?: () => number;
  /** IndexedDB implementation. Defaults to the browser one; without it, only memory is used. */
  readonly indexedDB?: IDBFactory;
}

/**
 * {@link InspectionCache} kept in IndexedDB, so it survives reloads and new visits, with an
 * in-memory layer in front of it for the current page. When IndexedDB is not available
 * (private mode, blocked site data…), the cache works from memory only.
 */
export class IndexedDbInspectionCache implements InspectionCache {
  readonly #memory = new Map<string, StoredInspection>();
  readonly #maxAgeMs: number;
  readonly #now: () => number;
  readonly #database: Promise<IDBDatabase | null>;

  constructor({ maxAgeMs = DEFAULT_MAX_AGE_MS, now = Date.now, indexedDB = globalThis.indexedDB }: IndexedDbInspectionCacheOptions = {}) {
    this.#maxAgeMs = maxAgeMs;
    this.#now = now;
    this.#database = indexedDB ? openDatabase(indexedDB).catch(() => null) : Promise.resolve(null);
  }

  async get(key: string): Promise<ImageInspection | undefined> {
    const stored = this.#memory.get(key) ?? (await this.#read(key));
    if (!stored || this.#now() - stored.savedAt > this.#maxAgeMs) return undefined;
    this.#memory.set(key, stored);
    return stored.inspection;
  }

  async set(key: string, inspection: ImageInspection): Promise<void> {
    const stored: StoredInspection = { inspection, savedAt: this.#now() };
    this.#memory.set(key, stored);
    const database = await this.#database;
    if (!database) return;
    await request(database.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(stored, key)).catch(() => undefined);
  }

  async #read(key: string): Promise<StoredInspection | undefined> {
    const database = await this.#database;
    if (!database) return undefined;
    try {
      const value: unknown = await request(database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key));
      return isStoredInspection(value) ? value : undefined;
    } catch {
      return undefined;
    }
  }
}

function openDatabase(indexedDB: IDBFactory): Promise<IDBDatabase> {
  const opening = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
  opening.addEventListener('upgradeneeded', () => {
    if (!opening.result.objectStoreNames.contains(STORE_NAME)) opening.result.createObjectStore(STORE_NAME);
  });
  return request(opening);
}

/** Wraps an IndexedDB request in a promise. */
function request<T>(idbRequest: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    idbRequest.addEventListener('success', () => resolve(idbRequest.result));
    idbRequest.addEventListener('error', () => reject(idbRequest.error ?? new Error('IndexedDB request failed')));
  });
}

/** Checks the shape of a stored value: the database may hold data from another version. */
function isStoredInspection(value: unknown): value is StoredInspection {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<StoredInspection>;
  return typeof candidate.savedAt === 'number' && typeof candidate.inspection === 'object' && candidate.inspection !== null;
}
