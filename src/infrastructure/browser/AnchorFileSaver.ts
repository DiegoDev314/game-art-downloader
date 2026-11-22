import type { FileSaver } from '../../core/ports/FileSaver.ts';

/** Delay before releasing the object URL; revoking it immediately can cancel the download. */
const REVOKE_DELAY_MS = 60_000;

/**
 * {@link FileSaver} that starts a browser download through a temporary `<a download>` link.
 */
export class AnchorFileSaver implements FileSaver {
  save(file: Blob, fileName: string): void {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    globalThis.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  }
}
