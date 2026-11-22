import { appConfig, type AppConfig } from '../config/appConfig.ts';
import { CategoryFolderNamingStrategy } from '../core/naming/CategoryFolderNamingStrategy.ts';
import type { ProviderDescriptor } from '../core/ports/ImageProvider.ts';
import type { TextClipboard } from '../core/ports/TextClipboard.ts';
import { AssetDownloader } from '../core/services/AssetDownloader.ts';
import { CachingImageInspector } from '../core/services/CachingImageInspector.ts';
import { ImageAnalysisService } from '../core/services/ImageAnalysisService.ts';
import { ImageExtractionService } from '../core/services/ImageExtractionService.ts';
import { ProviderRegistry } from '../core/services/ProviderRegistry.ts';
import { SingleImageDownloadService } from '../core/services/SingleImageDownloadService.ts';
import { ZipExportService } from '../core/services/ZipExportService.ts';
import { FflateArchiveWriter } from '../infrastructure/archive/FflateArchiveWriter.ts';
import { AnchorFileSaver } from '../infrastructure/browser/AnchorFileSaver.ts';
import { CanvasImageInspector } from '../infrastructure/browser/CanvasImageInspector.ts';
import { IndexedDbInspectionCache } from '../infrastructure/browser/IndexedDbInspectionCache.ts';
import { NavigatorClipboard } from '../infrastructure/browser/NavigatorClipboard.ts';
import { FetchHttpClient, createProxyUrlResolver } from '../infrastructure/http/FetchHttpClient.ts';
import { imageProviders } from '../providers';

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
  const http = new FetchHttpClient({ resolveUrl });
  const registry = new ProviderRegistry(imageProviders);
  const naming = new CategoryFolderNamingStrategy();
  const downloader = new AssetDownloader({ http });
  const saver = new AnchorFileSaver();

  return {
    providers: registry.list(),
    extraction: new ImageExtractionService({ registry, http, naming }),
    analysis: new ImageAnalysisService({
      inspector: new CachingImageInspector(new CanvasImageInspector({ resolveUrl }), new IndexedDbInspectionCache()),
      naming,
    }),
    zipExport: new ZipExportService({ downloader, naming, saver, createArchive: () => new FflateArchiveWriter() }),
    singleDownload: new SingleImageDownloadService({ downloader, naming, saver }),
    clipboard: new NavigatorClipboard(),
  };
}
