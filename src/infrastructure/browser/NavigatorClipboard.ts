import type { TextClipboard } from '../../core/ports/TextClipboard.ts';

/** {@link TextClipboard} backed by the asynchronous Clipboard API. */
export class NavigatorClipboard implements TextClipboard {
  async writeText(text: string): Promise<void> {
    if (!globalThis.navigator?.clipboard) throw new Error('Clipboard API not available');
    await globalThis.navigator.clipboard.writeText(text);
  }
}
