# Image analysis and export

After every result, the application looks at the pictures themselves: it reads the real size of
each original file and finds the copies of the same picture, which stores publish under several
addresses, formats and sizes. Then it sorts the images and names the files.

## Contents

1. [Inspection](#1-inspection)
2. [Duplicate detection](#2-duplicate-detection)
3. [Order and groups](#3-order-and-groups)
4. [File names and the ZIP file](#4-file-names-and-the-zip-file)

---

## 1. Inspection

`CanvasImageInspector` (`src/infrastructure/browser/CanvasImageInspector.ts`) gives an
`ImageInspection` for each image. Each check can fail on its own; a failed check only leaves its
field out.

| Field         | How                                                                                     |
|---------------|-----------------------------------------------------------------------------------------|
| `dimensions`  | A `Range` request for the first 128 KiB of the original file (`downloadUrl`). `readImageDimensions` (`src/core/utils/imageHeader.ts`) reads the size from the header of PNG, JPEG, GIF and WebP files. The download stops as soon as the header and the first 64 KiB are read. |
| `contentHash` | `fileIdentity`: the size of the whole file (from `Content-Range`) and a SHA-256 of its first 64 KiB. Two addresses with the same value are the same file. |
| `fingerprint` | The preview drawn on a canvas at 17 × 16 pixels; `differenceHash` gives a 256-bit difference hash (`src/core/utils/fingerprint.ts`). |
| `detail`      | The preview drawn at 128 × 128 pixels in 16 grey levels (`encodeDetail`, `src/core/utils/detail.ts`). |

Every request goes through the proxy: a canvas cannot read the pixels of a cross-origin picture.
When the preview is the original itself (every archived file), the file is downloaded once for
all the checks.

**Queue.** `useImageAnalysis` (`src/features/gallery/useImageAnalysis.ts`) keeps one
`InspectionQueue` per result (`ImageAnalysisService.createQueue`). It inspects each image once,
6 at a time. When images are added later (the add-ons, the art of other stores, older art), only
the new ones are queued and the inspections in flight go on.

**Cache.** `CachingImageInspector` answers from `IndexedDbInspectionCache` first (memory, then
IndexedDB). The key is `INSPECTION_VERSION`, the download address and the preview address; only
complete inspections are stored, and entries older than 30 days are inspected again. Increase
`INSPECTION_VERSION` whenever an inspection is computed differently.

## 2. Duplicate detection

`ImageAnalysisService.deduplicate(assets, inspections, {pageLocale})` groups the images that show
the same picture (connected components of "looks the same"), keeps the one with the most pixels
(the first one shown on a tie) and marks the others as copies, with a `DuplicateReason`:
`identical`, `lowerResolution` or `reframed`. Copies are hidden, never removed: the user can show
them.

Two images are copies when one of these holds:

1. **Same file.** The same `contentHash`. Nothing else is compared.
2. **Same picture.** All of:
   - fingerprints at most 12 bits apart out of 256 (`DUPLICATE_MAX_DISTANCE`; copies measure 0
     to 3, different art of one series about 25 or more);
   - aspect ratios within 2 % when both sizes are known (a crop is not a copy);
   - no changed area between the detail thumbnails (`haveDifferentDetails`). A pixel counts as
     changed when its grey level differs by 2 or more and by at least half the local contrast;
     7 or more changed pixels in one 8 × 8 area (`DETAIL_MIN_CHANGED_PIXELS`) mean a different
     picture, typically a translated logo or subtitle that the fingerprint cannot see.
3. **Same cover with another framing** (`areReframedCopies`, `src/core/utils/reframing.ts`).
   Regional stores often zoom and move one key art for their layout. Conditions:
   - both are covers of the same variant and of the same add-on (the comparison costs tens of
     milliseconds per pair, and covers are few);
   - their stores share a language (`en-us` and `en-gb`); the images of the page take
     `pageLocale`. Between languages, a small difference is usually a translated subtitle;
   - aspect ratios within 2 %;
   - `alignDetails` finds a zoom and an offset with a correlation of at least 0.88, and they are a
     real change of framing;
   - once aligned block by block, no 8 × 8 area has more than 21 changed pixels
     (`REFRAMING_MAX_CHANGED_PIXELS`).

The thresholds come from real store art (see the comments of `detail.ts` and `reframing.ts`). In
doubt, the rules keep two images apart, so that a regional version is not hidden by mistake
([KI-3](known-issues.md#ki-3-two-kinds-of-near-copies-cannot-be-told-apart)).

**When copies are found.** The copies of a list are found once, when its last image is inspected:
hiding them one by one would move the grid under the pointer. Images added after an analysis
ended stay out of the gallery (`held`) until the analysis that includes them ends, so they never
show next to their copies. The images of stores that the user hid are left out before the
analysis, so a hidden image never hides its copies from other stores.

## 3. Order and groups

`ImageAnalysisService.arrange` gives the images to show, in display order: every image that is not
a copy, plus the copies whose section shows them. The base order is the game first, then each
add-on, and inside each by category (cover, screenshot, artwork, logo, other). Inside each
category, the order that the user chose (`IMAGE_SORT_ORDERS`):

| Order         | Inside each category                                                                  |
|---------------|---------------------------------------------------------------------------------------|
| `aspectRatio` | From the widest to the narrowest picture (16:9, 4:3, 1:1, 2:3…), so the rows of the justified grid are even. Default. |
| `resolution`  | From the most to the fewest pixels.                                                   |
| `date`        | From the newest version to the oldest (`artTimeOf`): the art shown now, the art of past events, the archived versions by date, the undated ones last. |
| `page`        | The order of the page.                                                                |

Images of unknown size go last. Each section can also be split into groups, under a heading
(`IMAGE_GROUPINGS`, `src/features/gallery/grouping.ts`):

| Grouping      | Groups                                                                                 |
|---------------|----------------------------------------------------------------------------------------|
| `none`        | No groups. Default.                                                                    |
| `resolution`  | Exact size, the largest first.                                                         |
| `aspectRatio` | A common shape (`16:9`, `2:3`…, within 1.5 %), else the ratio to two decimals; the widest first. |
| `date`        | Current art, past events, then one group per year, the newest first.                   |
| `language`    | The store of the link first, then the other stores in alphabetical order.              |

Images are sorted by group and then by the order. `arrange` gives the file stems again in the new
order, so the names follow what the user sees.

## 4. File names and the ZIP file

`CategoryFolderNamingStrategy` (`src/core/naming`) names every file.

| Item                  | Format                                                   | Example                               |
|-----------------------|----------------------------------------------------------|---------------------------------------|
| File stem             | `<category>[-<variant>]-<number>`                        | `cover-portrait-01`                   |
| Art of another store  | `<category>[-<variant>]-<locale>-<number>`               | `cover-square-ja-jp-01`               |
| Seasonal or older art | `<category>[-<variant>]-<version>-<number>`              | `cover-wide-seasonal-01`, `logo-archived-2021-01` |
| Path in the ZIP file  | `<folder>/<stem>.<extension>`                            | `screenshots/screenshot-03.jpg`       |
| Add-on in the ZIP file| `dlc/<add-on name>/<stem>.<extension>`                   | `dlc/Episode Aigis/cover-wide-01.png` |
| Single image          | `<title or add-on name> - <stem>.<extension>`            | `HELLDIVERS 2 - logo-01.png`          |
| ZIP file              | `<title>.zip`, or `game-images.zip` without a title      | `HELLDIVERS 2.zip`                    |

Folders: `covers/`, `screenshots/`, `artwork/`, `logos/`, `other/` and `dlc/`. Numbers start at
`01` for each kind of file (category, variant, locale and version), and again inside each add-on.
The version slug is `seasonal`, `seasonal-past` or `archived-<year>`.

Paths are given for the whole archive at once (`archiveLayout`), so every path is unique: when two
add-ons would get the same folder (the same name, or names that differ only in case or in
characters that file names cannot hold), the later one in display order gets `<name> (2)`, `(3)`…

Names are given again whenever the order or the visible images change (see
[Order and groups](#3-order-and-groups)): the name of a file in the ZIP file is the one shown in
the gallery at the time of the download. `sanitizeFileName` removes the characters that Windows,
macOS or Linux reject, keeps Unicode letters, renames reserved Windows names (`CON`, `NUL`…) and
limits the length (80 characters for an add-on folder or a single image, 100 for the ZIP file).

**Format of each file.** `AssetDownloader` takes the extension from the `Content-Type` of the
answer, else from the address, else `jpg`. For `application/octet-stream` it reads the first bytes
(`extensionFromSignature`); an answer that is not an image fails with `invalidContent`.

**Export** (`ZipExportService`). The selected images are downloaded 4 at a time. Each file enters
the archive as soon as it has its turn in display order; files that arrive early wait as blobs.
`FflateArchiveWriter` stores the files without compression (pictures are already compressed) and
turns every piece of output into a blob at once, so an export needs about the size of one image
in memory besides the finished archive. A file that fails is skipped and reported; when every file
fails, the error is `exportFailed`. With the option on (default), `sources.txt` lists the path and
the original address of every file, after a header with the title, the page and the date.
`AnchorFileSaver` starts the download.

`SingleImageDownloadService` downloads one image under its single-image name.
