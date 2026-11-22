/** Hands a generated file over to the user, e.g. by starting a browser download. */
export interface FileSaver {
  /**
   * @param file - Contents of the file.
   * @param fileName - Suggested name, including the extension.
   */
  save(file: Blob, fileName: string): void;
}
