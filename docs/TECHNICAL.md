# Game Art Downloader: technical documentation

This document is for developers who maintain or extend the application. It first explains how
the system works as a whole, then each part in detail. It assumes knowledge of TypeScript,
React and the Fetch API.

The current problems of each site, with examples, are in [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Contents

1. [How it works](#1-how-it-works)
2. [Requirements and setup](#2-requirements-and-setup)
3. [Code organization](#3-code-organization)
4. [Design patterns](#4-design-patterns)
5. [Main flows](#5-main-flows)
6. [Domain model](#6-domain-model)
7. [Providers](#7-providers)
8. [Duplicate detection](#8-duplicate-detection)
9. [File names and the ZIP file](#9-file-names-and-the-zip-file)
10. [CORS proxy](#10-cors-proxy)
11. [User interface](#11-user-interface)
12. [Languages](#12-languages)
13. [Tests](#13-tests)
14. [Procedures](#14-procedures)
15. [Troubleshooting](#15-troubleshooting)
16. [Limits](#16-limits)

---

## 1. How it works

Game Art Downloader is a single-page application. The user pastes the link of a game page, and
the application finds every image that the page publishes, gets the original file of each one,
hides the copies and exports the selection as a ZIP file.

The system has two parts:

- **The web application** (React and Vite). It runs entirely in the browser: it reads the pages,
  analyses the images and builds the ZIP file. The proxy only relays requests: it never sees
  the ZIP file.
- **A CORS proxy.** The store servers do not send CORS headers, so the browser cannot read their
  pages or the pixels of their images. Every request goes through the proxy, which only accepts
  the hosts of the supported sites.

```mermaid
flowchart LR
    User([User]) --> UI[Web application<br/>React, in the browser]
    UI -- "GET /api/proxy?url=…" --> Proxy[CORS proxy<br/>Vite plugin or Cloudflare Worker]
    Proxy -- HTTPS --> PS[PlayStation<br/>store.playstation.com, www.playstation.com]
    Proxy -- HTTPS --> NIN[Nintendo<br/>www.nintendo.com, store.nintendo.com,<br/>store-jp.nintendo.com, ec.nintendo.com]
    Proxy -- HTTPS --> CDN[Image CDNs<br/>image.api.playstation.com, gmedia.playstation.com,<br/>img-eshop.cdn.nintendo.net, assets.nintendo.com…]
    Proxy -- HTTPS --> ST[Steam API<br/>api.steampowered.com, store.steampowered.com/api]
    Proxy -- HTTPS --> WB[web.archive.org]
```

A search goes through these stages:

1. **Resolve.** `ProviderRegistry` picks the provider (the integration with one site) that can
   read the URL.
2. **Extract.** The provider downloads the page, reads the images from its embedded data and
   classifies each one (cover, screenshot, artwork, logo). It sends the images of the game
   first, then the add-ons (DLC) when they are ready.
3. **Analyse.** In the background, the application reads the real resolution of each original
   file and a perceptual fingerprint of its preview, finds the copies and sorts the images (by
   shape, resolution, date or page order), optionally in groups inside each section.
4. **Export.** The user selects images and downloads them one by one or as a ZIP file with one
   folder for each category.

After a result, the user can also search the stores of other regions for art that the page
does not have (a translated logo, a localised cover), and the older versions of the art that the
Internet Archive kept, in every store shown ([7.8](#78-steam)).

### Supported sites

| Site                      | Pages                                                                                     |
|---------------------------|-------------------------------------------------------------------------------------------|
| PlayStation Store         | `store.playstation.com/<locale>/concept/<id>` and `…/product/<id>`                        |
| PlayStation.com           | Any page of `www.playstation.com`                                                         |
| Nintendo.com              | Store pages of the Americas and game pages of Europe                                      |
| My Nintendo Store         | `store.nintendo.com` (Europe) and `store-jp.nintendo.com` (Japan)                         |
| Nintendo eShop on the web | `ec.nintendo.com/<COUNTRY>/<language>/titles/<nsuid>`                                     |
| Steam                     | `store.steampowered.com/app/<appid>/…`, read through the Steam API                      |
| Wayback Machine           | A snapshot of any of the pages above except Steam: `web.archive.org/web/<timestamp>/<url>` |

### Run-time environments

| Environment        | Web application         | Proxy                                       |
|--------------------|-------------------------|---------------------------------------------|
| `npm run dev`      | Vite development server | Vite plugin at `/api/proxy`                 |
| `npm run preview`  | Vite preview server     | Vite plugin at `/api/proxy`                 |
| Static host        | Static files            | Cloudflare Worker, set by `VITE_PROXY_URL`  |

---

## 2. Requirements and setup

### Requirements

- Node.js 20.19 or later (`engines` in `package.json`). The GitHub Pages workflow uses Node.js 22.
- A current browser. The application uses `light-dark()`, `<dialog>`, `@starting-style`, the
  View Transitions API, IndexedDB and `OffscreenCanvas` or canvas. Missing animation features
  degrade to instant changes.
- For the README screenshots only: Chrome, or another browser of Playwright (`PW_CHANNEL`).

### Technologies

| Item           | Technology                      |
|----------------|---------------------------------|
| Language       | TypeScript 7                    |
| Interface      | React 19, CSS Modules           |
| Build          | Vite 8                          |
| Translations   | react-intl (ICU MessageFormat)  |
| ZIP files      | fflate                          |
| Tests          | Vitest, Playwright              |
| Linter         | oxlint                          |

### Commands

```bash
npm install
npm run dev        # http://localhost:5173, with the proxy
```

| Script                  | Function                                        |
|-------------------------|-------------------------------------------------|
| `npm run dev`           | Development server, with the proxy.             |
| `npm run build`         | Type check and production build in `dist/`.     |
| `npm run preview`       | Serves `dist/` at port 4173, with the proxy.    |
| `npm test`              | Unit tests, once.                               |
| `npm run test:watch`    | Unit tests in watch mode.                       |
| `npm run test:coverage` | Unit tests with a coverage report.              |
| `npm run test:e2e`      | End-to-end tests of the interface (Playwright). |
| `npm run test:e2e:ui`   | End-to-end tests in the Playwright window.      |
| `npm run lint`          | oxlint.                                         |
| `npm run typecheck`     | `tsc -b` only.                                  |

### Configuration

No variable is needed for local use. Copy `.env.example` to `.env.local` to change them.

| Variable          | Default      | Read by           | Function                                                         |
|-------------------|--------------|-------------------|------------------------------------------------------------------|
| `VITE_PROXY_URL`  | `/api/proxy` | Web application   | URL of the proxy. Set it on a static host.                       |
| `BASE_PATH`       | `/`          | Vite build        | Public base path. GitHub Pages uses `/<repository>/`.            |
| `ALLOWED_ORIGINS` | `*` if empty | Cloudflare Worker | Origins allowed to use the Worker, comma-separated. Set in `proxy/wrangler.toml`. |

Do not leave `ALLOWED_ORIGINS` as `*` on a public Worker: any site could then use it.

The address of the application accepts two parameters: `url` (starts a search of that page)
and `lang` (selects the interface language, for example `?lang=ja-JP`).

---

## 3. Code organization

The application follows a hexagonal architecture (ports and adapters). The domain does not
know React, the browser or any store.

| Folder               | Layer        | Contents                                                                 |
|----------------------|--------------|--------------------------------------------------------------------------|
| `src/core/domain`    | Domain       | `ImageAsset`, `ExtractionResult`, `ImageInspection`, `AppError`.         |
| `src/core/ports`     | Domain       | Interfaces that the domain needs (`HttpClient`, `ImageProvider`…).       |
| `src/core/services`  | Use cases    | Search, analysis, export, single download, provider selection.           |
| `src/core/naming`    | Use cases    | `CategoryFolderNamingStrategy`.                                          |
| `src/core/utils`     | Domain       | Pure algorithms: URLs, image headers, fingerprints, reframing, archive URLs, concurrency. |
| `src/providers`      | Adapters     | One folder per site family (`playstation`, `nintendo`, `steam`) plus `shared`. |
| `src/infrastructure` | Adapters     | Port implementations: fetch, fflate, canvas, IndexedDB, clipboard.       |
| `src/features`       | Presentation | React components and hooks, one folder per feature.                      |
| `src/shared/ui`      | Presentation | Generic components (`Button`, `Select`, `Collapsible`…) and the icons.   |
| `src/i18n`           | Presentation | Catalogues, locale resolution and the `I18nProvider`.                    |
| `src/styles`         | Presentation | Design tokens and global styles.                                         |
| `src/config`         | Composition  | Proxy URL and base path from the environment.                            |
| `src/app`            | Composition  | `compositionRoot.ts`, the services context and `App`.                    |
| `src/testing`        | Tests        | Fakes of the ports and synthetic images.                                 |
| `proxy`              | Server       | The proxy handler, its host policy and its adapters.                     |
| `scripts`            | Tooling      | `capture-readme-screenshots.mjs`.                                        |

### Dependency rule

Dependencies point inwards only:

- `src/core` imports nothing outside `src/core`.
- `src/providers` imports only from `src/core`. Providers must not use DOM APIs or
  `import.meta.env`, because `vite.config.ts` and the Cloudflare Worker also load
  `src/providers/index.ts` (to build the host list of the proxy) and have no DOM.
- `src/app/compositionRoot.ts` is the only place that chooses concrete implementations.
  `createAppServices` builds the services, and components get them with `useServices`.

oxlint rejects import cycles (`import/no-cycle`).

### Ports and adapters

| Port               | Adapter                        | Function                                                    |
|--------------------|--------------------------------|-------------------------------------------------------------|
| `HttpClient`       | `FetchHttpClient`              | Text, binary data and `exists` (`HEAD`) through the proxy.  |
| `ImageProvider`    | The six providers ([7](#7-providers)) | Reads the pages (or the API) of one site.           |
| `ImageInspector`   | `CanvasImageInspector`         | Resolution, file identity, fingerprint, detail thumbnail.   |
| `InspectionCache`  | `IndexedDbInspectionCache`     | Keeps inspections for 30 days.                              |
| `ArchiveWriter`    | `FflateArchiveWriter`          | Streams the ZIP file into blobs, one file at a time.        |
| `FileSaver`        | `AnchorFileSaver`              | Starts a browser download.                                  |
| `TextClipboard`    | `NavigatorClipboard`           | Copies links.                                               |
| `FileNamingStrategy` | `CategoryFolderNamingStrategy` | File and folder names.                                    |

### Services

| Service (`useServices`) | Class                        | Function                                         |
|-------------------------|------------------------------|--------------------------------------------------|
| `providers`             | descriptor list              | Supported sites, in priority order.              |
| `extraction`            | `ImageExtractionService`     | Search, add-ons and search in other regions.     |
| `analysis`              | `ImageAnalysisService`       | Inspection, copies and order.                    |
| `zipExport`             | `ZipExportService`           | ZIP export.                                      |
| `singleDownload`        | `SingleImageDownloadService` | Download of one image.                           |
| `clipboard`             | `NavigatorClipboard`         | Copy text.                                       |

---

## 4. Design patterns

| Pattern                 | Where                                                     | Why                                                          |
|-------------------------|-----------------------------------------------------------|--------------------------------------------------------------|
| Ports and adapters      | `src/core/ports` and their implementations                | The domain is testable without a network or a browser.       |
| Composition root        | `createAppServices`                                       | One place to wire implementations. Services get their dependencies in the constructor, so tests pass the fakes of `src/testing/fakes.ts`. |
| Strategy                | `ImageProvider`, `FileNamingStrategy`                     | One interchangeable implementation per site or naming rule.  |
| Registry and chain of responsibility | `ProviderRegistry`                           | The first provider that accepts the URL handles it.          |
| Template method         | `HtmlPageProvider`                                        | The base class downloads the page; subclasses only parse it. |
| Decorator               | `ArchivedHttpClient`, `CachingImageInspector`, `createHostThrottledFetch` | Wayback Machine access, caching and the pace of the requests to the archive ([7.8](#78-steam)) without touching the wrapped code. |
| Adapter                 | `proxy/adapters`                                          | One proxy handler, on the standard `Request` and `Response`, runs in Vite, on `node:https` and in a Cloudflare Worker ([10](#10-cors-proxy)). |
| Factory function        | `createProxyHandler`, `createProxyUrlResolver`, `createHostThrottledFetch`, `createArchive` of `ZipExportService` | Configured objects that the caller can replace. The export gets a new archive writer each time. |
| Collector               | `ImageCollection`                                         | An image found twice is kept once, with the richer entry ([6.1](#61-images)). |
| State machine (reducer) | `searchReducer`                                           | All search transitions in one pure function.                 |
| Discriminated unions    | `SearchState`, `ProviderResolution`                       | The compiler checks that every case is handled. Normal outcomes need no `null` and no exception. |
| Cooperative cancellation | `AbortSignal` through the ports, the services and the throttle | **Stop** ends the requests in flight and the requests that wait for their turn. |
| Context and hooks       | `useServices`, the preferences, notifications and language providers, `useImageSearch`, `useZipExport`, `useImageAnalysis`… | Components mostly render. The logic of each feature is in its hook ([11.1](#111-structure-and-state)). |

Two rules hold across the code:

- **Parsing is pure.** Functions such as `parse()`, `parseAmericasStorePage` or `scanEuropeMedia`
  take a string and return data. All input and output happens in the provider classes, so the
  parsers are tested with fixtures.
- **Errors are codes.** Every layer throws `AppError` with a code. Only the interface turns a
  code into text (`error.<code>`).

---

## 5. Main flows

### 5.1 Search

```mermaid
sequenceDiagram
    participant UI as useImageSearch
    participant S as ImageExtractionService
    participant R as ProviderRegistry
    participant P as ImageProvider
    participant H as HttpClient
    UI->>S: extract(input, signal, onPartialResult)
    S->>S: parseUserUrl(input)
    S->>R: resolve(url)
    R-->>S: provider
    S->>P: extract(url, context)
    P->>H: getText(pageUrl) via proxy
    P-->>S: partial result (game images)
    S-->>UI: onPartialResult
    P->>H: add-on pages, other sources
    P-->>S: complete result
    S->>S: deduplicate entries, sort, name files
    S-->>UI: ExtractionResult
```

1. `parseUserUrl` adds `https://` when the protocol is missing and changes `http:` to `https:`.
   A Wayback Machine URL is unwrapped by `parseArchivedUrl`.
2. The registry resolves the provider ([7.1](#71-selection-and-descriptor)).
3. The provider returns the game images first (`onPartialResult`), so the gallery shows them
   at once, and a stop button lets the user keep what was found.
4. `ImageExtractionService` merges entries with the same `id`, sorts them by category and gives
   the file names.

A new search aborts the previous one. Each operation (search, export, search in other regions)
has its own `AbortController`, and the proxy stops its upstream request when the browser closes
the connection.

### 5.2 Analysis

After each result, `ImageAnalysisService` inspects the images in the background, 6 at a time.
The gallery stays usable.

1. `CanvasImageInspector` reads the first bytes of the original file (`Range`, up to 128 KiB).
   `readImageDimensions` reads the size from the header (PNG, JPEG, GIF, WebP). `fileIdentity`
   is the file size (from `Content-Range`) plus a SHA-256 of the first 64 KiB.
2. It draws the preview, through the proxy, on a canvas twice: at 17 × 16 for a 256-bit
   difference hash (`differenceHash`), and at 128 × 128 for the detail thumbnail (16 grey
   levels, `encodeDetail`).
3. `deduplicate` finds the copies ([8](#8-duplicate-detection)).
4. `arrange` sorts each section in the order that the user chose and renames the files in that
   order.

**Images added later.** The add-ons, the art of other stores and older art arrive after the
first result. `useImageAnalysis` keeps one `InspectionQueue` (`ImageAnalysisService.createQueue`)
for the whole result: it inspects each image once, 6 at a time, so a list that grows only queues
its new images, and the inspections in flight go on. Copies are found once per list, when its
last image is inspected. Until then the gallery keeps the copies of the last analysis that ended,
and the images that it did not see (`held`) stay out of the gallery: they could be copies of
images already shown. They appear together, without their copies, so the grid moves once. The
images of the first result show at once.

`CachingImageInspector` answers from `IndexedDbInspectionCache` first. The key contains the
original URL, the preview URL and `INSPECTION_VERSION`. Change that constant whenever the
inspection changes, so old entries are not compared with new ones.

### 5.3 Export

1. `ZipExportService` downloads the selection, 4 at a time, and reports progress after each file.
2. `AssetDownloader` checks that each response is an image and chooses its extension
   ([9](#9-file-names-and-the-zip-file)).
3. Each file goes into the ZIP as soon as it has its turn in display order, one folder per
   category, without compression (images are already compressed). Files that arrive ahead of
   their turn wait as blobs, and `FflateArchiveWriter` turns each piece of output into a blob at
   once, so the export does not hold every image twice in memory, and the browser can keep
   large blobs on disk.
4. `sources.txt` is added last if the option is on. `AnchorFileSaver` starts the download.

A failed file does not stop the export: the notification gives the number of files left out.
If every file fails, the error is `exportFailed`. `SingleImageDownloadService` downloads one
image as `<title> - <file stem>.<extension>`.

---

## 6. Domain model

### 6.1 Images

A provider returns `DiscoveredImage` objects. The extraction service adds the file stem and
the result is an `ImageAsset`.

| Field             | Description                                                                 |
|-------------------|-----------------------------------------------------------------------------|
| `id`              | Unique key, usually the canonical CDN URL. Two sources of one file share it. |
| `category`        | `cover`, `screenshot`, `artwork`, `logo` or `other`.                        |
| `variant`         | Optional subtype (see below).                                               |
| `previewUrl`, `previewSrcSet` | Gallery image and its responsive candidates.                    |
| `largePreviewUrl` | Image of the preview dialog.                                                |
| `downloadUrl`     | The best file available. This is what is downloaded.                        |
| `sourceName`, `altText` | Name on the CDN and alternative text.                                 |
| `addOn`           | `AddOnReference` (group key, name, kind, page) for add-on images.           |
| `locales`         | Stores where the search in other regions found the image.                   |
| `version`         | `ArtVersion` of art that is not the usual, current art: `seasonal` (shown now instead of the usual art), `pastSeasonal` or `archived` (with the date of its first capture). Shown as a badge. |
| `fileStem`        | `ImageAsset` only, for example `cover-portrait-01`.                         |

| Category     | ZIP folder     | Variants                                                         |
|--------------|----------------|------------------------------------------------------------------|
| `cover`      | `covers/`      | `square`, `portrait`, `wide`, `fourByThree`, `edition`, `mobile` |
| `screenshot` | `screenshots/` | `mobile`                                                         |
| `artwork`    | `artwork/`     | `background`, `backgroundLayer`, `character`, `mobile`           |
| `logo`       | `logos/`       | none                                                             |
| `other`      | `other/`       | `mobile`                                                         |

Each variant needs a message `variant.<value>` and a file-name slug.

`ImageCollection` keeps one entry per `id`. When two entries collide it keeps the richer one:
a known category over `other`, a variant over none, alternative text over none.

### 6.2 Errors

| Code              | Cause                                                            |
|-------------------|------------------------------------------------------------------|
| `invalidUrl`      | The input is not a web address.                                  |
| `unsupportedSite` | No provider knows the host.                                      |
| `unsupportedPage` | A provider knows the host but not this kind of page.             |
| `network`         | No response (usually the proxy is not running).                  |
| `httpStatus`      | The site or the proxy answered with an error status.             |
| `invalidContent`  | The response is not an image.                                    |
| `noImages`        | The page has no images.                                          |
| `exportFailed`    | No selected image could be downloaded.                           |
| `aborted`         | Cancelled by the user. Never shown.                              |
| `unknown`         | Anything else (`AppError.from` wraps it).                        |

An `httpStatus` of 403 or 429 is a refusal of the site (`isBlockedError`). The interface shows
`error.blocked`, because only waiting helps.

---

## 7. Providers

### 7.1 Selection and descriptor

`imageProviders` in `src/providers/index.ts` lists the providers in priority order.
`ProviderRegistry.resolve(url)` asks each one `canHandle(url)` (synchronous and cheap). If none
accepts the URL but one lists its host in `pageHosts`, the result is `unsupportedPage`; else
`unsupportedSite`.

| Descriptor field | Function                                                            |
|------------------|---------------------------------------------------------------------|
| `id`             | Kebab-case identifier.                                              |
| `displayName`    | Brand name of the site (not translated).                            |
| `pageHosts`      | Hosts of the pages it reads.                                        |
| `assetHosts`     | Hosts of the images it returns.                                     |
| `exampleUrl()`   | Page of the "Try an example" link, in the interface language.       |

`collectProxyHosts` builds the proxy allow-list from `pageHosts` and `assetHosts`, so a new
provider is reachable through the proxy without other changes. Declare only the hosts you need.

`HtmlPageProvider` is the base for providers that read one HTML page: `extract()` downloads it
and calls the pure `parse()`. Providers that combine several sources (all the Nintendo ones)
implement `ImageProvider` directly. Shared helpers are in `src/providers/shared`: `json.ts`,
`jsonLd.ts`, `html.ts`, `titles.ts` and `nextJs.ts` (`findNextData` for `__NEXT_DATA__`,
`decodeFlightData` and `readJsonValueAfterKey` for React Server Components payloads).

### 7.2 PlayStation Store

`PlayStationStoreProvider` (`playstation-store`). Images come from `image.api.playstation.com`.

The page embeds JSON documents. Every object of the form `{ role, type, url }` with type `IMAGE`
is an image, wherever it is in the JSON. Age-rating badges (`/grc/`) are ignored. The role gives
the category:

| Role                                         | Category / variant            |
|----------------------------------------------|-------------------------------|
| `MASTER`                                     | `cover` / `square`            |
| `PORTRAIT_BANNER`                            | `cover` / `portrait`          |
| `GAMEHUB_COVER_ART`, `SIXTEEN_BY_NINE_BANNER`| `cover` / `wide`              |
| `FOUR_BY_THREE_BANNER`                       | `cover` / `fourByThree`       |
| `EDITION_KEY_ART`                            | `cover` / `edition`           |
| `SCREENSHOT`                                 | `screenshot`                  |
| `BACKGROUND`                                 | `artwork` / `background`      |
| `BACKGROUND_LAYER_ART`                       | `artwork` / `backgroundLayer` |
| `HERO_CHARACTER`                             | `artwork` / `character`       |
| `LOGO`                                       | `logo`                        |
| Others                                       | `other`                       |

Without structured media, every `image.api.playstation.com` URL of the HTML becomes `other`.
The title comes from JSON-LD, else from `<title>`.

On this CDN, the URL without a query string is the original file. `?w=440|880|1920&thumb=false`
gives the gallery and preview sizes.

### 7.3 PlayStation.com

`PlayStationWebsiteProvider` (`playstation-website`). It combines the Store media of the page
JSON, every Scene7 URL of `gmedia.playstation.com` in the HTML, and the `og:image` when it is on
`image.api.playstation.com`. Scene7 has no roles, so the category comes from words in the file
name (`screenshot`, `logo`, `packshot`, `key-art`…). Site chrome (icons, favicons, the
PlayStation logo) is ignored.

The download URL is `…?$native$&bfc=off`: `$native$` gives the original resolution and
`bfc=off` stops the WebP conversion. Transparent images use `$native--t$` to keep the alpha.

### 7.4 PlayStation add-ons, console art and request pacing

**Add-ons.** `collectAddOnImages` (`addOnImages.ts`) reads the add-on list from the root query
`addOnProductsByProductIdRetrieve(…)` (up to 48 add-ons). A concept page has no list, so it
follows `Concept.defaultProduct` (a `__ref` pointer, read by `findDefaultProductId`) to the
product page first. Then it reads each add-on page and keeps only the media of
`Product:<add-on id>`, because these pages also contain the game art. If an add-on page fails,
its square cover from the list is used.

Each add-on image carries an `AddOnReference`. Its group key is the last part of the product id
(`dlc:ADDCONTENT100012` for `JP0005-PPSA07651_00-ADDCONTENT100012`, `addOnGroupKey`), which is
the same in every region, so the same add-on from several stores goes into one section.

The Store sometimes attaches the add-ons to another product of the game (Persona 5 Royal lists
them on the PS4 product only). The PlayStation.com page of the game then works better.

**Console art.** The PS5 shows background and character layers (`BACKGROUND_LAYER_ART`,
`HERO_CHARACTER`), but not every regional Store publishes them. When the page lacks one of the
layers, `collectConsoleArt` (`consoleArt.ts`) reads the concept page in the Stores of
`CONSOLE_ART_STORES` (`en-us`, `en-gb`, `ja-jp`, `en-sg`, `ko-kr`) and keeps only the missing
layers. Layers have no text, so they get no `locales`. A layer that none of these Stores has is
returned as `absent`, and the regional search does not expect it, so the missing-art notice does
not name it.

**Pacing.** The Store blocks an address for hours after too many requests (HTTP 403).
`mapStorePages` (`storeRequests.ts`) adapts to the batch size:

| Pages in the batch | Concurrent | Pause before each request |
|--------------------|------------|---------------------------|
| 1 to 12            | 6          | 0 ms                      |
| 13 to 40           | 3          | 100 ms                    |
| More than 40       | 2          | 250 ms                    |

`StoreBlockGuard` watches every request of one search. On the first 403 or 429 it cancels the
running requests, starts no new ones, and the result gets the notice `storeBlocked` with what
was found before.

### 7.5 Nintendo

Three providers live in `src/providers/nintendo/`:

| Class                     | `id`                | Pages                                                                    |
|---------------------------|---------------------|--------------------------------------------------------------------------|
| `NintendoWebsiteProvider` | `nintendo-website`  | `www.nintendo.com/<locale>/store/products/<slug>/` (Americas) and `www.nintendo.com/<locale>/<Games>/…/<Game>-<page id>.html` (Europe; the section is `Games`, `Juegos`, `Spiele`, `Jeux`, `Giochi` or `Jogos`) |
| `MyNintendoStoreProvider` | `my-nintendo-store` | `store.nintendo.com/<locale>/<slug>-<nsuid>` and `store-jp.nintendo.com/item/software/D<nsuid>` |
| `NintendoEshopProvider`   | `nintendo-eshop`    | `ec.nintendo.com/<COUNTRY>/<language>/titles/<nsuid>`                    |

**Identifiers.** The nsuid (`7001…` games, `7005…` add-ons, `7007…` bundles) is different in
each region and cannot be derived. The application id (for example `010074f013262000`) and the
product code (`HACPAZ3HA`) are the same everywhere. A Nintendo Switch 2 Edition can keep the
application id of the Switch game. eShop pictures are named after their SHA-256, and that name
is the same on every CDN, so it is a reliable key for the same file.

**CDNs** (`cdn.ts`):

| Host                                | Original file                                    | Notes                                         |
|-------------------------------------|--------------------------------------------------|-----------------------------------------------|
| `img-eshop.cdn.nintendo.net`        | `/i/<sha256>.jpg`, byte for byte                  | Previews only at `?w=640`, `1000`, `1920`. Some files come as `application/octet-stream`. |
| `atum-img-lp1.cdn.nintendo.net`     | `/i/c/<id>_1024`                                 | Console icon, `_128` to `_1024`.              |
| `assets.nintendo.com`               | `/image/upload/<public id>`, byte for byte        | Cloudinary of the Americas.                   |
| `assets.nintendo.eu`                | `/image/<type>/q_100/<public id>`                | Always re-encoded; `q_100` is the closest. Generated ids use type `private`, named ids `upload`. |
| `www.nintendo.com/eu/media/images/` | The name without the `_imageNNNw` suffix         | No resizing.                                  |

Images that keep an eShop SHA-256 name get the eShop CDN URL as `id` and `downloadUrl`, so one
picture from two sources is one image.

**Americas store pages.** `parseAmericasStorePage` (`americasStore.ts`) reads the Apollo cache
in `__NEXT_DATA__` (`initialApolloState`), at the `Product:{"sku":"…"}` entry of the page nsuid:
`productImage` (hero banner, `cover`/`wide`), `productImage({"shape":"square"})` (console icon,
`cover`/`square`), `productGallery` images (`screenshot`) and `downloadableContents` (one hero
banner per add-on). No other request is needed.

**European game pages.** `scanEuropeMedia` (`europeMedia.ts`) collects the media-library files
of the page, also from JSON and escaped URLs, and `classifyEuropeMedia` classifies them by folder
and name (`05_packshots`/`PS_` portrait, `11_square_images`/`1x1_`/`SQ_` square,
`10_share_images`/`2x1_`/`H2x1_`/`16x9_` wide, `06_screenshots` screenshots, `Logo`, `Char…`,
`BG`). Site elements, thumbnails, decoration and GIFs are skipped. Naming conventions changed
over the years, so names are read, never built. Then the provider:

1. reads the Solr search API of Nintendo of Europe
   (`searching.nintendo-europe.com/<language>/select?…&fq=fs_id:<page id>`) for the title, the
   nsuid, the application id and the main art;
2. reads the eShop art of that nsuid from the Australian web eShop, which sells Nintendo of
   Europe products with the same nsuid;
3. checks with `HEAD` (`HttpClient.exists`) whether the original of each media file exists, then
   the 1600, 1280 and 950 px copies (`resolveEuropeMediaDownloads`).

If the API or the eShop fails, the result has the page images only.

**My Nintendo Store, Europe.** A Next.js front end of Salesforce Commerce Cloud.
`parseEuropeStorePage` reads `c_productTileImage` (2000 × 2000 square tile) and `c_productImages`
(tile and screenshots) from `props.pageProps.product`, then the provider continues as for a
European game page. The store can answer with a Queue-it waiting room on
`queue-noe.nintendo.com`, which the proxy refuses; the provider then uses the nsuid of the URL
for the API and the eShop, without the store tile.

**My Nintendo Store, Japan.** `parseJapanStorePage` reads the hero banner and screenshots, which
keep their eShop SHA-256 names. The provider then searches the `og:title` in
`search.nintendo.jp/nintendo_soft/search.json` and takes the item with the page nsuid: `siurl`
(square icon with the Japanese logo, 1024 × 1024), `iurl` and `sslurl`. Spaces in the query must
be `%20`; the API does not accept `+`.

**Web eShop.** For most countries, `ec.nintendo.com/…/titles/<nsuid>` redirects to the regional
store, and `readAnyStorePage` (`storePages.ts`) parses whatever page arrives. For Australia, New
Zealand and Hong Kong it is a Next.js page: `parseEshopTitlePage` (`eshopTitle.ts`) reads the
`serverFragment` from the flight data (`heroBannerUrl`, `screenshotUrls`, add-on and upgrade
hero banners).

### 7.6 Archived pages

For a Wayback Machine URL, `parseArchivedUrl` (`src/core/utils/archive.ts`) extracts the
original URL and the timestamp, the registry picks the provider of the original, and
`ArchivedHttpClient` rewrites every page request to `web.archive.org/web/<timestamp>id_/<url>`
(original HTML, no toolbar). Images keep their CDN URLs, because the CDNs give each version of a
picture its own URL. The result carries a `snapshot` field, shown in the heading. Providers skip
extra sources for archived pages (`ExtractionContext.isArchive`), and neither the search in other
regions nor the search for older art is offered. Steam refuses snapshots ([7.8](#78-steam)).

### 7.7 Search in other regions

A provider that can find the same game in other stores adds a `LanguageSearch` to the result:

| Field                | Function                                                         |
|----------------------|------------------------------------------------------------------|
| `pageLocale`         | Store of the page. Its images are already in the result.         |
| `locales`            | Stores that can be searched, `pageLocale` included.              |
| `expectedImageTypes` | Kinds of art the stores usually publish (for the missing-art notice). |
| `search(request, context)` | Reads `request.locales`, with or without add-ons.          |
| `storePage(locale)`  | Optional. Page of the game in a store, whose archived copies hold its older art (see "Every store shown" in [7.8](#78-steam)). |

`ImageExtractionService.searchOtherLanguages` merges the new images: an image already present is
not added again, but its `locales` grows; new images get locale file names
(`cover-square-ja-jp-01`); `signal` cancels without changes and `stopSignal` keeps what was found.
The search is opt-in because each store adds requests.

**PlayStation** (`RegionalLanguageSearch`, `src/providers/playstation/regionalImages.ts`). The
concept id is the same in every Store. `findConceptId` takes it from the URL, the
`conceptRetrieve(…)` query, the product concept or the most mentioned concept. 23 Stores
(`REGIONAL_STORE_LOCALES` in `storeLocales.ts`), including four Chinese ones (`zh-hant-hk`, `zh-hant-tw`,
`zh-hans-hk`, `zh-hans-cn`). For each Store it reads the concept page, and with add-ons, the main
product page. A regional add-on page is read only if its square cover is new, which avoids
hundreds of identical pages. A refusal stops the search and sets `blocked`.

**Nintendo** (`NintendoRegionalSearch`, `src/providers/nintendo/regionalImages.ts`). It needs the
application id, from the page or from the European search API.

| Stores                                                         | Route                                                                     |
|----------------------------------------------------------------|---------------------------------------------------------------------------|
| `en-us`, `es-mx`, `pt-br`                                      | `ec.nintendo.com/apps/<application id>/<COUNTRY>` redirects to the Americas store page. |
| `ja-jp`                                                        | Same route, to the Japanese store.                                        |
| `en-au`, `zh-hant-hk`                                          | Same route, to the web eShop.                                             |
| `en-gb`, `es-es`, `fr-fr`, `de-de`, `it-it`, `nl-nl`, `pt-pt`  | European search API with `fq=application_id_s:<id>` in the store language, then the game page in that language. When several documents match, the one of the page platform (`HAC` or `BEE`) wins. |

Three stores are read at a time. A store whose page names another application id does not sell
the game and gives nothing. Korea, Taiwan and Singapore have no usable route.

**Steam**: see [7.8](#78-steam).

### 7.8 Steam

`SteamStoreProvider` (`steam-store`, `src/providers/steam/`) reads
`store.steampowered.com/app/<appid>/…` links (also behind `/agecheck/`) through public JSON APIs,
never the store page. None needs an API key.

| Request                                                     | Gives                                                                 |
|-------------------------------------------------------------|-----------------------------------------------------------------------|
| `api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=…` | For up to 50 apps at once, in one language: the name, `assets` (the art shown now), `assets_without_overrides` (the usual art, when seasonal art replaces it) and the screenshots, all-ages and mature. |
| `store.steampowered.com/api/appdetails?appids=<appid>&filters=basic` | The full list of DLC (`dlc`).                                     |
| `api.steampowered.com/IStoreBrowseService/GetDLCForAppsSolr/v1/` | The DLC list again, 20 at most: the fallback of `appdetails`.       |
| `HEAD …/steam/apps/<appid>/logo_2x.png`, then `logo.png` | The library logo, which `GetItems` does not describe.              |

The language is the `l` parameter of the link (`?l=japanese`), else `english`, whose art is the
base art of every game. `storeItemsUrl` sends `country_code: US` so regional restrictions do
not hide items; the art depends on the language only.

**Art.** `asset_url_format` (`steam/apps/<appid>/${FILENAME}?t=<last change>`) under
`https://shared.akamai.steamstatic.com/store_item_assets/` gives each file. Current files sit in a
folder named after their hash, so each version has its own URL; the `id` is the URL without
`?t=`. The `_2x` file (double size) is downloaded, the normal one is the preview.

| Key                   | Category / variant   | Notes                                                    |
|-----------------------|----------------------|----------------------------------------------------------|
| `header`, `main_capsule`, `small_capsule` | `cover` / `wide`   | 920 × 430, 1232 × 706, 462 × 174 at `_2x`.         |
| `hero_capsule`, `library_capsule` | `cover` / `portrait` | 748 × 896 and 600 × 900 at `_2x`.                  |
| `library_hero`        | `artwork` / `background` | 3840 × 1240 at `_2x`, without logo.                  |
| `raw_page_background` | `artwork` / `background` | `page_background` (built from it) only when it is missing. |
| `logo.png`            | `logo`               | Transparent; `logo_<language>.png` when localised.       |
| Screenshots           | `screenshot`         | `ss_<hash>.jpg` is the original (often 3840 × 2160); `.600x338.jpg` and `.1920x1080.jpg` are the previews. |

Seasonal art (a sale, an event) replaces some files with `…_alt_assets_<n>…` ones: those images get
`version: {kind: 'seasonal'}`, and the usual art of `assets_without_overrides` is added without
version (same URL, same image, when nothing is replaced). Older items name a library capsule
`portrait.png` that does not exist; it is skipped (`PLACEHOLDER_FILES`).

**DLC.** Up to 48 DLC (`MAX_STEAM_DLC`, as on PlayStation), read with `GetItems` in batches of
50 after the partial result. Each one is an add-on `dlc:<appid>` with its store page. If they
fail, the result keeps the game art.

**Other languages** (`SteamLanguageSearch`, `regionalImages.ts`). Art is localised per language,
not per country, so the 30 Steam languages are the "stores" (`languages.ts`), each with a store
locale that places it in a region (`schinese` → `zh-hans-cn`, `latam` → `es-419`). For each
language, one `GetItems` request (with the DLC ids when asked) and up to two `HEAD` requests for
`logo_<language>_2x.png` and `logo_<language>.png`; three languages at a time. Files that are the
same in every language have the same URL, so only the localised ones (`…_schinese_2x.jpg`) are
new. A 403 or 429 stops the search with `blocked`.

**Older art** (`SteamOlderArtSearch`, `olderArt.ts`). A result can carry an `OlderArtSearch`
(`ExtractionResult.olderArtSearch`, never for a snapshot); `ImageExtractionService.searchOlderArt`
merges what it finds like the search in other regions. It is opt-in: nothing is requested until
the user selects **Search older art**. The goal is every version that still exists, even if the
search takes many minutes, so images are given as soon as they are found (`onImages` →
`onPartialResult` → `olderPartial`). The images carry a `version`, and copies of the current art
are hidden by the duplicate detection ([8](#8-duplicate-detection)).

1. *Past seasonal art.* The unhashed `header_alt_assets_<n>.jpg` and
   `capsule_616x353_alt_assets_<n>.jpg` of past events often stay on the CDN. With seasonal art
   active (number `n` read from its file name), numbers 1 to `n − 1` are checked with `HEAD`;
   without, numbers from 1 until three missing in a row. Not every number exists (Cyberpunk 2077
   has 1, 2, 5 and 6 for the header), and recent events live only at hashed paths.
2. *Lists of captures.* One CDX query per former CDN (`STEAM_LEGACY_ASSET_FOLDERS`:
   `steamcdn-a.akamaihd.net`, `cdn.akamai.steamstatic.com`, `cdn.cloudflare.steamstatic.com`,
   `shared.akamai.steamstatic.com`) lists the captures of the art files of the app folder
   (`archiveQueryUrl`: `matchType=prefix`, a regular expression on `original`, `statuscode:200`,
   `collapse=digest`), with the digest of each one. A file replaced in place becomes one image per
   digest, dated by its first capture; the same content on several CDNs or under several `?t=`
   is kept once. This is the main source: 4 requests give every file the archive has, including
   the library art (cover, hero, logo) that store pages do not show.
3. *Archived store pages, only for the CDNs whose list did not answer.* The sparkline of the
   Wayback Machine (`web.archive.org/__wb/sparkline?url=store.steampowered.com/app/<appid>/`,
   `sparklineUrl`) gives the number of captures of the store page per month in about a second,
   also when the CDX server is down. The months are read from the one with the most captures down
   to the one with the fewest (`monthsByCaptures`): a launch, a season or a sale draws captures,
   and it is also when the art changes. For each month, the page captured nearest to the 15th
   (`web/<YYYYMM>15id_/…`) is read and the art files of the app that it names on those CDNs are
   kept (`findArtUrls`, `readArtFile`). The `?t=<time>` of a file is not its version: Steam
   gives every image of a game the same value and changes it whenever any of them changes (the 31
   captures of the header of NieR:Automata have 17 addresses and 2 contents). The versions of a
   file replaced in place are therefore told apart by their size (`HttpClient.probe`, the
   `Content-Length` of the `HEAD` request that checks the file).

Files kept: the named files of `NAMED_FILES` (`header`, `capsule_616x353`, `capsule_467x181`,
`hero_capsule`, `library_600x900`, `library_capsule`, `library_hero`, `logo`, `page_bg_*`), with
their seasonal, language (`_french`, which sets the locale of the image) and `_2x` suffixes;
screenshots (`ss_<hash>`); description images; files in hash folders. Small capsules, broadcast
panels, GIF animations and unknown suffixes (`library_hero_blur`) are left out.

**Where each file is downloaded from.** Files with a unique name (screenshots, description images,
files in hash folders) usually stay on the Steam CDN: a `HEAD` request checks it and the image
comes from `shared.akamai.steamstatic.com`. Files replaced in place only exist in the archive,
served raw (`web.archive.org/web/<timestamp>id_/<original>`); for a file named by a page, a `HEAD`
request first checks that the archive has it near that time, and gives its size. A version whose file is not found is
not marked as seen, so another page or a later search can still find it.

**A patient archive client** (`readArchiveText`, `src/core/services/archiveRequests.ts`). The
Wayback Machine is often overloaded: 503 "Temporarily Offline", 504 from the proxy after 60
seconds, or a cut body. Such answers (and 429, network errors, JSON that does not parse) are tried
again after 5, 15, 30, 60, 120 and 180 seconds, about 7 minutes in all; the panel says how long it
waits (`RelatedProgress.retryInSeconds`). A 404 means the archive has nothing there: the source
is read. The sources are read one at a time (`ArchiveSources`, `ArchiveSearchRun`).

**One pace for the whole application** (`createHostThrottledFetch`,
`src/infrastructure/http/hostThrottle.ts`). The archive stops accepting the connections of an
address that sends too many requests (the proxy then answers 502 `upstream_unreachable`), and the
search is not its only client: the existence checks and the analysis of the archived images go
there too. The composition root wraps the `fetch` shared by `FetchHttpClient` and
`CanvasImageInspector`, so every request to `web.archive.org` (direct, or the `url` parameter of a
proxy request) waits for its turn: 2 in flight at most and 3 s between two starts (20 a minute at
most; the archive publishes no figure, and clients report blocks from about 24 a minute). After a
429, or a 502 from the proxy (the archive closed the connection), no request starts for a minute:
an address that goes on after a 429 is blocked for about an hour. Other hosts are not paced. A
request whose signal is aborted while it waits is rejected at once.

The analysis downloads an image whose preview is the original itself (every archived file) only
once, for its size, its identity and its samples, instead of a `Range` request and a download.

**Sources left for later.** A source that still fails is not marked as read, and the outcome is
`incomplete`. The panel says so and offers **Search what is missing**, which reads only those
sources (`ArchiveSources` remembers what was read, and the search which versions it gave). A stop keeps
what was found, and the next search continues with the rest.

The progress counts 1 step for the seasonal art and 1 per CDX query, then, only when a list did
not answer, 1 for the sparkline and 1 per month. When the four lists answer, NieR:Automata takes
about 55 requests (the lists and the analysis of 51 images), about 3 minutes at the pace of the
archive; reading its 107 months of pages as well took about 280.

Archived store pages are refused with `unsupportedPage`: the API has no past, and the old
unhashed files were replaced in place, so the image URLs of an old page now give the current art.
The search for older art is the way to the past.

**Older art of the other stores** (`ArchivedPagesOlderArtSearch`,
`src/core/services/ArchivedPagesOlderArtSearch.ts`). PlayStation and Nintendo give each version of a
picture its own address (`image.api.playstation.com/vulcan/ap/rnd/<YYYYMM>/<DDhh>/<hash>…`), so an
old page names the old art, and the store usually still has it. There is no list of captures per
game (the addresses are not grouped by game), so the search reads the pages. A result whose
provider has no search of its own gets this one from `ImageExtractionService.extract` (not for a
snapshot); the archive keys the captures by the first page that the provider read
(`FirstPageRecorder`).

1. The sparkline of that page gives its captures per month.
2. The page of each month (`web/<YYYYMM>15id_/…`, the capture nearest to the 15th), the most
   recent month first (`monthsByRecency`), is read by the provider itself, as it reads a snapshot
   that the user gives (`ArchivedHttpClient`, `isArchive`), and without other pages
   (`ExtractionContext.pageOnly`: `HtmlPageProvider` then skips the add-ons). The Nintendo
   providers already read nothing else in archive mode. The art that the store replaced last is
   the one that the user misses first; ordered by number of captures, as Steam does, the only
   capture of the last month of HELLDIVERS 2 (the art before the current one) came 19th of 19.
3. Each image that the result does not have yet is checked on the store (`HEAD`, a request to
   the store CDN) and else taken raw from the archive at the time of the page. It is dated by the
   oldest page that shows it: the pages are read from the most recent, so when an older page
   shows an image already found, the image is given again with that date, and the merge
   (`uniqueById`) keeps the older date of two archived versions of one image.

**A range of days** (`OlderArtRequest.range`, offered when `OlderArtSearch.byDate`). One page per
month misses art that lasted less than a month between two of those pages. **Between two dates**
reads instead every day of a range that the archive has: one CDX query of the page
(`cdxQueryUrl` with `from`, `to`, `statuscode:200` and `collapse=timestamp:8`, the first capture
of each day; `parseCaptureTimes`) lists them, and each capture is read at its exact time, the most
recent first, and dates its images to the second. The months are not read. The list is a source
like the others: when the CDX server does not answer, it is left for later, and searching the same
range again reads only what is missing. A range is not all the older art of a store: it does not
count a store as read in full (`completeLocales`), does not mark the search done (`searched`), and
a store shown after a range alone is not searched without asking (`fullSearchStarted`). It costs 1
request for the list and 1 per day captured (HELLDIVERS 2 has 19 days in 2025), plus the checks of
the new images on the store.

**Every store shown** (`StoreArchivesOlderArtSearch`,
`src/core/services/StoreArchivesOlderArtSearch.ts`). Each store publishes art of its own (a
translated logo, a localised cover), and so did its older pages, so the older art is searched in
every store whose images the gallery shows: the store of the link and the stores of other
languages that were searched and are not hidden (`olderArtStores` in `searchReducer.ts`). The
result gets a `StoreArchivesOlderArtSearch` (`perStore`), which keeps one
`ArchivedPagesOlderArtSearch` per store and reads the stores one after the other, the store of the
link first; the older images of another store carry its locale (badge and file name, like the art
of the search in other languages). The page of a store comes from `LanguageSearch.storePage`, and
the registry finds the provider that reads it:

| Site        | Page of a store                                                                         |
|-------------|-----------------------------------------------------------------------------------------|
| PlayStation | The concept page of the store (`storeConceptUrl`), known before the store is searched.   |
| Nintendo    | The page that the search in other regions read: the game page of Europe, or the page that `ec.nintendo.com/apps/…` redirected to, rebuilt from the ids it gives (`storePageAddress`: store page of the Americas, Japanese store, web eShop). Known once the store was searched. |

`OlderArtOutcome.completeLocales` lists the stores read in full. A store shown later (a new search
in other languages, a store shown again) is searched with the next search; the searches of the
stores read in full ask nothing again. Once the user searched older art, a store shown later is
searched without asking, once (`storesToSearchAutomatically`): a store that the archive did not
finish waits for **Search what is missing**, so a busy archive is not asked again and again.
Steam needs none of this: its lists of captures hold the files of every language.

The retries, the pace, the sources left for later and the progress (1 step for the sparkline, 1
per month; or 1 for the list of a range, 1 per day) are those of the search of Steam. A page that the archive does not give is left for
later; a page that the provider cannot read (another layout) counts as read.

---

## 8. Duplicate detection

Stores publish the same picture several times: other URLs, formats, resolutions or regional
crops. `ImageAnalysisService.deduplicate(assets, inspections, { pageLocale })` groups copies,
keeps the image with the most pixels (the first in display order on a tie) and hides the rest.
Copies are hidden, never removed, and each gets a `DuplicateReason`: `identical`,
`lowerResolution` or `reframed`.

Two images are copies when one of these holds:

1. **Same file.** Equal `fileIdentity` (size and SHA-256 of the first 64 KiB). Nothing else is
   compared.
2. **Same picture.** All of:
   - fingerprints at most 12 bits apart out of 256 (copies measure 0 to 3; different art of the
     same series 25 or more);
   - aspect ratios within 2 % (a crop is not a copy);
   - no changed area in the detail thumbnails. `changedPixels` (`src/core/utils/detail.ts`)
     counts pixels whose level differs by at least 2 and by at least half the local contrast
     (the range of the 3 × 3 neighbourhood). Seven or more changed pixels in one 8 × 8 block
     (`DETAIL_MIN_CHANGED_PIXELS`) mean a different picture, typically a translated logo or
     subtitle, which the 16 × 16 fingerprint cannot see.
3. **Same cover, reframed** (`areReframedCopies`, `src/core/utils/reframing.ts`). Regional stores
   often zoom and shift the same key art for their layout, which moves the fingerprint by 50 bits
   or more. Conditions:
   - both are covers of the same variant and add-on (the search costs tens of milliseconds per
     pair, and covers are few);
   - their stores share a language (`en-us` and `en-gb`); page images take `pageLocale`. Across
     languages a small difference is usually a translated subtitle;
   - aspect ratios within 2 %;
   - `alignDetails` finds a scale (0.7 to 1.43) and offset, coarse to fine at 16, 32 and 128 px,
     with a grey-level correlation of at least 0.88, and the alignment is a real reframe (scale
     change above 2 % or offset of 2 px or more);
   - after alignment, with each 16 × 16 block free to move up to 6 px more and a 3 × 3 tolerance,
     no 8 × 8 block has more than 21 changed pixels (`REFRAMING_MAX_CHANGED_PIXELS`), measured in
     both directions.

The thresholds come from real store art: copies saved as different files give 0 to 7 changed
pixels and translated subtitles 7 to more than 30; reframes of one key art give 7 to 19, a small
added subtitle 23. When in doubt, the rules keep the images apart, so a regional version is
never hidden by mistake.

Images of stores that the user hid are removed before this step, so a hidden image never hides
its copies from other stores.

---

## 9. File names and the ZIP file

`CategoryFolderNamingStrategy` gives the names. Numbers start at 01 per category and variant,
and per add-on. They are assigned on the whole result, so a name does not change with the
selection.

| Item                   | Format                                      | Example                               |
|------------------------|---------------------------------------------|---------------------------------------|
| File stem              | `<category>[-<variant>]-<number>`           | `cover-portrait-01`                   |
| From another store     | `<category>[-<variant>]-<locale>-<number>`  | `cover-square-ja-jp-01`               |
| Seasonal or older art  | `<category>[-<variant>]-<version>-<number>` (`seasonal`, `seasonal-past`, `archived-<year>`) | `cover-wide-archived-2021-01` |
| Path in the ZIP        | `<folder>/<stem>.<ext>`                     | `screenshots/screenshot-03.jpg`       |
| Add-on in the ZIP      | `dlc/<add-on name>/<stem>.<ext>`            | `dlc/Episode Aigis/cover-wide-01.png` |
| Single image           | `<title or add-on> - <stem>.<ext>`          | `God of War - logo-01.png`            |
| ZIP file               | `<title>.zip`, or `game-images.zip`         | `God of War Ragnarök.zip`             |

`sanitizeFileName` removes characters that Windows, macOS or Linux reject, keeps Unicode
letters, renames reserved Windows names (`CON`, `NUL`…) and limits the length (80 characters for
a single-image title, 100 for the ZIP).

The extension comes from the `Content-Type`; else from the URL; else `jpg`. For
`application/octet-stream`, `extensionFromSignature` reads the first bytes, and a non-image
signature fails with `invalidContent`.

`sources.txt` (on by default) lists each path and its source URL, separated by a tab, after a
header with the title, the page URL and the date.

---

## 10. CORS proxy

The proxy fetches one page or image from an allowed host and returns it to the browser:

```text
GET|HEAD|OPTIONS <proxy path>?url=<encoded target URL>
```

`proxy/core/createProxyHandler.ts` works on standard `Request` and `Response` objects, so the same
handler runs in Node.js and in Cloudflare Workers.

| Adapter                              | Use                                                         |
|--------------------------------------|-------------------------------------------------------------|
| `proxy/adapters/vitePlugin.ts`       | Development and preview servers.                            |
| `proxy/adapters/nodeFetch.ts`        | Upstream client of the Vite plugin, on `node:https`.        |
| `proxy/adapters/cloudflareWorker.ts` | Static hosting.                                             |

`nodeFetch.ts` exists because the global `fetch` of Node.js (undici) negotiates HTTP/2 with the
PlayStation servers, and a server closing a connection with a cancelled stream (after a `Range`
request) raises an unhandled `UND_ERR_SOCKET` that kills the development server. The HTTP/1.1
client routes every failure to its own request, follows no redirects and asks for
`accept-encoding: identity`. The Wayback Machine ignores that for its raw captures (`id_`) and
sends them gzipped, as it recorded them; the client then decodes the body (gzip, deflate, Brotli)
and drops the encoding and the length, which the proxy does not relay. Left encoded, every
archived page read through the development server reached the browser as unreadable bytes, so
the search for older art of PlayStation and Nintendo found nothing there.

**Security rules.** They exist so that the proxy cannot be used to reach arbitrary hosts or to
run another site's content on the application origin.

- `HostPolicy` accepts only `https:`, no credentials in the URL, port 443 or none, and an exact
  host of the allow-list. Wayback Machine URLs are accepted only when the archived URL is on an
  allowed host, and CDX queries (`web.archive.org/cdx/search/cdx?url=…`) and sparklines
  (`web.archive.org/__wb/sparkline?url=…`) only for one path of an
  allowed host (no wildcard, no `matchType=domain` or `host`; `archiveQueriedHost` in
  `src/core/utils/archive.ts`).
- Redirects are followed manually, at most 5, each one checked against the same policy.
- Only `user-agent` (a fixed browser identity), `accept`, `accept-language` and a single
  `range` go upstream. No cookies or authorization.
- Raster images and `application/octet-stream` keep their type. Everything else (HTML, JSON,
  SVG) is returned as `text/plain; charset=utf-8`, with `X-Content-Type-Options: nosniff` and
  `Content-Security-Policy: default-src 'none'; sandbox`. Do not relax this rule: returning HTML
  with its real type would let another site run scripts on the proxy origin.
- Cache and range headers are relayed. Cross-origin callers get CORS headers only if their
  origin is in `allowedOrigins`.
- The Cloudflare Worker also sets `rejectOtherOrigins`: a request whose `Origin` is missing or
  not in `ALLOWED_ORIGINS` gets `403 origin_not_allowed`, so other sites cannot use it. Without
  `ALLOWED_ORIGINS`, it refuses everything; `*` opens it to any site. The local proxy does not
  use this rule, because same-origin requests carry no `Origin`.
- Requests time out after 60 seconds, body included, and stop when the browser disconnects.

| Status | Error                  | Cause                                     |
|--------|------------------------|-------------------------------------------|
| 400    | `missing_url`          | No `url` parameter.                       |
| 403    | `host_not_allowed`     | The target fails the host policy.         |
| 403    | `redirect_not_allowed` | A redirect leads to a host not allowed.   |
| 403    | `origin_not_allowed`   | Worker only: the calling site is not in `ALLOWED_ORIGINS`. |
| 405    | `method_not_allowed`   | Not `GET`, `HEAD` or `OPTIONS`.           |
| 502    | `upstream_unreachable` | No connection to the site.                |
| 504    | `upstream_timeout`     | No answer within 60 seconds.              |
| 508    | `too_many_redirects`   | More than 5 redirects.                    |

**Edge cache of the Worker.** `proxy/wrangler.toml` turns on Workers Caching, and the Worker sets
`Cloudflare-CDN-Cache-Control` on each answer (`edgeCacheControl`): successful pages and JSON for
10 minutes, images for one day, and never errors, partial ranges or `HEAD` answers. A cached
answer is served without running the Worker or asking the site again, which also lowers the
risk of a store block ([KI-5](KNOWN_ISSUES.md#ki-5-the-store-blocks-an-address-that-sends-too-many-requests)).
The browser still gets the `Cache-Control` of the site. Answers vary on `Origin`, and pages also on
`Accept-Language`.

---

## 11. User interface

### 11.1 Structure and state

`App` renders `AppHeader` (name, theme toggle, language, preferences), `SearchPanel`, an `Alert`
for errors, then `ResultsView` or `EmptyState`, `AppFooter` and the `Toaster`.

`searchReducer` (used by `useImageSearch`) is the search state machine:

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> loading: started
    loading --> success: partial / succeeded
    success --> success: progress, succeeded
    loading --> error: failed
    loading --> idle: cancelled
    success --> loading: started
    error --> loading: started
```

In `success`, `languages` holds the state of the search in other regions: searched stores,
running stores, hidden stores, `blocked`, the number of images added and any error. Only one
regional search runs at a time, and only on a complete result.

During a search the page URL is written to the address (`history.replaceState`, parameter
`url`), so a reload or a shared link repeats it. `lang` is kept.

### 11.2 Gallery

- One section per category, then one per add-on. Each section folds, shows `selected/total`,
  and has a select-all checkbox (`SelectAllCheckbox`, with a mixed state).
- Images keep their aspect ratio: `--ratio` sets the width so a row has one height, and the
  last row grows up to 1.8 times its natural size.
- After the analysis, sections are sorted by the chosen order: `aspectRatio` (widest first,
  ratios compared to two decimals, default), `resolution`, `date` or `page`. `date` goes from
  the newest version to the oldest (`artTimeOf`): the art that the store shows now (usual or
  seasonal), then the art of past events, then the archived versions by the date of their
  capture, the undated ones last; images of the same date sit by shape. File names follow.
- Each section can split its images into groups, under a small heading with a count and a
  select-all checkbox (`grouping.ts`): `resolution` (exact size, largest first), `aspectRatio`
  (`16:9`, `2:3`… within 1.5 %, else the ratio to two decimals; widest first), `date` (current
  art, past events, then one group per year) or `language` (the store of the link first, then
  the other stores in alphabetical order; an image of several stores goes with the first). Images
  of unknown size or date go last. `createImageGrouper` gives `arrange` the group of each image,
  so the images are sorted by group and then by the chosen order, and file names and the preview
  follow the order on screen. `splitIntoGroups` splits each section for display.
- Default selection: everything except `other`, `mobile` variants and add-ons (a game can have
  48 add-ons; the preference "Select the DLC images" changes this).
- Shift + click applies the clicked state to the range since the last click, skipping folded
  sections.
- Copies show, on request, with a "Duplicate" badge and their reason. A section button shows or
  hides its copies, and the line below the title does it for all of them. The preview dialog of
  a copy can compare it side by side with the kept image.
- `SectionIndex` appears with 6 sections or more: a column on wide screens (64 rem or more), a
  floating panel on narrow ones.
- The preview dialog (`<dialog>`) fits the image to the window and `ZoomableImage` zooms from
  100 % to 800 % (buttons, click, Ctrl + wheel, pinch, `+`, `-`, `0`).
- `StableLabel` and `Fraction` reserve the width of their longest text, so controls never move
  when a label or count changes.

### 11.3 Panel of other regions

`LanguageSearchPanel` appears when the result has a `LanguageSearch`. It starts folded. Stores
are grouped by region (`groupStoresByRegion`) and named with `Intl.DisplayNames` plus their code.

Each checkbox means "show the art of this store":

- The store of the link is checked, marked with a link icon, and can be unchecked to hide the
  page images.
- A searched store can be unchecked to hide its images without downloading them again
  (`languagesVisibility`). An image found in several stores is hidden only when all of them are.
- Any other checked store is searched by the next "Search N stores".

Images from other stores carry a badge with the store code (`JA-JP`, `ZH-HANT-HK +1`; the script
is kept because Hong Kong has a Store per script). The badge unfolds on hover or focus to list
every store. When images of other stores are shown, page images get a badge too, with the link
icon (`pageStoreOf`, `badgeLocalesOf` in `localeLabels.ts`); it is display-only and does not
change their file names.

A notice above the panel names the kinds of art the result lacks (`missingImageTypes`, using
the provider `expectedImageTypes` or the default list in `imageTypes.ts`) and opens the panel.
It goes away once every store of the panel was searched (`hasStoresToSearch`).

`OlderArtPanel` appears under it when the result has an `OlderArtSearch`, with one button. Its
state is `older` in `searchReducer` (`olderStarted`, `olderSucceeded`, `olderFailed`); it runs
alone (never with a search in other regions). For a search by store the panel names the stores
searched, and `older` keeps the stores read in full (`searchedStores`) and the stores asked for
(`attemptedStores`). The button offers "Search older art in N stores", then "Search what is
missing" after an incomplete search, or "Search N new stores" when stores were shown since; it
goes away when every store shown was read in full. When the search reads archived pages
(`byDate`), **Between two dates** unfolds a form with two date inputs (the last three months by
default, up to today) whose button searches that range (`olderStarted` with `range`); it stays
available after the search of every month. `older.range` keeps the days of the running or last
search, which the status names.
Seasonal and older images carry a badge with the history icon (`Seasonal`, `Past event` or the
month of the capture, `versionLabels.ts`), and their full label names it.

The badges of an image (copy, version, stores) share one container along the bottom edge
(`.badges`, `flex-wrap: wrap-reverse`). They fill the bottom row and a badge that does not fit
goes on a row above: on a narrow tile the date keeps its whole text and the store badge moves
up, still on the right.

### 11.4 Preferences

Kept in `localStorage` (`game-art-downloader.preferences`) with a version
(`PREFERENCES_VERSION`). `parsePreferences` replaces any missing or invalid value with its
default. Turning off "Remember my preferences" deletes the stored value.

| Preference              | Default       |
|-------------------------|---------------|
| Order of the images     | `aspectRatio` |
| Groups of the images    | `none`        |
| Fold the DLC sections   | Off           |
| Select the DLC images   | Off           |
| Show duplicates         | Off           |
| Unfold the index        | On            |
| Add sources.txt         | On            |
| Remember my preferences | On            |

"Include DLC" of the regional panel is also kept (`languageAddOns`, on). The chosen stores are
not: each link starts with none.

### 11.5 Theme, icons and motion

**Theme.** Colour tokens in `src/styles/tokens.css` are written as `light-dark(<light>, <dark>)`.
With no choice the page follows the system (`color-scheme: light dark`). `ThemeToggle` switches
the theme; `useTheme` stores it in `localStorage` (`game-art-downloader.theme`) and `applyTheme`
sets `data-theme` on the root and the `color-scheme` meta tag. An inline script in `index.html`
applies the stored theme before the first paint to avoid a flash.

**Icons.** Every icon is an SVG file in `src/shared/ui/icons/`, on a 24 × 24 grid with 2 px
strokes in `currentColor`. `icons.tsx` imports each file with `?raw`, and `createSvgIcon`
(`svgAsset.tsx`) turns it into a component whose props override the file attributes. Icons are
inlined, not `<img>`, so `currentColor` and CSS variables apply. To add one, add the file and
export it from `icons.tsx`; `svgAsset.test.ts` checks every file of the folder.

**Motion.** Durations and easings are tokens (`--motion-fast` 140 ms, `--motion-base` 240 ms,
`--motion-slow` 360 ms, `--ease-out`, `--ease-in-out`, `--ease-in`). Animations change
`transform` and `opacity` where possible. `Collapsible` animates folds with the Web Animations
API, dialogs use `@starting-style`, and `withViewTransition` cross-fades re-orderings and
shown or hidden copies. With `prefers-reduced-motion: reduce`, everything changes instantly.

### 11.6 Notifications

Use cases notify through `NotificationsProvider`; `Toaster` shows them with a tone (`success`,
`warning`, `error`). The text is a `TranslatableText` (message id and values), translated when
displayed, so it follows language changes.

---

## 12. Languages

| Code    | Language                                                        |
|---------|-----------------------------------------------------------------|
| `en-GB` | English (UK), default and reference catalogue                   |
| `en-US` | English (US)                                                    |
| `es-ES` | Spanish                                                         |
| `de-DE` | German                                                          |
| `fr-FR` | French                                                          |
| `pt-BR` | Portuguese (Brazil)                                             |
| `ru-RU` | Russian                                                         |
| `ja-JP` | Japanese                                                        |
| `zh-CN` | Chinese (Simplified), also chosen for `zh-TW` and `zh-HK`       |

Catalogues are TypeScript files in `src/i18n/messages`, loaded on demand. The `Messages` type
comes from `en-GB.ts`, so a missing key is a compile error. Messages use ICU syntax; write
apostrophes as `’` so ICU does not read them as quotes.

The locale is chosen from the `lang` parameter, then the stored choice
(`game-art-downloader.locale`), then `navigator.languages`, then `en-GB`. `resolveLocale` tries an
exact match first, then the same language in another region (`es-MX` gives `es-ES`).

`src/i18n/messages.test.ts` checks that every message parses, uses the same parameters as
`en-GB`, and has the plural forms its language needs (Russian needs `one`, `few` and `many`).

---

## 13. Tests

`npm test` runs Vitest without network access. Tests sit next to the code they cover
(`*.test.ts`). `vitest.config.ts` makes each layer a Vitest project, so one layer can run on its
own: `npm test -- --project providers`.

| Project          | Files                                          |
|------------------|------------------------------------------------|
| `core`           | `src/core`                                     |
| `providers`      | `src/providers`                                |
| `infrastructure` | `src/infrastructure`                           |
| `ui`             | `src/features`, `src/shared`, `src/i18n`       |
| `proxy`          | `proxy`                                        |

Every test starts clean: Vitest restores the mocks and removes the stubbed globals and
environment variables after each one. `npm run test:coverage` writes a report to `coverage/`
(open `coverage/index.html`) and fails below 80 % of the statements and lines, or 75 % of the
branches and functions. It measures the TypeScript modules only: the end-to-end tests cover the
React components.

- **Providers** are tested with fixtures of real pages: `src/providers/playstation/__fixtures__`
  and `src/providers/nintendo/__fixtures__/pages.ts`.
- **Ports** have fakes in `src/testing/fakes.ts` (HTTP client, inspector, archive writer…).
- **Image algorithms** use synthetic pictures from `src/testing/framedArt.ts` (reframed covers,
  added text).
- **The proxy** is tested through its handler (`createProxyHandler.test.ts`) and its Node client
  (`nodeFetch.test.ts`).

### End-to-end tests

`npm run test:e2e` runs the Playwright tests of `e2e/` in Chromium. Install the browser once
with `npx playwright install chromium`, or set `PW_CHANNEL=chrome` to use the installed Chrome.
Playwright starts its own development server on port 5174, so it can run next to `npm run dev`.

The tests never reach a store. The application of the tests uses a proxy that does not exist
(`http://store-fake.invalid/proxy`, set with `VITE_PROXY_URL`), and the `store` fixture of
`e2e/support/fixtures.ts`, which every test gets, answers its requests:

- **Store data** comes from the fixtures of the unit tests (`e2e/support/steamStore.ts` reuses
  the Steam API answers of Cyberpunk 2077).
- **Pictures** are PNG files drawn on demand (`e2e/support/png.ts`), with the size that the file
  name implies. The sizes of the same art are the same picture, so the duplicate detection works
  as with the real store.
- **Unknown URLs** get 404 and are listed in `store.unknown`; any other request out of the
  application is aborted. `store.answer(url, …)` changes an answer, for example to test an error.

| File               | Covers                                                           |
|--------------------|------------------------------------------------------------------|
| `home.spec.ts`     | Empty state, example link, invalid and unsupported links.        |
| `search.spec.ts`   | Result sections, shared links, the address bar, store errors.    |
| `gallery.spec.ts`  | Selection, duplicates, sorting, index, sections and the preview. |
| `export.spec.ts`   | The ZIP file (opened and checked), `sources.txt`, single files.  |
| `settings.spec.ts` | Theme, interface language and preferences.                       |

Each search analyses 37 pictures, so the tests run on 4 workers. A failed test keeps its trace
in `test-results/`: open it with `npx playwright show-trace <file>`.

### Before a commit

Before a commit, `npm run typecheck`, `npm test` and `npm run lint` must pass, and
`npm run test:e2e` when the interface changes. The CI workflow
(`.github/workflows/ci.yml`) runs them, with the build, on every push to `main` and every pull
request; the GitHub Pages workflow runs them again before it publishes. Dependabot
(`.github/dependabot.yml`) proposes the updates of the npm packages and the actions every week.

---

## 14. Procedures

### 14.1 Add a provider

1. Create `src/providers/<site>/<Site>Provider.ts`. Extend `HtmlPageProvider` if one HTML page
   holds the data; otherwise implement `ImageProvider`.
2. Set `id`, `displayName`, `pageHosts` and `assetHosts` (only the hosts you need: each one is
   reachable through the proxy). Implement `exampleUrl()` and `canHandle()`.
3. Keep parsing in pure functions that return `DiscoveredImage` objects.
4. Add the instance to `imageProviders` in `src/providers/index.ts`, in the right priority.
5. Add a fixture of a real page and tests.
6. Run the checks of [13](#13-tests).

The interface lists the new site and the proxy accepts its hosts without other changes.

### 14.2 Add a language

1. Copy `src/i18n/messages/en-GB.ts` to `src/i18n/messages/<code>.ts` and type it as `Messages`.
2. Translate every message without renaming the `{parameters}`.
3. Add the code to `SUPPORTED_LOCALES` in `src/i18n/locales.ts`.
4. Run the checks.

### 14.3 Update the README screenshots

Start `npm run dev`, then run `node scripts/capture-readme-screenshots.mjs`. The script drives the
installed Chrome with Playwright and writes WebP images to `docs/images`: the layout of a
1440 × 900 window drawn at 1.25 × (1800 × 1125 pixels), in the dark theme and in American
English. Pass scene names (`home`, `results`, `preview`, `languages-picker`, `languages-results`,
`duplicates`, `older-art`) to take only some. Set `PW_CHANNEL` to use another browser
(`chromium` for the one of Playwright) and `APP_URL` when the app is not at
<http://localhost:5173/>. Unlike the end-to-end tests, the scenes read the real stores through
the proxy of `npm run dev`. The `older-art` scene searches the older art of the store of the link,
so it reads the Internet Archive at its slow pace ([7.8](#78-steam)) and can take several minutes.

### 14.4 Publish on GitHub Pages

GitHub Pages serves static files only, so the proxy runs as a Cloudflare Worker.

1. In `proxy/wrangler.toml`, set `ALLOWED_ORIGINS` to the origin of the site, for example
   `https://<user>.github.io`.
2. Deploy the Worker (Wrangler 4.69 or later, for Workers Caching) and note its URL:

   ```bash
   npx wrangler deploy --config proxy/wrangler.toml
   ```

3. In the repository, add the Actions variable `VITE_PROXY_URL` with that URL
   (*Settings → Secrets and variables → Actions → Variables*).
4. Set *Settings → Pages → Source* to *GitHub Actions*.
5. Run the workflow **Deploy to GitHub Pages** manually. It runs the checks, builds with
   `BASE_PATH` set to the repository name and publishes `dist/`.

To try a build against a remote proxy locally, set the variables in `.env.local`.

---

## 15. Troubleshooting

| Symptom                         | Likely cause                                         | Action                                                        |
|---------------------------------|------------------------------------------------------|---------------------------------------------------------------|
| `network`                       | The proxy is not running or `VITE_PROXY_URL` is wrong. | Start `npm run dev`, or check the Worker URL.               |
| `blocked` (403 or 429)          | The store limited the address after many requests.   | Wait some hours; search fewer stores at a time.               |
| `httpStatus` 403 from the proxy | Host or redirect not allowed.                        | Declare the host in `pageHosts` or `assetHosts`.              |
| `httpStatus` 504                | The site did not answer within 60 seconds.           | Retry later.                                                  |
| `invalidContent`                | The CDN answered with something that is not an image. | Check the `downloadUrl` that the provider builds.            |
| `noImages`                      | The site changed its page structure.                 | Inspect the page data, update the parser and its fixture.     |
| `exportFailed`                  | Every download failed.                               | Inspect the network requests in the browser tools.           |
| CORS error or `origin_not_allowed` on a static host | The site origin is not in `ALLOWED_ORIGINS`. | Add the exact origin, for example `https://<user>.github.io`. |

---

## 16. Limits

- **No official API.** Every provider except Steam reads public pages. A change on a site can
  reduce or break its results; the fixtures make this visible in the tests. Steam uses public
  but undocumented API methods (`IStoreBrowseService`), which can change too.
- **PlayStation rate limits.** The pacing makes blocks rare, but a search of many Stores with
  add-ons can still trigger one. The search then stops and keeps what it found.
- **Add-ons.** One page per add-on: a game with 48 add-ons takes about 15 seconds and gives
  hundreds of images.
- **Category guesses.** Scene7 (PlayStation.com) and the European media library have no roles,
  so categories come from file names and some images end up as `other`. An unsuffixed European
  original can be smaller than its copy.
- **Nintendo coverage.** The regional search needs the application id; Korea, Taiwan and
  Singapore are not covered; the same add-on has a different nsuid per region, so each region
  gets its own section. The Queue-it room of `store.nintendo.com` hides the store tile. European
  previews are full-size files, so the analysis downloads more.
- **Duplicates.** A change smaller than about 1 % of the width (one letter, a tiny mark) can
  still count as a copy, and some copies saved as different files stay visible. The user can
  always show the hidden copies.
- **Wayback Machine.** Slow, and not every page has a capture; add-on pages may come from
  another date.
- **Memory.** The ZIP is streamed into blobs, but the finished file is still one `Blob` before
  the download starts. Writing straight to a file chosen by the user (File System Access API,
  Chrome and Edge only) would avoid that, at the cost of a save dialog on every export.
- **fflate.** Version 0.8.3 has a known issue in `unzipSync`. The application only uses `Zip` and
  `ZipPassThrough`;
  `unzipSync` appears only in a test with its own data. Update when a fix is released.
