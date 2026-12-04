import {appConfig, type AppConfig} from '../config/appConfig.ts';
import {CategoryFolderNamingStrategy} from '../core/naming/CategoryFolderNamingStrategy.ts';
import type {ProviderDescriptor} from '../core/ports/ImageProvider.ts';
import type {TextClipboard} from '../core/ports/TextClipboard.ts';
import {AssetDownloader} from '../core/services/AssetDownloader.ts';
import {CachingImageInspector} from '../core/services/CachingImageInspector.ts';
import {ImageAnalysisService} from '../core/services/ImageAnalysisService.ts';
import {ImageExtractionService} from '../core/services/ImageExtractionService.ts';
import {ProviderRegistry} from '../core/services/ProviderRegistry.ts';
import {SingleImageDownloadService} from '../core/services/SingleImageDownloadService.ts';
import {ZipExportService} from '../core/services/ZipExportService.ts';
import {FflateArchiveWriter} from '../infrastructure/archive/FflateArchiveWriter.ts';
import {AnchorFileSaver} from '../infrastructure/browser/AnchorFileSaver.ts';
import {CanvasImageInspector} from '../infrastructure/browser/CanvasImageInspector.ts';
import {IndexedDbInspectionCache} from '../infrastructure/browser/IndexedDbInspectionCache.ts';
import {NavigatorClipboard} from '../infrastructure/browser/NavigatorClipboard.ts';
import {createProxyUrlResolver, FetchHttpClient} from '../infrastructure/http/FetchHttpClient.ts';
import {createHostThrottledFetch} from '../infrastructure/http/hostThrottle.ts';
import {WAYBACK_HOST} from '../core/utils/archive.ts';
import {imageProviders} from '../providers';

/** Requests to the Internet Archive in flight at most. */
const ARCHIVE_CONCURRENCY = 2;
/** Shortest time between the starts of two requests to the Internet Archive (20 a minute at most). */
const ARCHIVE_MIN_INTERVAL_MS = 3000;
/** Answers of a refusal: 429, and 502 from the proxy when the archive closes the connection. */
const ARCHIVE_REFUSALS = [429, 502];
/** Pause of every request to the archive after a refusal. */
const ARCHIVE_COOLDOWN_MS = 60_000;

/** Everything the UI needs, behind abstractions it can be tested with. */
export interface AppServices {
	/** Supported sites, in priority order. */
	readonly providers: readonly ProviderDescriptor[];
	readonly extraction: ImageExtractionService;
	/** Resolution of each image and detection of copies of the same picture. */
	readonly analysis: ImageAnalysisService;
	readonly zipExport: ZipExportService;
	readonly singleDownload: SingleImageDownloadService;
	readonly clipboard: TextClipboard;
}

/**
 * Composition root: the only place where concrete implementations are chosen and wired
 * together (Dependency Injection). Swapping an implementation, e.g. another ZIP library or
 * another proxy, only touches this function.
 * @param config - Runtime configuration.
 */
export function createAppServices(config: AppConfig = appConfig): AppServices {
	const resolveUrl = createProxyUrlResolver(config.proxyUrl);
	// One budget for every request to the Internet Archive (search, checks, analysis): it stops
	// accepting the connections of an address that sends too many requests.
	const fetchImpl = createHostThrottledFetch(globalThis.fetch.bind(globalThis), {
		hosts: [WAYBACK_HOST],
		concurrency: ARCHIVE_CONCURRENCY,
		minIntervalMs: ARCHIVE_MIN_INTERVAL_MS,
		cooldownStatuses: ARCHIVE_REFUSALS,
		cooldownMs: ARCHIVE_COOLDOWN_MS,
	});
	const http = new FetchHttpClient({resolveUrl, fetchImpl});
	const registry = new ProviderRegistry(imageProviders);
	const naming = new CategoryFolderNamingStrategy();
	const downloader = new AssetDownloader({http});
	const saver = new AnchorFileSaver();

	return {
		providers: registry.list(),
		extraction: new ImageExtractionService({registry, http, naming}),
		analysis: new ImageAnalysisService({
			inspector: new CachingImageInspector(new CanvasImageInspector({resolveUrl, fetchImpl}), new IndexedDbInspectionCache()),
			naming,
		}),
		zipExport: new ZipExportService({downloader, naming, saver, createArchive: () => new FflateArchiveWriter()}),
		singleDownload: new SingleImageDownloadService({downloader, naming, saver}),
		clipboard: new NavigatorClipboard(),
	};
}
