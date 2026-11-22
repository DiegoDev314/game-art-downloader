import { useCallback, useState } from 'react';
import { useServices } from '../../app/useServices.ts';
import { AppError } from '../../core/domain/AppError.ts';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import { describeError } from '../../i18n/describeError.ts';
import { useNotifications } from '../notifications/useNotifications.ts';

/** What {@link useSingleDownload} exposes. */
export interface SingleDownload {
  /** Ids of the images being downloaded. */
  readonly pending: ReadonlySet<string>;
  /** Downloads one image on its own and reports the outcome. */
  readonly download: (asset: ImageAsset, label: string) => void;
}

/**
 * Downloads individual images (no ZIP) and notifies the result.
 * @param title - Game title, used to name the files.
 */
export function useSingleDownload(title: string | null): SingleDownload {
  const { singleDownload } = useServices();
  const { notify } = useNotifications();
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());

  const download = useCallback(
    (asset: ImageAsset, label: string) => {
      setPending((current) => new Set(current).add(asset.id));
      singleDownload
        .download(asset, title)
        .then((fileName) => notify({ tone: 'success', message: { id: 'notify.downloadDone', values: { fileName } } }))
        .catch((error: unknown) => {
          const appError = AppError.from(error);
          if (appError.code === 'aborted') return;
          notify({
            tone: 'error',
            message: { id: 'notify.downloadFailed', values: { name: label } },
            detail: describeError(appError),
          });
        })
        .finally(() =>
          setPending((current) => {
            const next = new Set(current);
            next.delete(asset.id);
            return next;
          }),
        );
    },
    [singleDownload, title, notify],
  );

  return { pending, download };
}
