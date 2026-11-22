import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../../app/useServices.ts';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import { useNotifications } from '../notifications/useNotifications.ts';

/** How long the "Link copied" confirmation stays visible. */
const CONFIRMATION_MS = 2000;

/** What {@link useCopyLink} exposes. */
export interface CopyLink {
  /** Id of the image whose link was just copied, or `null`. */
  readonly copiedId: string | null;
  /** Copies the direct link to the original image. */
  readonly copy: (asset: ImageAsset) => void;
}

/** Copies direct image links to the clipboard, with a short confirmation. */
export function useCopyLink(): CopyLink {
  const { clipboard } = useServices();
  const { notify } = useNotifications();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const copy = useCallback(
    (asset: ImageAsset) => {
      clipboard
        .writeText(asset.downloadUrl)
        .then(() => {
          setCopiedId(asset.id);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopiedId(null), CONFIRMATION_MS);
        })
        .catch(() => notify({ tone: 'error', message: { id: 'notify.copyFailed' } }));
    },
    [clipboard, notify],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  return { copiedId, copy };
}
