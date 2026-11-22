# Game Art Downloader — Technical Description

This document gives the technical data for Game Art Downloader. The text follows the rules of
ASD-STE100 Simplified Technical English as closely as possible. Code names, file names and
technical names stay in their original form.

## Contents

1. [Scope](#1-scope)
2. [System overview](#2-system-overview)
3. [Operation sequences](#3-operation-sequences)
4. [Architecture](#4-architecture)
5. [Domain model](#5-domain-model)
6. [Providers](#6-providers)
7. [File names](#7-file-names)
8. [CORS proxy](#8-cors-proxy)
9. [User interface](#9-user-interface)
10. [Languages](#10-languages)
11. [Configuration](#11-configuration)
12. [Procedures](#12-procedures)
13. [Fault isolation](#13-fault-isolation)
14. [Limits and known problems](#14-limits-and-known-problems)
15. [Glossary](#15-glossary)

---

## 1. Scope

### 1.1 Purpose

Game Art Downloader is a web application. It finds the official images of a video game on a
web page. Then it shows the images and lets the user download them.

The application can read pages from these two sites:

- PlayStation Store (`store.playstation.com`)
- PlayStation.com (`www.playstation.com`)

The application downloads each image at its original resolution. It can put many images into
one ZIP file.

### 1.2 Audience

This document is for developers who maintain or extend the application. You must know
TypeScript, React and the Fetch API.

### 1.3 Related documents

| Document              | Contents                                                  |
|-----------------------|-----------------------------------------------------------|
| `README.md`           | Short description, quick start and patterns (in Spanish). |
| `.env.example`        | The environment variables and their default values.       |
| `proxy/wrangler.toml` | The configuration of the Cloudflare Worker.               |

---

## 2. System overview

### 2.1 Components

The system has two parts:

- **The web application.** It runs in the browser. It is a single-page application that uses
  React 19 and Vite.
- **The CORS proxy.** It runs on a server. It gets pages and images from PlayStation for the
  browser.

The browser cannot read the PlayStation pages directly. The PlayStation servers do not send
CORS headers. Thus, the web application sends all its requests through the proxy.

```mermaid
flowchart LR
    User([User]) --> UI[Web application<br/>React, in the browser]
    UI -- "GET /api/proxy?url=…" --> Proxy[CORS proxy<br/>Vite plugin or Cloudflare Worker]
    Proxy -- HTTPS --> Store[store.playstation.com]
    Proxy -- HTTPS --> Site[www.playstation.com]
    Proxy -- HTTPS --> CDN1[image.api.playstation.com]
    Proxy -- HTTPS --> CDN2[gmedia.playstation.com]
```

### 2.2 Run-time environments

| Environment             | Web application         | Proxy                                |
|-------------------------|-------------------------|--------------------------------------|
| `npm run dev`           | Vite development server | Vite plugin, path `/api/proxy`       |
| `npm run preview`       | Vite preview server     | Vite plugin, path `/api/proxy`       |
| GitHub Pages (optional) | Static files            | Cloudflare Worker (`VITE_PROXY_URL`) |

### 2.3 Main technologies

| Item                    | Technology                      |
|-------------------------|---------------------------------|
| Language                | TypeScript 7                    |
| User interface          | React 19, CSS Modules           |
| Build tool              | Vite 8                          |
| Translations            | react-intl (ICU message format) |
| ZIP files               | fflate                          |
| Tests                   | Vitest                          |
| Linter                  | oxlint                          |
| Minimum Node.js version | 20.19                           |

---

## 3. Operation sequences

### 3.1 Search for images

When the user starts a search, this sequence occurs:

1. The user types or pastes a URL into the search box.
2. `parseUserUrl` makes the URL correct. It adds `https://` if there is no protocol. It
   changes `http:` to `https:`.
3. `ProviderRegistry` finds the provider that can read the page (see [6.1](#61-provider-selection)).
4. The provider downloads the HTML page through the proxy.
5. The provider reads the HTML and sends the images of the game at once. Then it finds the
   images of the add-ons of the game (see [6.7](#67-add-ons-dlc) and [9.11](#911-progressive-results)).
6. `ImageExtractionService` removes duplicate images. It sorts the images by category.
7. `CategoryFolderNamingStrategy` gives a file name to each image.
8. The user interface shows the images in groups: one group for each category of the game,
   then one group for each add-on (see [6.7](#67-add-ons-dlc)).

```mermaid
sequenceDiagram
    participant UI as SearchPanel / useImageSearch
    participant S as ImageExtractionService
    participant R as ProviderRegistry
    participant P as ImageProvider
    participant H as FetchHttpClient
    participant X as CORS proxy
    UI->>S: extract(input, signal)
    S->>S: parseUserUrl(input)
    S->>R: resolve(url)
    R-->>S: supported provider
    S->>P: extract(url, { http, signal })
    P->>H: getText(pageUrl)
    H->>X: GET /api/proxy?url=…
    X-->>H: HTML as text/plain
    H-->>P: HTML
    P-->>S: { title, images }
    S->>S: remove duplicates, sort, give names
    S-->>UI: ExtractionResult
```

A new search stops the previous search. Only the result of the last search can change the
screen. The application ignores the results of old searches.

### 3.2 Export images to a ZIP file

When the user exports the selected images, this sequence occurs:

1. `ZipExportService` downloads the images. It downloads a maximum of 4 images at the same time.
2. For each image, `AssetDownloader` makes sure that the response is an image. It finds the
   file extension from the `Content-Type` of the response.
3. The service sends progress data to the user interface after each image.
4. The service puts the images into the ZIP file in the display order. Each category has its
   own folder.
5. If the user selected the option, the service adds the file `sources.txt`. This file gives
   the original URL of each image.
6. `AnchorFileSaver` starts the browser download of the ZIP file.

If an image download fails, the export continues. The application shows the number of images
that it did not save. If all the downloads fail, the export stops with the error `exportFailed`.

The ZIP file does not compress the images again. The images are already compressed, so more
compression only uses time.

### 3.3 Download one image

The user can download one image without a ZIP file. `SingleImageDownloadService` downloads
the image and saves it with the name `<Game title> - <file stem>.<extension>`.

### 3.4 Cancel an operation

The user can cancel a search or an export. The application uses one `AbortController` for
each operation. The signal goes to all the downloads of that operation. The proxy also stops
its request to PlayStation when the browser closes the connection.

### 3.5 Analyse the images

After a search, the application analyses the images in the background. The gallery is
available during the analysis. This sequence occurs:

1. `ImageAnalysisService` sends each image to `CanvasImageInspector`. It inspects a maximum of
   6 images at the same time.
2. The inspector reads the first bytes of the original file (HTTP `Range` request, maximum
   128 KiB). `readImageDimensions` finds the width and the height in the file header (PNG,
   JPEG, GIF or WebP). Then the inspector cancels the download.
3. The inspector draws the preview image on a canvas at 17 × 16 pixels. `differenceHash`
   makes a 256-bit perceptual fingerprint (dHash) from these pixels.
4. The gallery shows the resolution of each image when it is available.
5. When all the images are inspected, `ImageAnalysisService.deduplicate` finds the copies of
   the same picture (see [9.3](#93-gallery)).
6. `ImageAnalysisService.arrange` sorts the images of each section in the order that the user
   selected and gives the file names again in the new order (see [9.6](#96-results-toolbar)).

**Cache:** `CachingImageInspector` (a decorator) answers from `IndexedDbInspectionCache` first.
The key is the URL of the original and the URL of the preview. The cache keeps complete
inspections only, for a maximum of 30 days. Thus, a second search of the same game, or of
the same art from another link, does not download the images again.

The preview image goes through the proxy. A canvas cannot read the pixels of an image from a
different origin.

---

## 4. Architecture

### 4.1 Layers

The application uses a hexagonal architecture (ports and adapters). The domain does not
depend on React, on the browser or on PlayStation.

| Folder               | Layer        | Contents                                                  |
|----------------------|--------------|-----------------------------------------------------------|
| `src/core/domain`    | Domain       | `ImageAsset`, `ExtractionResult`, `AppError`.             |
| `src/core/ports`     | Domain       | Interfaces that the domain needs.                         |
| `src/core/services`  | Use cases    | Search, export, download and provider selection.          |
| `src/core/naming`    | Use cases    | The file-name strategy.                                   |
| `src/providers`      | Adapters     | One folder for each supported site.                       |
| `src/infrastructure` | Adapters     | Implementations of the ports (fetch, fflate, DOM).        |
| `src/features`       | Presentation | React components and hooks, one folder for each function. |
| `src/shared/ui`      | Presentation | Basic components: `Button`, `Alert`, `ProgressBar`…       |
| `src/i18n`           | Presentation | Translations and language selection.                      |
| `src/app`            | Composition  | `compositionRoot.ts`, the services context and `App`.     |
| `proxy`              | Server       | The CORS proxy and its two adapters.                      |

### 4.2 Dependency rule

The dependencies go from the outer layers to the inner layers only:

- Code in `src/core` must not import from other folders.
- Code in `src/providers` can import from `src/core` only.
- `src/app/compositionRoot.ts` is the only file that selects the concrete implementations.

The linter makes sure that there are no import cycles (`import/no-cycle`).

### 4.3 Ports and adapters

| Port (`src/core/ports`) | Adapter                                                  | Function                                              |
|-------------------------|----------------------------------------------------------|-------------------------------------------------------|
| `HttpClient`            | `FetchHttpClient`                                        | Gets text and binary data through the proxy.          |
| `ImageProvider`         | `PlayStationStoreProvider`, `PlayStationWebsiteProvider` | Reads the pages of one site.                          |
| `ArchiveWriter`         | `FflateArchiveWriter`                                    | Makes the ZIP file in memory.                         |
| `FileSaver`             | `AnchorFileSaver`                                        | Starts a browser download.                            |
| `TextClipboard`         | `NavigatorClipboard`                                     | Copies the image URL to the clipboard.                |
| `ImageInspector`        | `CanvasImageInspector`                                   | Reads the resolution and the fingerprint of an image. |
| `InspectionCache`       | `IndexedDbInspectionCache`                               | Keeps inspections between searches and visits.        |
| `FileNamingStrategy`    | `CategoryFolderNamingStrategy`                           | Gives names to files and folders.                     |

To replace an implementation, change `createAppServices` in `src/app/compositionRoot.ts` only.

### 4.4 Services

`createAppServices` makes these services. The React components get them through
`ServicesContext` and the hook `useServices`.

| Service          | Class                        | Function                                |
|------------------|------------------------------|-----------------------------------------|
| `providers`      | (list of descriptors)        | Supported sites, in priority order.     |
| `extraction`     | `ImageExtractionService`     | Finds the images of a page.             |
| `analysis`       | `ImageAnalysisService`       | Reads resolutions and finds duplicates. |
| `zipExport`      | `ZipExportService`           | Exports images to a ZIP file.           |
| `singleDownload` | `SingleImageDownloadService` | Downloads one image.                    |
| `clipboard`      | `NavigatorClipboard`         | Copies text.                            |

---

## 5. Domain model

### 5.1 Images

A provider returns a `DiscoveredImage` for each image that it finds. After the search,
`ImageExtractionService` adds a file stem. The result is an `ImageAsset`.

| Field             | Description                                                                      |
|-------------------|----------------------------------------------------------------------------------|
| `id`              | Unique identifier. Usually it is the canonical URL on the CDN.                   |
| `category`        | One of the categories in [5.2](#52-categories-and-variants).                     |
| `variant`         | Optional. A more specific type in the category.                                  |
| `previewUrl`      | Small image for the gallery.                                                     |
| `previewSrcSet`   | Optional. Responsive candidates for the gallery (`srcset` syntax).               |
| `largePreviewUrl` | Larger image for the preview dialog.                                             |
| `downloadUrl`     | The best image that is available. The application downloads this file.           |
| `sourceName`      | Name of the image on the CDN.                                                    |
| `altText`         | Optional. Alternative text from the source site.                                 |
| `fileStem`        | `ImageAsset` only. File name without extension, for example `cover-portrait-01`. |

### 5.2 Categories and variants

The categories are in this order. The gallery and the ZIP file use the same order.

| Category     | ZIP folder     | Possible variants                                                |
|--------------|----------------|------------------------------------------------------------------|
| `cover`      | `covers/`      | `square`, `portrait`, `wide`, `fourByThree`, `edition`, `mobile` |
| `screenshot` | `screenshots/` | `mobile`                                                         |
| `artwork`    | `artwork/`     | `background`, `backgroundLayer`, `character`, `mobile`           |
| `logo`       | `logos/`       | —                                                                |
| `other`      | `other/`       | `mobile`                                                         |

Each variant must have a translation (`variant.<value>`) and a slug for the file name.

### 5.3 Errors

All the parts of the application use the class `AppError`. Each error has a code. The user
interface shows the translated message `error.<code>` for that code. The domain does not
contain text for the user.

| Code              | Cause                                                                     |
|-------------------|---------------------------------------------------------------------------|
| `invalidUrl`      | The input is not a correct web address.                                   |
| `unsupportedSite` | No provider knows the host.                                               |
| `unsupportedPage` | A provider knows the host, but it cannot read this page.                  |
| `network`         | The request did not get a response.                                       |
| `httpStatus`      | The server or the proxy sent an HTTP error status.                        |
| `invalidContent`  | The server did not send an image.                                         |
| `noImages`        | The page does not contain images.                                         |
| `exportFailed`    | The application could not download any of the selected images.            |
| `aborted`         | The user cancelled the operation. The interface does not show this error. |
| `unknown`         | An unexpected error occurred.                                             |

`AppError.from` changes any other error into an `AppError`.

---

## 6. Providers

A provider is the integration with one website. It uses the Strategy pattern.

### 6.1 Provider selection

`src/providers/index.ts` contains the list `imageProviders`. The order of this list is the
priority order.

`ProviderRegistry.resolve(url)` uses this procedure:

1. It asks each provider, in the list order, if it can read the URL (`canHandle`).
2. If a provider can read the URL, the result is `supported`.
3. If no provider can read the URL, it looks for a provider with the same host in
   `pageHosts`. If it finds one, the result is `unsupportedPage`.
4. If it finds no provider, the result is `unsupportedSite`.

`canHandle` must be synchronous and fast. The registry calls it for each provider on each search.

### 6.2 Provider data

Each provider has these properties (`ProviderDescriptor`):

| Property       | Description                                                        |
|----------------|--------------------------------------------------------------------|
| `id`           | Unique identifier in kebab-case.                                   |
| `displayName`  | Name of the site. It is a brand name, so it has no translation.    |
| `pageHosts`    | Hosts of the pages that the provider reads.                        |
| `assetHosts`   | Hosts of the images that the provider returns.                     |
| `exampleUrl()` | A page for the "Try an example" button, in the interface language. |

The proxy uses `pageHosts` and `assetHosts` to make its list of permitted hosts (`collectProxyHosts`). Thus, a new
provider automatically gets access through the proxy.

> **CAUTION:** Providers must not use DOM APIs or `import.meta.env`. `vite.config.ts` and the
> Cloudflare Worker also load `src/providers/index.ts`. These environments do not have a DOM.

### 6.3 HtmlPageProvider

`HtmlPageProvider` is the base class for providers that read one HTML page. It uses the
Template Method pattern:

1. `extract()` downloads the page.
2. `extract()` sends the HTML to `parse()`.
3. The subclass implements `parse()` as a pure function. It must not do input or output operations.

You can test `parse()` with HTML fixtures and without a network.

### 6.4 PlayStation Store provider

| Item       | Value                                                              |
|------------|--------------------------------------------------------------------|
| Class      | `PlayStationStoreProvider`                                         |
| `id`       | `playstation-store`                                                |
| Pages      | `store.playstation.com/<locale>/concept/<id>` and `…/product/<id>` |
| Image host | `image.api.playstation.com`                                        |

The Store puts its data in JSON scripts in the page. Each image has the form
`{ role, type, url }`. The provider finds these objects in all the JSON documents. The position
of the objects in the JSON is not important. The role gives the category:

| Store role               | Category / variant            |
|--------------------------|-------------------------------|
| `MASTER`                 | `cover` / `square`            |
| `PORTRAIT_BANNER`        | `cover` / `portrait`          |
| `GAMEHUB_COVER_ART`      | `cover` / `wide`              |
| `SIXTEEN_BY_NINE_BANNER` | `cover` / `wide`              |
| `FOUR_BY_THREE_BANNER`   | `cover` / `fourByThree`       |
| `EDITION_KEY_ART`        | `cover` / `edition`           |
| `SCREENSHOT`             | `screenshot`                  |
| `BACKGROUND`             | `artwork` / `background`      |
| `BACKGROUND_LAYER_ART`   | `artwork` / `backgroundLayer` |
| `HERO_CHARACTER`         | `artwork` / `character`       |
| `LOGO`                   | `logo`                        |
| Other roles              | `other`                       |

The provider keeps only entries of type `IMAGE`. It ignores the age-rating badges (path
`/grc/`).

If the page has no structured media, the provider finds all the image URLs of
`image.api.playstation.com` in the HTML. These images get the category `other`.

The title comes from the JSON-LD data. If there is no JSON-LD title, it comes from the
`<title>` element.

**Image sizes on `image.api.playstation.com`:**

| URL                      | Result                                  |
|--------------------------|-----------------------------------------|
| URL without query string | Original file (for example 3840×2160).  |
| `?w=440&thumb=false`     | Gallery image.                          |
| `?w=880&thumb=false`     | Gallery image for high-density screens. |
| `?w=1920&thumb=false`    | Preview dialog image.                   |

### 6.5 PlayStation.com provider

| Item        | Value                                                    |
|-------------|----------------------------------------------------------|
| Class       | `PlayStationWebsiteProvider`                             |
| `id`        | `playstation-website`                                    |
| Pages       | All pages on `www.playstation.com` and `playstation.com` |
| Image hosts | `gmedia.playstation.com`, `image.api.playstation.com`    |

PlayStation.com keeps its images on Adobe Scene7 (`gmedia.playstation.com`). The provider
combines three sources:

1. The Store media in the JSON of the page (as in [6.4](#64-playstation-store-provider)).
2. All the Scene7 URLs in the HTML, in attributes and in JSON.
3. The `og:image` sharing image, if it is on `image.api.playstation.com`.

Scene7 does not give a role for each image. The provider finds the category from the words in
the image name, for example `screenshot`, `logo`, `packshot` or `key-art`. The provider
ignores the elements of the site design, for example icons, favicons and the PlayStation logo.

**Scene7 presets:**

| Preset or parameter              | Result                                                                       |
|----------------------------------|------------------------------------------------------------------------------|
| No preset                        | 400 px wide only.                                                            |
| `$400px$`, `$800px$`, `$1600px$` | Image at that width.                                                         |
| `$native$`                       | Original resolution.                                                         |
| `--t` suffix                     | Keeps the transparency (PNG). Logos need this suffix.                        |
| `bfc=off`                        | Stops the automatic WebP conversion. The CDN sends the original JPEG or PNG. |

The download URL is `…?$native$&bfc=off`, or `…?$native--t$&bfc=off` for transparent images.

### 6.6 Duplicate entries

`ImageCollection` keeps one entry for each image `id`. (Copies of the same picture with
different URLs are found later, by the analysis in [3.5](#35-analyse-the-images).) If a provider finds the same image
two
times, the collection keeps the entry with more data. A known category has priority over
`other`. An entry with a variant has priority over an entry without a variant. An entry with
alternative text has priority over an entry without it.

### 6.7 Add-ons (DLC)

The PlayStation providers also find the images of the add-ons (DLC) of the game. The
function `collectAddOnImages` (`src/providers/playstation/addOnImages.ts`) uses this procedure:

1. It reads the list of add-ons from the page. Product pages of the Store and pages of
   PlayStation.com contain the root query `addOnProductsByProductIdRetrieve(…)`. This query
   lists a maximum of 48 add-ons.
2. If the page has no list (for example a concept page), it reads `Concept.defaultProduct`. Then
   it downloads the Store page of that product and reads the list there.
3. It downloads the Store page of each add-on. It downloads a maximum of 6 pages at the same
   time. It keeps only the media of `Product:<add-on id>`, because these pages also contain the
   art of the game.
4. If the page of an add-on cannot be read, it uses the square cover (`boxArt`) of the list.

Each image of an add-on has the field `addOn` (`AddOnReference`): the product id, the name and
the kind of add-on in the language of the page (for example "Costume"). A failure in this
procedure does not stop the search: the result then contains fewer images. Only a
cancellation stops it.

The URL of each Store page uses the locale of the URL of the user (for example `ja-jp`). If the
URL has no locale, the provider uses `en-us`.

> **NOTE:** The Store can attach the add-ons to a different product of the same game. For
> example, the add-ons of Persona 5 Royal are attached to the PS4 product, and the page of the
> PS5 product does not list them. In this case, use the PlayStation.com page of the game.

### 6.8 Archived pages (Wayback Machine)

The user can also search a snapshot of a supported page on the Wayback Machine of the
Internet Archive, for example:

```text
https://web.archive.org/web/20230121145624/https://store.playstation.com/es-es/concept/228748
```

This is useful for games that change their art regularly. The application uses this procedure:

1. `parseArchivedUrl` (`src/core/utils/archive.ts`) reads the original URL and the capture
   timestamp (`YYYYMMDDhhmmss`, or shorter) from the snapshot URL.
2. `ProviderRegistry` selects the provider of the original URL.
3. `ArchivedHttpClient` (a decorator of `HttpClient`) reads every page from the archive, at the
   same time, with the `id_` modifier: `https://web.archive.org/web/<timestamp>id_/<url>`. This
   modifier returns the original HTML, without the archive toolbar. The pages of the add-ons and
   of the main product also come from the archive.
4. The images keep their CDN URLs. The image CDNs give each version of a picture its own URL, so
   old art stays available.

The result has the field `snapshot` (timestamp, date and original URL). The heading shows the
date of the snapshot and a link to the current page. If the timestamp has only a year or a month,
the archive gives the closest capture, and the heading says "snapshot closest to" that year or
month.

> **NOTE:** The archive does not have a capture of every page. For the add-ons, it gives the
> closest capture, which can be from a different time. A page that the archive does not have
> gives fewer images or no images.

---

## 7. File names

`CategoryFolderNamingStrategy` gives the names.

| Item               | Format                                      | Example                               |
|--------------------|---------------------------------------------|---------------------------------------|
| File stem          | `<category>[-<variant>]-<number>`           | `cover-portrait-01`                   |
| Path in the ZIP    | `<folder>/<file stem>.<extension>`          | `screenshots/screenshot-03.jpg`       |
| Add-on in the ZIP  | `dlc/<add-on name>/<file stem>.<extension>` | `dlc/Episode Aigis/cover-wide-01.png` |
| One image          | `<title> - <file stem>.<extension>`         | `God of War - logo-01.png`            |
| One add-on image   | `<add-on name> - <file stem>.<extension>`   | `Valhalla - cover-square-01.png`      |
| ZIP file           | `<title>.zip`                               | `God of War Ragnarök.zip`             |
| ZIP file, no title | `game-images.zip`                           | —                                     |

The numbers start at 01 for each category and variant pair. Each add-on has its own numbers,
because each add-on has its own folder. The strategy gives the numbers
to the full search result. Thus, an image keeps the same name when the user selects a
different set of images.

`sanitizeFileName` removes the characters that Windows, macOS and Linux do not permit. It
keeps Unicode letters. It also changes the device names that Windows reserves (`CON`, `NUL`…).
The maximum length is 80 characters for the title of one image and 100 characters for the
ZIP file.

The file extension comes from the `Content-Type` of the response. If the type is not known,
the extension comes from the URL. If the URL has no known extension, the extension is `jpg`.

### 7.1 sources.txt

The file `sources.txt` is optional. The option is on by default. The file has this format:

```text
# <Game title>
# Page: <URL of the page>
# Generated by Game Art Downloader on <ISO date>
# file	source URL
covers/cover-square-01.png	https://image.api.playstation.com/…
```

The separator between the path and the URL is a tab character.

---

## 8. CORS proxy

### 8.1 Function

The proxy gets a page or an image from a permitted host and sends it to the browser.

**Request format:**

```text
GET <proxy path>?url=<encoded target URL>
```

The proxy accepts the methods `GET`, `HEAD` and `OPTIONS`.

`proxy/core/createProxyHandler.ts` contains the handler. It uses the standard Fetch API (`Request` → `Response`). Thus,
the same handler operates in Node.js and in Cloudflare Workers.

### 8.2 Adapters

| Adapter                              | Use                                                                                            |
|--------------------------------------|------------------------------------------------------------------------------------------------|
| `proxy/adapters/vitePlugin.ts`       | Development and preview servers. It changes the Node.js request and response to Fetch objects. |
| `proxy/adapters/cloudflareWorker.ts` | Static hosting, for example GitHub Pages.                                                      |

### 8.3 Validation of the target URL

`HostPolicy` accepts a URL only if all these conditions are true:

- The protocol is `https:`.
- The URL has no user name and no password.
- The port is empty or 443.
- The host is in the list of permitted hosts. The host must be an exact match.

The proxy also accepts snapshots of the Wayback Machine (`web.archive.org/web/<time>/<url>`), but
only if the archived page is on a permitted host. Thus, the proxy cannot get other content from
the archive.

The proxy does not follow redirects automatically. It examines each redirect with the same
rules. The maximum number of redirects is 5.

### 8.4 Request to the upstream server

The proxy sends only these headers to PlayStation:

- `user-agent`: a fixed browser identity. Some sites refuse requests that do not come from a browser.
- `accept`: the value from the browser, or `*/*`.
- `accept-language`: the value from the browser, if there is one.
- `range`: the value from the browser, only if it is one simple byte range (for example
  `bytes=0-131071`).

The proxy does not send cookies or authentication headers.

### 8.5 Response

- Raster images keep their `Content-Type`.
- All other content (HTML, JSON and SVG) goes to the browser as `text/plain; charset=utf-8`.
- Each response has `X-Content-Type-Options: nosniff` and
  `Content-Security-Policy: default-src 'none'; sandbox`.
- The proxy sends these headers again: `cache-control`, `etag`, `last-modified`, `expires`,
  `accept-ranges` and `content-range`.

> **WARNING:** Do not change the `text/plain` rule. If the proxy sends HTML with its original
> type, a page from another site can run scripts on the origin of the proxy.

### 8.6 CORS

A request from the same origin needs no CORS headers. For requests from other origins, the
proxy sends `Access-Control-Allow-Origin` only if the origin is in `allowedOrigins`.
For these origins, the proxy also permits the `Range` request header.

### 8.7 Time limit

The time limit is 60 seconds for each request. This time includes the download of the body.
The proxy also stops the upstream request when the browser closes the connection.

### 8.8 Proxy errors

The proxy sends errors as JSON, for example `{ "error": "host_not_allowed" }`.

| Status | Code                   | Cause                                               |
|--------|------------------------|-----------------------------------------------------|
| 400    | `missing_url`          | The `url` parameter is missing.                     |
| 403    | `host_not_allowed`     | The target URL does not agree with the host policy. |
| 403    | `redirect_not_allowed` | A redirect goes to a URL that is not permitted.     |
| 405    | `method_not_allowed`   | The method is not `GET`, `HEAD` or `OPTIONS`.       |
| 502    | `upstream_unreachable` | The proxy cannot connect to the upstream server.    |
| 504    | `upstream_timeout`     | The upstream server did not reply in 60 seconds.    |
| 508    | `too_many_redirects`   | There are more than 5 redirects.                    |

---

## 9. User interface

### 9.1 Screen layout

`App` shows these parts, from top to bottom:

1. `AppHeader`: the name of the application and the language selector.
2. `SearchPanel`: the description of the application and the search box.
3. `Alert`: the error message, if the search failed.
4. `ResultsView` if there is a result, or `EmptyState` if there is no result.
5. `AppFooter`.
6. `Toaster`: the notifications.

### 9.2 Search state

`searchReducer` is a state machine. The hook `useImageSearch` uses it.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> loading: started
    loading --> success: partial
    success --> success: progress, succeeded
    loading --> success: succeeded
    loading --> error: failed
    loading --> idle: cancelled
    success --> loading: started
    error --> loading: started
```

### 9.3 Gallery

- The gallery shows one section for each category.
- Each image shows with its real aspect ratio. The CSS variable `--ratio` controls the width
  of each image in the row. Thus, all the images in a row have the same height.
- The user can select or clear the selection of all the images in a category.
- Each image has these actions: select, show a large preview and download.
- The preview dialog uses the HTML `<dialog>` element. The user can go to the previous or
  the next image. The dialog also lets the user copy the direct link of the image.
- In the preview dialog, the full image always fits in the window first. `ZoomableImage`
  lets the user zoom the image from 100 % to 800 % of this size. To zoom, use the zoom
  buttons, click the image, use Ctrl + mouse wheel or a trackpad pinch, or push the `+`, `-`
  and `0` keys. To move a zoomed image, drag it with the mouse or scroll it.
- If an image does not load, the gallery shows a message on that image.
- Each image shows the resolution of its original file, for example `3840 × 2160`. The
  preview dialog also shows it.
- When the analysis ends, each section shows its images from the widest to the narrowest (16:9, 4:3, 1:1, 2:3…). The
  application compares the ratios to two decimals. Images with
  the same ratio keep the order of the page, and images with an unknown size go last. The
  file numbers and the ZIP file follow this order. During the analysis, the images keep the
  order of the page.

**Duplicate images:** a store can publish the same picture more than one time, with different
URLs, formats or resolutions. Two images are copies of the same picture when:

- Their fingerprints have a maximum difference of 12 bits (of 256). Copies have a difference
  of 0 to 3 bits. Different pictures of the same series have a difference of 25 bits or more.
- Their aspect ratios have a maximum difference of 2 %. Thus, a crop is not a copy.

In each group of copies, the application keeps the image with the most pixels. If the
images have the same size, it keeps the first image in the display order. The gallery hides
the other copies and gives the file names again without gaps.

Each copy has a reason (`DuplicateReason`):

| Reason            | Icon                            | Meaning                                                 |
|-------------------|---------------------------------|---------------------------------------------------------|
| `identical`       | Two equal frames                | The same picture at the same resolution.                |
| `lowerResolution` | A large frame and a small frame | The same picture with fewer pixels than the kept image. |

To show or hide the copies:

- Each section that contains copies has a button in its header. The button shows the icon of
  the reason and the number of copies. Its label gives the reasons, for example "Show 2
  copies at a lower resolution". If a section has copies with different reasons, the button
  shows the icon of identical copies.
- The line below the game title has one button that shows or hides all the copies.

A visible copy is not selected. It has the badge "Duplicate" with the icon of its reason. The
tooltip of the badge, and the preview dialog, give the name of the kept image. For a copy at a
lower resolution, they also give the two resolutions.

**Default selection:** when a result shows, the application selects all the images, but not
these images:

- Images in the category `other`. These images are frequently not related to the game.
- Images with the variant `mobile`. These images are copies of the desktop images.
- Images of add-ons. A game can have many add-ons (48 or more), so the user selects them in
  their sections.

### 9.4 Export bar

The export bar shows the number of selected images and the option for `sources.txt`. During
an export, it shows the progress (`downloading`, then `packing`) and a cancel button. The
application lets only one export run at a time.

### 9.5 Notifications

The use cases send notifications through `NotificationsProvider`. `Toaster` shows them. Each
notification has a tone: `success`, `warning` or `error`. A notification closes automatically
after some time.

The text of a notification is a `TranslatableText` (a message identifier and values). The
application translates the text when it shows the notification. Thus, the text changes when
the user changes the language.

### 9.6 Results toolbar

`ResultsToolbar` is below the title of the game. It has these controls:

| Control               | Function                                                                             |
|-----------------------|--------------------------------------------------------------------------------------|
| Game checkbox         | Selects or clears all the images of the game. It is mixed if some are selected.      |
| DLC checkbox          | Selects or clears all the images of the add-ons. It shows only if there are add-ons. |
| Fold DLC / Unfold DLC | Folds or unfolds all the sections of the add-ons.                                    |
| Sort by               | Changes the order of the images (see below). The choice is a preference.             |
| Share link            | Copies a link that opens the same search (see [9.10](#910-shared-links)).            |

The three orders are:

| Order         | Images in each section                                 |
|---------------|--------------------------------------------------------|
| `aspectRatio` | From the widest to the narrowest. This is the default. |
| `resolution`  | From the most pixels to the fewest pixels.             |
| `page`        | In the order of the page.                              |

The order applies after the analysis (see [3.5](#35-analyse-the-images)). The file names and the
ZIP file follow the order.

### 9.7 Sections and index

Each section can fold. To fold or unfold a section, click its title. The sections of the
add-ons are folded at the start, if the preference "Fold the DLC sections" is on.

The heading of each section shows the number of images. When some images are selected, it
shows the selected number and the total, for example `3/12`.

`SectionIndex` shows when the result has 6 sections or more. It lists the sections of the game,
then the add-ons, each with the selected number and the total. A click on an entry unfolds the
section and scrolls to it.

- When the index is folded, it is a round icon on the right edge of the window, half-way down.
  The icon shows the number of sections. A click on the icon opens the index.
- On wide screens (64 rem or more), the open index is a column on the right side. It stays
  visible during the scroll. The application remembers if the index is open or folded.
- On narrow screens, the index starts folded. It opens over the page, next to the icon, and
  folds again after a click on an entry.

Each section of an add-on has a link icon. It opens the page of the add-on in the Store, in a
new tab (`AddOnReference.pageUrl`).

**Select a section:** the checkbox at the right of each section heading (`SelectAllCheckbox`) has
the same look as the check mark of each image. It is checked when all the images of the section
are selected, empty when no image is selected, and it shows a dash when only some images are
selected. A click selects all the images, or clears them if all the images are selected.
The "Game" and "DLC" checkboxes of the toolbar use the same component, with their name and count
next to the mark.

**Stable layout:** the counts use the form "selected/total" (`Fraction`) and keep the width of
"total/total". The buttons that change their text (`StableLabel`), for example "Fold DLC" and
"Unfold DLC", keep the width of their longest text. Thus, a selection never moves the other
controls. The drop-down lists use the shared component `Select`.

**Range selection:** Shift + click on an image applies the new state of that image to all the
images between it and the last image that the user clicked. Images in folded sections do not
change.

### 9.8 Comparison of copies

In the preview dialog, a copy has a compare button. The comparison shows the
two images side by side (one above the other on narrow screens), with their names and
resolutions.

### 9.9 Preferences

The preferences dialog opens from the button in the header. Each change applies immediately.

| Preference              | Default       | Function                                                                 |
|-------------------------|---------------|--------------------------------------------------------------------------|
| Order of the images     | `aspectRatio` | See [9.6](#96-results-toolbar).                                          |
| Fold the DLC sections   | Off           | Add-on sections start folded. By default, every section starts unfolded. |
| Select the DLC images   | Off           | Add-on images start selected.                                            |
| Show duplicates         | Off           | Copies start visible.                                                    |
| Unfold the index        | On            | Wide screens only. See [9.7](#97-sections-and-index).                    |
| Add sources.txt         | On            | The same option as in the export bar.                                    |
| Remember my preferences | On            | Saves the preferences in this browser.                                   |

The application keeps the preferences in `localStorage` with the key
`game-art-downloader.preferences`. `parsePreferences` replaces each missing or incorrect value
with its default. The stored value has a version (`PREFERENCES_VERSION`). Version 2 changed
the default of "Fold the DLC sections" to off, so a value stored by an older version is replaced. If "Remember my
preferences" is off, the application removes the stored
value. The preferences then apply to the current visit only.

### 9.10 Shared links

The parameter `url` of the address of the application contains the page to search, for
example `?url=https%3A%2F%2Fstore.playstation.com%2F…`. When the application opens with this
parameter, it starts the search immediately. During each search, the application writes the
page to the address bar (`history.replaceState`). Thus, a reload repeats the search. The
parameter `lang` stays in the address if it is there.

### 9.11 Progressive results

The images of the game show before the images of the add-ons:

1. The provider reads the page and sends the images of the game (`onPartialResult`).
2. The gallery shows these images. The analysis starts.
3. The line below the title shows the progress of the add-ons, for example "Looking for
   DLC… 12 of 48", and a stop button.
4. When the add-ons are ready, the complete result replaces the partial result. The analysis
   continues from the cache, so the images of the game are not analysed again.

The stop button keeps the images that the application found before the stop.

If a Store page does not list add-ons, the result shows a notice (`addOnsNotListed`) with a
link to a search on PlayStation.com.

---

## 10. Languages

### 10.1 Supported languages

| Code    | Language                                                  |
|---------|-----------------------------------------------------------|
| `en-GB` | English (UK). This is the default and reference language. |
| `en-US` | English (US)                                              |
| `es-ES` | Spanish (Spain)                                           |
| `pt-BR` | Portuguese (Brazil)                                       |
| `ru-RU` | Russian                                                   |
| `fr-FR` | French (France)                                           |
| `ja-JP` | Japanese                                                  |

Each catalogue is a TypeScript file in `src/i18n/messages`. The application loads each
catalogue only when it is necessary. The type `Messages` comes from the `en-GB` catalogue.
Thus, the compiler shows an error if a catalogue does not have a key.

### 10.2 Language selection

The application selects the language in this order:

1. The `lang` parameter in the URL, for example `?lang=ja-JP`.
2. The language that the user selected before. The application keeps it in `localStorage`
   with the key `game-art-downloader.locale`.
3. The languages of the browser (`navigator.languages`).
4. `en-GB`.

`resolveLocale` first looks for an exact match. Then it looks for the same language in a
different region. For example, `es-MX` gives `es-ES`.

### 10.3 Tests of the catalogues

The tests in `src/i18n/messages.test.ts` make sure that:

- Each message is a correct ICU message.
- Each message uses the same parameters as the `en-GB` message.
- Each plural message has the plural forms of its language. For example, Russian needs
  `one`, `few` and `many`.

---

## 11. Configuration

The application reads these Vite environment variables. No variable is necessary for local use.

| Variable         | Default      | Description                                                       |
|------------------|--------------|-------------------------------------------------------------------|
| `VITE_PROXY_URL` | `/api/proxy` | URL of the proxy. Set it when you use a static host.              |
| `BASE_PATH`      | `/`          | Public base path of the site. GitHub Pages uses `/<repository>/`. |

The address of the application accepts these parameters:

| Parameter | Example       | Function                                                      |
|-----------|---------------|---------------------------------------------------------------|
| `url`     | `?url=https…` | Starts a search of this page (see [9.10](#910-shared-links)). |
| `lang`    | `?lang=ja-JP` | Selects the language of the interface.                        |

The Cloudflare Worker reads this variable from `proxy/wrangler.toml`:

| Variable          | Description                                                                                            |
|-------------------|--------------------------------------------------------------------------------------------------------|
| `ALLOWED_ORIGINS` | Origins that can use the proxy, with commas between them, or `*`. If it is empty, the Worker uses `*`. |

> **CAUTION:** Do not use `*` for `ALLOWED_ORIGINS` on a public Worker. Other sites can then
> use your Worker.

---

## 12. Procedures

### 12.1 Install and start the application

1. Make sure that Node.js 20.19 or higher is installed.
2. Install the dependencies:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:5173` in a browser.

The development server includes the proxy. You do not have to start a different process.

### 12.2 Do the checks

1. Do the type check:

   ```bash
   npm run typecheck
   ```

2. Do the unit tests:

   ```bash
   npm test
   ```

3. Do the linter check:

   ```bash
   npm run lint
   ```

4. Make sure that the three commands complete without errors.

The tests do not use a network. The fakes for the ports are in `src/testing/fakes.ts`.
The HTML fixtures of the providers are in `src/providers/playstation/__fixtures__`.

### 12.3 Make a production build

1. Make the build:

   ```bash
   npm run build
   ```

2. Start the preview server:

   ```bash
   npm run preview
   ```

3. Open `http://localhost:4173` in a browser.

The build output is in the `dist` folder.

### 12.4 Add a provider for a new site

1. Make the file `src/providers/<site>/<Site>Provider.ts`.
2. If the data is in the HTML page, extend `HtmlPageProvider`. If the site has a JSON API,
   implement `ImageProvider` directly.
3. Set `id`, `displayName`, `pageHosts` and `assetHosts`.
4. Implement `exampleUrl()` and `canHandle()`.
5. Implement `parse()`. Return the title and a list of `DiscoveredImage`.
6. Add an instance of the provider to `imageProviders` in `src/providers/index.ts`.
7. Add tests with an HTML fixture of a real page.
8. Do the checks in [12.2](#122-do-the-checks).

The interface then shows the new site. The proxy also accepts its hosts.

> **CAUTION:** Add only the hosts that are necessary to `pageHosts` and `assetHosts`. Each
> host that you add is a host that the proxy can access.

### 12.5 Add a language

1. Copy `src/i18n/messages/en-GB.ts` to `src/i18n/messages/<code>.ts`.
2. Set the type of the object to `Messages`.
3. Translate all the messages. Do not change the parameter names in braces.
4. Add the language to `SUPPORTED_LOCALES` in `src/i18n/locales.ts`.
5. Do the checks in [12.2](#122-do-the-checks).

### 12.6 Publish on GitHub Pages

GitHub Pages can only send static files. It cannot run the proxy. Thus, you must install the
proxy as a Cloudflare Worker first.

1. In `proxy/wrangler.toml`, set `ALLOWED_ORIGINS` to the origin of your site, for example
   `https://<user>.github.io`.
2. Install the Worker:

   ```bash
   npx wrangler deploy --config proxy/wrangler.toml
   ```

3. Record the URL of the Worker.
4. In the GitHub repository, go to *Settings → Secrets and variables → Actions → Variables*.
5. Make the variable `VITE_PROXY_URL`. Set it to the URL of the Worker.
6. Go to *Settings → Pages*. Set *Source* to *GitHub Actions*.
7. Start the workflow **Deploy to GitHub Pages** manually.

The workflow does the linter check, the tests and the build. Then it publishes the `dist`
folder. It calculates `BASE_PATH` from the name of the repository.

To test a build with a remote proxy on your computer, copy `.env.example` to `.env.local`.
Then set the variables.

---

## 13. Fault isolation

| Message code      | Possible cause                                             | Corrective action                                                                                     |
|-------------------|------------------------------------------------------------|-------------------------------------------------------------------------------------------------------|
| `invalidUrl`      | The text is not a web address.                             | Paste the full URL of the game page.                                                                  |
| `unsupportedSite` | The site has no provider.                                  | Use a PlayStation Store or PlayStation.com page.                                                      |
| `unsupportedPage` | The page is not a game page, for example a Store category. | Open the game page and use its URL.                                                                   |
| `network`         | The proxy is not available.                                | Make sure that the development server or the Worker runs. Make sure that `VITE_PROXY_URL` is correct. |
| `httpStatus` 403  | The proxy refused the host or a redirect.                  | Make sure that the provider declares the host in `pageHosts` or `assetHosts`.                         |
| `httpStatus` 404  | The page does not exist on PlayStation.                    | Make sure that the URL is correct.                                                                    |
| `httpStatus` 504  | PlayStation did not reply in 60 seconds.                   | Try again later.                                                                                      |
| `invalidContent`  | The CDN sent a response that is not an image.              | Examine the `downloadUrl` that the provider makes.                                                    |
| `noImages`        | PlayStation changed the structure of its pages.            | Examine the page JSON. Update the provider and its fixtures.                                          |
| `exportFailed`    | All the image downloads failed.                            | Examine the network requests in the browser tools.                                                    |

When the browser shows a CORS error on a static host, make sure that `ALLOWED_ORIGINS` contains
the exact origin of the site.

---

## 14. Limits and known problems

- **Changes on the PlayStation sites.** The application does not use an official API. If
  PlayStation changes its pages, a provider can find fewer images or no images.
- **Category names on PlayStation.com.** The provider finds the category of Scene7 images from
  their names. Some images can get an incorrect category or the category `other`.
- **Duplicate detection.** The detection compares the pictures, not the files. Two very similar
  pictures, for example the same art with a small text change, can show as copies. The user
  can show the hidden copies to examine them.
- **Add-ons.** The add-on search downloads one Store page for each add-on. A game with 48
  add-ons makes the search slower (about 15 seconds) and gives hundreds of images.
- **Archived pages.** The Internet Archive can be slow (20 seconds or more for a page with many
  add-ons) and does not have a capture of every page.
- **Memory use.** The application makes the ZIP file in the memory of the browser. A very large
  export needs much memory.
- **fflate vulnerability.** fflate 0.8.3 has a known vulnerability in `unzipSync`. There is no
  correction at this time. The application uses only `zip`. Only the test
  `FflateArchiveWriter.test.ts` uses `unzipSync`, with data that the test makes. Update fflate
  when a correction is available.
- **Not official.** The application has no relation with Sony Interactive Entertainment. The
  images are the property of their owners.

---

## 15. Glossary

| Term       | Definition                                                                                 |
|------------|--------------------------------------------------------------------------------------------|
| Adapter    | A class that implements a port with a specific technology.                                 |
| Asset host | A host that sends images, for example a CDN.                                               |
| CDN        | Content delivery network. A server network that sends static files.                        |
| CORS       | Cross-Origin Resource Sharing. The browser rule that controls requests to other origins.   |
| File stem  | A file name without its extension.                                                         |
| Fixture    | A saved copy of a real page that the tests use.                                            |
| ICU        | A message format for translations that supports plurals and parameters.                    |
| Page host  | A host that sends the HTML pages that a provider reads.                                    |
| Port       | An interface that the domain uses to get access to the outer world.                        |
| Preset     | A Scene7 name for a set of image settings, for example `$native$`.                         |
| Provider   | The integration with one website. It finds the images of a page.                           |
| Scene7     | The Adobe image service that `gmedia.playstation.com` uses.                                |
| SSRF       | Server-side request forgery. An attack that uses a server to send requests to other hosts. |
| Use case   | A service that does one operation for the user, for example the ZIP export.                |
