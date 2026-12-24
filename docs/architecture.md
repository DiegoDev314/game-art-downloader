# Architecture

Game Art Downloader is a single-page application. The user pastes the link of a game page; the
application finds every picture that the page publishes, gets the original file of each one,
hides the copies of the same picture and downloads the selection as a ZIP file or one by one.

## Contents

1. [System overview](#1-system-overview)
2. [Code organization](#2-code-organization)
3. [Composition and dependency injection](#3-composition-and-dependency-injection)
4. [Domain model](#4-domain-model)
5. [Errors](#5-errors)
6. [Main flows](#6-main-flows)
7. [Cancellation](#7-cancellation)
8. [Data kept in the browser](#8-data-kept-in-the-browser)
9. [Design patterns](#9-design-patterns)

---

## 1. System overview

The system has two parts:

- **The web application** (React, built with Vite). All the work happens in the browser: reading
  the pages, analysing the pictures and building the ZIP file.
- **A CORS proxy.** The stores do not send CORS headers, so a browser cannot read their pages or
  the pixels of their pictures. Every request that reads data (pages, APIs, image analysis,
  downloads) goes through a small proxy that only relays `GET` and `HEAD` requests to the hosts of
  the supported sites. It never sees the ZIP file. The gallery shows its previews with plain
  `<img>` elements, straight from the image servers (`referrer` policy `no-referrer`). See
  [CORS proxy](proxy.md).

```mermaid
flowchart LR
    User([User]) --> UI[Web application<br/>React, in the browser]
    UI -- "GET/HEAD …/api/proxy?url=…" --> Proxy[CORS proxy<br/>Vite plugin, desktop application<br/>or Cloudflare Worker]
    Proxy -- HTTPS --> PS[PlayStation<br/>store.playstation.com, www.playstation.com]
    Proxy -- HTTPS --> NIN[Nintendo<br/>nintendo.com, store.nintendo.com, store-jp.nintendo.com,<br/>ec.nintendo.com, search APIs]
    Proxy -- HTTPS --> ST[Steam<br/>api.steampowered.com, store.steampowered.com/api]
    Proxy -- HTTPS --> CDN[Image CDNs<br/>image.api.playstation.com, img-eshop.cdn.nintendo.net,<br/>shared.akamai.steamstatic.com…]
    Proxy -- HTTPS --> WB[Internet Archive<br/>web.archive.org]
```

| Environment       | Web application         | Proxy                                        |
|-------------------|-------------------------|----------------------------------------------|
| `npm run dev`     | Vite development server | Vite plugin at `/api/proxy`                  |
| `npm run preview` | Vite preview server     | Vite plugin at `/api/proxy`                  |
| Static host       | Files of `dist/`        | Cloudflare Worker, named by `VITE_PROXY_URL` |
| Desktop application | Files of `dist/`      | Main process of Electron, at `/api/proxy` ([Desktop application](desktop.md)) |

### What a search does

1. **Resolve.** `ProviderRegistry` picks the provider (the integration with one site) that
   accepts the link. A Wayback Machine link is read as the page it archives.
2. **Extract.** The provider reads the page or the API and returns the pictures it finds, each
   with a category (cover, screenshot, artwork, logo). The pictures of the game come first; the
   add-ons (DLC) and other related pictures follow.
3. **Analyse.** In the background, the application reads the real size of every original file
   and a fingerprint of its preview, finds the copies of the same picture and hides them.
4. **Export.** The user picks the pictures and downloads them as one ZIP file, with a folder per
   category, or one by one.

After a result, the user can ask for two more searches, which add pictures to it:

- **Art in other languages**: the same game in the stores of other regions, which often have a
  translated logo or a localized cover.
- **Older art**: earlier versions of the art, which the stores replaced and the Internet Archive
  kept, and on Steam the seasonal art of past events.

Both are opt-in, because they add requests to the stores and to the archive.

## 2. Code organization

The code follows a hexagonal architecture (ports and adapters). The domain knows neither React,
nor the browser, nor any store.

| Folder               | Layer        | Contents                                                                    |
|----------------------|--------------|-----------------------------------------------------------------------------|
| `src/core/domain`    | Domain       | `ImageAsset`, `ExtractionResult`, `ImageInspection`, `AppError`.            |
| `src/core/ports`     | Domain       | Interfaces that the use cases need (`HttpClient`, `ImageProvider`…).        |
| `src/core/services`  | Use cases    | Search, analysis, export, single download, provider selection, searches in the Internet Archive. |
| `src/core/naming`    | Use cases    | `CategoryFolderNamingStrategy`: file and folder names.                     |
| `src/core/utils`     | Domain       | Pure algorithms: URLs, image headers, fingerprints, detail thumbnails, reframing, archive addresses, concurrency. |
| `src/providers`      | Adapters     | One folder per site family (`playstation`, `nintendo`, `steam`) and `shared` helpers. |
| `src/infrastructure` | Adapters     | Browser implementations of the ports: `fetch`, canvas, IndexedDB, clipboard, downloads, fflate. |
| `src/app`            | Composition  | `compositionRoot.ts`, the services context, the `App` component and `FatalErrorBoundary`. |
| `src/config`         | Composition  | Proxy address from the environment.                                         |
| `src/features`       | Presentation | React components and hooks, one folder per feature.                         |
| `src/shared/ui`      | Presentation | Generic components (`Button`, `Select`, `Collapsible`…) and the SVG icons.  |
| `src/i18n`           | Presentation | Language detection, the `I18nProvider` and the message catalogues.         |
| `src/styles`         | Presentation | Design tokens (`tokens.css`) and global styles.                             |
| `src/testing`        | Tests        | Fakes of the ports and synthetic pictures.                                  |
| `proxy`              | Server       | The proxy handler, its host policy and its adapters.                        |
| `desktop`            | Desktop      | Main process of the Windows application: window, files, proxy and notice of a new version. |
| `e2e`                | Tests        | End-to-end tests (Playwright) and their fake stores.                        |
| `scripts`            | Tooling      | Screenshots and demo of the README (`capture-readme-screenshots.mjs`, `record-readme-demo.mjs`, `frames-to-webp.py`). |

### Dependency rule

Dependencies point inwards:

- `src/core` imports nothing outside `src/core`.
- `src/providers` imports only `src/core` and its own `shared` helpers. Providers must not use
  DOM APIs or `import.meta.env`: `vite.config.ts` and the Cloudflare Worker import
  `src/providers/index.ts` too, to build the host list of the proxy, and they have no DOM.
- `src/infrastructure` implements the ports of `src/core`.
- `src/features` reaches the use cases only through `useServices()`.
- `proxy` imports `src/providers/index.ts` (the host list) and `src/core/utils/archive.ts` (the
  rules for Wayback Machine addresses), nothing else of the application.

- `desktop` imports the proxy, `src/providers/index.ts` (the host list), the path of the proxy in
  `src/config` and the language helpers of `src/i18n`, nothing else of the application.

oxlint rejects import cycles (`import/no-cycle`).

### Ports and their adapters

| Port (`src/core/ports`) | Adapter                                  | Function                                                    |
|-------------------------|------------------------------------------|-------------------------------------------------------------|
| `HttpClient`            | `FetchHttpClient`                        | Text, binary data, `exists` and `probe` (`HEAD`) through the proxy. |
| `ImageProvider`         | The six providers ([Providers](providers.md)) | Reads the pages or the API of one site.                |
| `ImageInspector`        | `CanvasImageInspector`, wrapped by `CachingImageInspector` | Real size, file identity, fingerprint and detail thumbnail. |
| `InspectionCache`       | `IndexedDbInspectionCache`               | Keeps inspections between visits.                           |
| `ArchiveWriter`         | `FflateArchiveWriter`                    | Streams the ZIP file into blobs, one file at a time.        |
| `FileSaver`             | `AnchorFileSaver`                        | Starts a browser download.                                  |
| `TextClipboard`         | `NavigatorClipboard`                     | Copies links.                                               |
| `FileNamingStrategy`    | `CategoryFolderNamingStrategy`           | File stems, paths in the ZIP file and file names.           |

## 3. Composition and dependency injection

`createAppServices()` in `src/app/compositionRoot.ts` is the only place that chooses concrete
classes. `src/main.tsx` calls it once and puts the result in `ServicesContext`; components get
it with `useServices()`.

```text
FetchHttpClient ─┐ (proxy resolver + fetch paced for web.archive.org)
                 ├─ ImageExtractionService (registry, http, naming)
ProviderRegistry ┘
CachingImageInspector(CanvasImageInspector, IndexedDbInspectionCache) ─ ImageAnalysisService
AssetDownloader(http) ─┬─ ZipExportService (+ FflateArchiveWriter factory, AnchorFileSaver)
                       └─ SingleImageDownloadService (+ AnchorFileSaver)
NavigatorClipboard
```

| Service (`useServices()`) | Class                        | Function                                              |
|---------------------------|------------------------------|-------------------------------------------------------|
| `providers`               | `ProviderDescriptor[]`       | Supported sites, in priority order (for the search box). |
| `extraction`              | `ImageExtractionService`     | Search, art in other languages and older art.         |
| `analysis`                | `ImageAnalysisService`       | Inspection queue, copies and order of the images.     |
| `zipExport`               | `ZipExportService`           | ZIP export.                                           |
| `singleDownload`          | `SingleImageDownloadService` | Download of one image.                                |
| `clipboard`               | `NavigatorClipboard`         | Copy text.                                            |

The composition root also wraps `fetch` with `createHostThrottledFetch`
(`src/infrastructure/http/hostThrottle.ts`): every request to `web.archive.org`, from any part of
the application, waits for its turn. See [Pace of the archive](providers.md#64-the-internet-archive).

The services receive their collaborators in the constructor, so the tests pass the fakes of
`src/testing/fakes.ts`. Providers receive their HTTP client per call (`ExtractionContext`), so
the extraction service can give them a client that reads the Internet Archive instead.

## 4. Domain model

### 4.1 Images

A provider returns `DiscoveredImage` objects. The extraction service gives each one a file stem,
and the result is an `ImageAsset` (`src/core/domain/ImageAsset.ts`).

| Field                         | Description                                                                 |
|-------------------------------|-----------------------------------------------------------------------------|
| `id`                          | Key, unique in a result: usually the canonical CDN address. Two sources of one file share it. |
| `category`                    | `cover`, `screenshot`, `artwork`, `logo` or `other`, in display order.      |
| `variant`                     | Optional refinement (see below).                                            |
| `previewUrl`, `previewSrcSet` | Gallery picture and its responsive candidates.                              |
| `largePreviewUrl`             | Picture of the preview dialog.                                              |
| `downloadUrl`                 | The best file available: what is downloaded and inspected.                  |
| `sourceName`, `altText`       | Name on the CDN and alternative text of the site.                           |
| `addOn`                       | `AddOnReference` (`id`, `name`, `kind`, `pageUrl`) for the art of an add-on. |
| `locales`                     | Store locales (`ja-jp`…) where a search in other languages found it. Not set for the art of the page itself. |
| `version`                     | `ArtVersion` for art that is not the usual, current art: `seasonal` (shown now instead of the usual art), `pastSeasonal`, or `archived` with the date of its first capture. |
| `fileStem`                    | `ImageAsset` only, for example `cover-portrait-01`.                         |

| Category     | Variants used                                                                 |
|--------------|-------------------------------------------------------------------------------|
| `cover`      | `square`, `portrait`, `wide`, `fourByThree`, `edition`, `mobile`              |
| `screenshot` | `mobile`                                                                      |
| `artwork`    | `background`, `backgroundLayer`, `character`, `mobile`                        |
| `logo`       | none                                                                          |
| `other`      | `mobile`                                                                      |

`IMAGE_VARIANTS` is the closed list of variants. Each one needs a message `variant.<value>` and a
file-name slug in `CategoryFolderNamingStrategy`.

`sortImagesByGroup` is the base order everywhere: the images of the game first, then each add-on
in the order it was found; inside each group, by category.

### 4.2 Results and their capabilities

`ExtractionResult` (`src/core/domain/ExtractionResult.ts`) is what the interface shows:

| Field             | Description                                                               |
|-------------------|---------------------------------------------------------------------------|
| `providerId`, `providerName` | The provider that read the page.                               |
| `sourceUrl`       | The link as normalised (the snapshot address for an archived page).       |
| `title`           | Game title, or `null`.                                                    |
| `assets`          | The images, sorted and named.                                             |
| `notices`         | `addOnsNotListed` (with an alternative page) or `storeBlocked`.           |
| `snapshot`        | Timestamp and original page, for a Wayback Machine link.                  |
| `languageSearch`  | A `LanguageSearch`, when the game can be searched in other stores.        |
| `olderArtSearch`  | An `OlderArtSearch`, when older art can be searched.                      |
| `isComplete`      | `false` for the first, partial result (the game, without the add-ons).    |

`LanguageSearch` and `OlderArtSearch` are objects that the provider creates and the result
carries: they keep what they already read (stores, archived pages), so a second search only
reads what is new. Neither is offered for a snapshot.

| `LanguageSearch` member  | Function                                                               |
|--------------------------|------------------------------------------------------------------------|
| `pageLocale`             | Store of the page; its art is already in the result.                   |
| `locales`                | Stores that can be searched, in display order.                         |
| `expectedImageTypes`     | Kinds of art that the stores of the site usually publish (for the notice of missing art). |
| `search(request, context)` | Reads the requested stores, with or without the add-ons.             |
| `storePage(locale)`      | Optional: the page of the game in a store, whose archived copies hold its older art. |

| `OlderArtSearch` member  | Function                                                               |
|--------------------------|------------------------------------------------------------------------|
| `perStore`               | The older art is read store by store (PlayStation, Nintendo).          |
| `byDate`                 | A range of days can be read instead of one page per month.             |
| `search(context, request)` | Reads the archive; gives images as they are found (`onImages`).      |

## 5. Errors

Every layer throws `AppError` (`src/core/domain/AppError.ts`) with a code. Only the interface
turns a code into text (`error.<code>` in the catalogues, `describeError`).

| Code              | Cause                                                              |
|-------------------|--------------------------------------------------------------------|
| `invalidUrl`      | The input is not a web address.                                    |
| `unsupportedSite` | No provider knows the host.                                        |
| `unsupportedPage` | A provider knows the host but not this kind of page (also an archived Steam page). |
| `network`         | No answer (often: the proxy is not running).                       |
| `httpStatus`      | The site or the proxy answered with an error status.               |
| `invalidContent`  | The answer is not an image, or the archive sent a cut answer.      |
| `noImages`        | The page has no pictures that the provider recognises.             |
| `exportFailed`    | None of the selected images could be downloaded.                   |
| `aborted`         | Cancelled by the user. Never shown.                                |
| `unknown`         | Anything else (`AppError.from` wraps it).                          |

An `httpStatus` of 403 or 429 is a refusal of the site (`isBlockedError`): the interface shows
`error.blocked`, because only waiting helps, and the searches stop at once instead of insisting.

Errors that no code expects end in `FatalErrorBoundary` (`src/app/FatalErrorBoundary.tsx`), which
wraps the whole interface: an error thrown while React renders, or the failure to load the
catalogue of the default language, shows a short message with a button that reloads the page. Its
texts are kept out of the catalogues (`src/i18n/fatalErrorTexts.ts`), so it works without them.

## 6. Main flows

### 6.1 Search

```mermaid
sequenceDiagram
    participant UI as useImageSearch
    participant S as ImageExtractionService
    participant R as ProviderRegistry
    participant P as ImageProvider
    participant H as HttpClient (proxy)
    UI->>S: extract(input, signal, listener)
    S->>S: parseUserUrl, parseArchivedUrl
    S->>R: resolve(url)
    R-->>S: provider
    S->>P: extract(url, context)
    P->>H: page or API
    P-->>S: onPartialResult (images of the game)
    S-->>UI: partial ExtractionResult
    P->>H: add-on pages, other sources
    P-->>S: onRelatedProgress
    P-->>S: complete ProviderResult
    S->>S: merge by id, sort, name files
    S-->>UI: complete ExtractionResult
```

1. `parseUserUrl` accepts an address without protocol, changes `http:` to `https:` and rejects
   anything that is not a public web address.
2. `parseArchivedUrl` unwraps a Wayback Machine link
   (`web.archive.org/web/<timestamp>/<url>`). The provider of the original page then reads it
   through `ArchivedHttpClient`, which asks the archive for the raw page (`id_`) at that time.
3. `ProviderRegistry.resolve` asks each provider `canHandle(url)`, in priority order. When none
   accepts the link but one lists its host, the error is `unsupportedPage`; else `unsupportedSite`.
4. The provider gives the images of the game first (`onPartialResult`): the gallery shows them
   at once, while the add-ons are read. The user can stop that part and keep what was found.
5. `ImageExtractionService` merges entries with the same `id` (`uniqueById`), sorts them
   (`sortImagesByGroup`) and names them (`FileNamingStrategy.assignStems`). A result without
   images is the error `noImages`.
6. When the provider has no older-art search of its own (all but Steam), the service attaches a
   `StoreArchivesOlderArtSearch`, keyed by the first page that the provider downloaded
   (`FirstPageRecorder`). See [Older art](providers.md#6-older-art).

`useImageSearch` writes the searched link into the address bar (`?url=`, with
`history.replaceState`), so a reload or a shared address repeats the search.

### 6.2 Analysis

While the gallery is already usable, `useImageAnalysis` inspects every image once, in the
background, and hides the copies when the inspection of the list ends. See
[Image analysis and export](image-analysis.md).

### 6.3 Art in other languages and older art

`ImageExtractionService.searchOtherLanguages` and `searchOlderArt` call the search that the
result carries and merge the new images into the result: an image already present is not added
again (its `locales` grow), new images get file names that say where they come from
(`cover-square-ja-jp-01`, `logo-archived-2021-01`), and the names of the images already shown do
not change. Older art is given as it is found (`onPartialResult`), because the search can take
minutes.

Only one of these searches runs at a time, and only on a complete result.

### 6.4 Export

`ZipExportService` downloads the selection, 4 files at a time, and writes each file into the
archive in display order. `SingleImageDownloadService` downloads one file. See
[File names and the ZIP file](image-analysis.md#4-file-names-and-the-zip-file).

## 7. Cancellation

Every long operation takes an `AbortSignal`: the searches, the inspections, the export. The
signal reaches each request, and the proxy stops its upstream request when the browser closes
the connection.

The searches that can run for long also take a `stopSignal`: **Stop and keep what was found**
ends them early and keeps the images found until then, while the `signal` (a new search, or
leaving the result) discards them. A new search cancels the previous one; only the most recent
operation can change the state of the interface.

## 8. Data kept in the browser

| Where          | Key                                       | Content                                                |
|----------------|-------------------------------------------|--------------------------------------------------------|
| `localStorage` | `game-art-downloader.preferences`         | Preferences, with a format version. Removed when the user turns off "Remember my preferences". |
| `localStorage` | `game-art-downloader.theme`               | `light` or `dark`; absent to follow the system.        |
| `localStorage` | `game-art-downloader.locale`              | Interface language chosen by the user.                 |
| IndexedDB      | database `game-art-downloader`, store `inspections` | Inspections of images, so a picture is not downloaded again. Entries older than 30 days are ignored. |
| Address bar    | `?url=`, `?lang=`                         | The searched page and the interface language.          |

The application sends data requests only to the proxy, and the proxy sends no cookies upstream.
Preview images load from the image servers of the stores, without a referrer.

## 9. Design patterns

| Pattern                    | Where                                                   | Why                                                       |
|----------------------------|---------------------------------------------------------|-----------------------------------------------------------|
| Ports and adapters         | `src/core/ports` and their implementations              | The domain is tested without a network or a browser.      |
| Composition root           | `createAppServices`                                     | One place chooses the implementations.                   |
| Strategy                   | `ImageProvider`, `FileNamingStrategy`                   | One implementation per site or naming rule.              |
| Registry, chain of responsibility | `ProviderRegistry`                               | The first provider that accepts a link reads it.          |
| Template method            | `HtmlPageProvider`                                      | The base class downloads the page; subclasses parse it with pure functions. |
| Decorator                  | `ArchivedHttpClient`, `CachingImageInspector`, `createHostThrottledFetch`, `FirstPageRecorder` | Archive access, caching, pacing and recording without changing the wrapped code. |
| Adapter                    | `FetchHttpClient`, `FflateArchiveWriter`, `proxy/adapters` | Libraries and runtimes behind the ports.               |
| State machine (reducer)    | `searchReducer`, `selectionReducer`                     | Every transition in one pure, tested function.            |
| Discriminated unions       | `SearchState`, `ProviderResolution`, `ImageGroupLabel`  | The compiler checks that every case is handled.          |
| Collector                  | `ImageCollection`                                       | A picture found twice is kept once, with the richer entry. |

Two rules hold across the code:

- **Parsing is pure.** Functions such as `parseAmericasStorePage`, `storeMediaToImages` or
  `parseStoreItems` take text and return data. Requests happen in the provider classes, so the
  parsers are tested with fixtures of real pages.
- **Errors are codes.** No layer below the interface writes text for the user.
