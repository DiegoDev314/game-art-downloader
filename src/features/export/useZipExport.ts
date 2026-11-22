import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../../app/useServices.ts';
import { AppError } from '../../core/domain/AppError.ts';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import type { ExportProgress } from '../../core/services/ZipExportService.ts';
import { describeError } from '../../i18n/describeError.ts';
import { useNotifications } from '../notifications/useNotifications.ts';

/** State of the ZIP export. */
export type ZipExportState =
  | { readonly status: 'idle' }
  | { readonly status: 'running'; readonly progress: ExportProgress };

/** Options the UI passes to an export. */
export interface ZipExportRequest {
  readonly title: string | null;
  readonly sourcePageUrl: string;
  readonly includeSourceList: boolean;
}

/** What {@link useZipExport} exposes. */
export interface ZipExport {
  readonly state: ZipExportState;
  /** Downloads the given images as a ZIP file. Ignored while another export is running. */
  readonly start: (assets: readonly ImageAsset[], request: ZipExportRequest) => void;
  /** Cancels the running export. */
  readonly cancel: () => void;
}

/** Runs the ZIP export use case, tracks its progress and notifies the outcome. */
export function useZipExport(): ZipExport {
  const { zipExport } = useServices();
  const { notify } = useNotifications();
  const [state, setState] = useState<ZipExportState>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);

  const start = useCallback(
    (assets: readonly ImageAsset[], request: ZipExportRequest) => {
      if (controllerRef.current || assets.length === 0) return;
      const controller = new AbortController();
      controllerRef.current = controller;
      setState({ status: 'running', progress: { phase: 'downloading', total: assets.length, completed: 0, failed: 0, bytes: 0 } });

      zipExport
        .export(assets, {
          ...request,
          signal: controller.signal,
          onProgress: (progress) => {
            if (!controller.signal.aborted) setState({ status: 'running', progress });
          },
        })
        .then((report) => {
          notify({
            tone: 'success',
            message: { id: 'notify.exportDone', values: { count: report.savedCount, fileName: report.fileName } },
          });
          if (report.failures.length > 0) {
            notify({ tone: 'warning', message: { id: 'notify.exportSkipped', values: { count: report.failures.length } } });
          }
        })
        .catch((error: unknown) => {
          const appError = AppError.from(error);
          if (appError.code !== 'aborted') notify({ tone: 'error', message: describeError(appError) });
        })
        .finally(() => {
          controllerRef.current = null;
          setState({ status: 'idle' });
        });
    },
    [zipExport, notify],
  );

  const cancel = useCallback(() => controllerRef.current?.abort(), []);

  useEffect(() => () => controllerRef.current?.abort(), []);

  return { state, start, cancel };
}
