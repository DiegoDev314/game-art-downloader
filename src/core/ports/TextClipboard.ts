/** Writes text to the system clipboard. */
export interface TextClipboard {
  /**
   * @param text - Text to copy.
   * @throws {Error} When the clipboard is not available or access is denied.
   */
  writeText(text: string): Promise<void>;
}
