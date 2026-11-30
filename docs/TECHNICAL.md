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

The application can read pages from these sites:

- PlayStation Store (`store.playstation.com`)
- PlayStation.com (`www.playstation.com`)
- Nintendo.com (`www.nintendo.com`): the store pages of the Americas and the game pages of Europe
- My Nintendo Store (`store.nintendo.com` in Europe, `store-jp.nintendo.com` in Japan)
- Nintendo eShop on the web (`ec.nintendo.com`)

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
   JPEG, GIF or WebP). `fileIdentity` makes the identity of the file from its size (from
   `Content-Range`) and a SHA-256 hash of its first 64 KiB. Then the inspector cancels the
   download.
3. The inspector downloads the preview image one time and draws it on a canvas two times:
   - At 17 × 16 pixels. `differenceHash` makes a 256-bit perceptual fingerprint (dHash) from
     these pixels.
   - At 128 × 128 pixels (the picture is stretched to a square). `encodeDetail` keeps these
     pixels in 16 grey levels: the detail thumbnail (8 KiB, base64). It confirms that two images
     with near fingerprints are copies (see [9.3](#93-gallery)).
4. The gallery shows the resolution of each image when it is available.
5. When all the images are inspected, `ImageAnalysisService.deduplicate` finds the copies of
   the same picture (see [9.3](#93-gallery)).
6. `ImageAnalysisService.arrange` sorts the images of each section in the order that the user
   selected and gives the file names again in the new order (see [9.6](#96-results-toolbar)).

**Cache:** `CachingImageInspector` (a decorator) answers from `IndexedDbInspectionCache` first.
The key is the URL of the original and the URL of the preview. The cache keeps complete
inspections only (size, fingerprint and detail thumbnail), for a maximum of 30 days. The key
also contains the version of the inspection (`INSPECTION_VERSION`), so the entries of an older
version are not used again: an inspection made in a different way is not compared with a new
one. Thus, a second search of the same game, or of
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
| `HttpClient`            | `FetchHttpClient`                                        | Gets text and binary data through the proxy. `exists` makes a `HEAD` request to find if a file exists. |
| `ImageProvider`         | `PlayStationStoreProvider`, `PlayStationWebsiteProvider`, `NintendoWebsiteProvider`, `MyNintendoStoreProvider`, `NintendoEshopProvider` | Reads the pages of one site. |
| `ArchiveWriter`         | `FflateArchiveWriter`                                    | Makes the ZIP file in memory.                         |
| `FileSaver`             | `AnchorFileSaver`                                        | Starts a browser download.                            |
| `TextClipboard`         | `NavigatorClipboard`                                     | Copies the image URL to the clipboard.                |
| `ImageInspector`        | `CanvasImageInspector`                                   | Reads the resolution, the file identity, the fingerprint and the detail thumbnail of an image. |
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

An `httpStatus` error with the status 403 or 429 is a refusal of the site (`isBlockedError`). The
interface shows the message `error.blocked` for it, because the user must wait: a different URL
does not help.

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
3. It downloads the Store page of each add-on, at the pace of [6.10](#610-pace-of-the-store-requests).
   It keeps only the media of `Product:<add-on id>`, because these pages also contain the
   art of the game.
4. If the page of an add-on cannot be read, it uses the square cover (`boxArt`) of the list.

Each image of an add-on has the field `addOn` (`AddOnReference`): the group key, the name and
the kind of add-on in the language of the page (for example "Costume"). The group key is the
last part of the product id, for example `dlc:ADDCONTENT100012` for
`JP0005-PPSA07651_00-ADDCONTENT100012` (`addOnGroupKey`). Each region sells the same add-on as a
different product (`EP…`, `UP…`, `JP…`), but this part does not change. Thus, the art of one
add-on from different stores goes into one section.

A failure in this procedure does not stop the search: the result then contains fewer images.
If the Store refuses a request (HTTP 403 or 429), the procedure stops, and the result has the
notice `storeBlocked`. Only a cancellation stops the search completely.

`Concept.defaultProduct` is a pointer (`{"__ref": "Product:<id>"}`). The product that it points
to is often in a different JSON script of the page, so `findDefaultProductId` reads the id from
the pointer.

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

The search in other languages ([6.9](#69-art-in-other-languages)) is not available for a
snapshot.

### 6.9 Art in other languages

Each regional Store sells the same game, often with different art: a translated logo, a
localised cover or a different edition. For example, Gravity Rush is "Gravity Daze" in Japan.
All the regional Stores use the same concept id, so the application can find the same game in
each Store.

The search is opt-in. The user selects the Stores after the result shows
([9.12](#912-search-in-other-languages)), because each Store adds requests and the Store blocks
an address that sends too many requests.

`collectRelatedImages` (`src/providers/playstation/relatedImages.ts`) finds the concept id of the
page (`findConceptId`) and adds a `LanguageSearch` to the result. `findConceptId` uses, in this
order: the concept id of the URL, the root query `conceptRetrieve(…)` of a PlayStation.com page,
the concept of the product of the URL, and the concept that the page mentions most. The
`LanguageSearch` is `RegionalLanguageSearch` (`regionalImages.ts`). It contains:

- `pageLocale`: the locale of the page. Its images are already in the result.
- `locales`: the Stores of the regions (`REGIONAL_STORE_LOCALES`, 23 Stores). The list contains
  `pageLocale` when the page is one of them: the panel shows it as checked, and `search` never
  reads it again. Chinese has four Stores: traditional (`zh-hant-hk`, `zh-hant-tw`) and
  simplified (`zh-hans-hk`, `zh-hans-cn`). The Store of mainland China sells fewer games: for
  the other games, it answers with an error page without images.
- `search(request, context)`: reads the Stores of `request.locales`.

`search` uses this procedure:

1. It reads the concept page of each Store: `store.playstation.com/<locale>/concept/<id>`. The
   page gives the art of the game in that language and the main product of the Store.
2. If `includeAddOns` is set, it reads the page of the main product of each Store. The page
   gives the add-ons of the region. The add-ons join the known add-ons by their group key
   ([6.7](#67-add-ons-dlc)). An add-on that only one region sells gets a new section.
3. It reads the page of a regional add-on only if its square cover is new. The add-on art is
   frequently the same in all the regions, so this step prevents hundreds of identical pages.
   A cover that the search saw for one add-on is not read again for a different add-on.

Each image has the field `locales`: the Stores where the search found it. The object keeps the
add-ons and the covers that it saw, so a second search with more Stores reads only new pages.

`ImageExtractionService.searchOtherLanguages(result, request, options)` runs the search and adds
the images to the result:

- An image that the result already has is not added again. If two Stores have the same image,
  its `locales` contains the two Stores. An image of the page itself never gets `locales`.
- The images of the result keep their file names. The new images get names with the locale,
  for example `cover-square-ja-jp-01` ([7](#7-file-names)).
- `options.signal` cancels the search: the result does not change.
- `options.stopSignal` stops the search early: the result gets the images found before the stop.

If the Store refuses a request (HTTP 403 or 429), the search stops immediately. The result gets
the images found before the refusal, and `blocked` is `true`. The interface tells the user to try
again later.

The analysis ([3.5](#35-analyse-the-images)) then finds the copies. An image of another language
that is a copy of an image of the page is hidden, like all the copies.

### 6.10 Pace of the Store requests

The Store blocks an address that sends many requests in a short time (HTTP 403 "Access Denied"
for some hours). `mapStorePages` (`src/providers/playstation/storeRequests.ts`) reads each batch
of Store pages at a pace that agrees with the size of the batch:

| Pages in the batch | Pages at the same time | Pause before each request |
|--------------------|------------------------|---------------------------|
| 1 to 12            | 6                      | 0 ms                      |
| 13 to 40           | 3                      | 100 ms                    |
| More than 40       | 2                      | 250 ms                    |

`StoreBlockGuard` monitors all the requests of one search. When one request gets HTTP 403 or 429
(`isBlockedError`), the guard cancels the requests in progress, and no new request starts. The
batch waits until each request in progress stops, so no response that arrived before the refusal
is lost. The guard also applies the stop of the user (`stopSignal`).

### 6.11 Console art (character and background layers)

The PS5 shows each game with layered art: a background and the characters, without text, as
separate images. The Store publishes them with the roles `BACKGROUND_LAYER_ART` and
`HERO_CHARACTER` (variants `backgroundLayer` and `character`). But PlayStation does not publish
them in every regional Store, and the product id does not tell which Stores have them:

| Game           | United States | United Kingdom | Japan | Singapore | Korea |
|----------------|---------------|----------------|-------|-----------|-------|
| Dark Souls III | No            | No             | No    | Yes       | Yes   |
| Sekiro         | No            | No             | Yes   | No        | Yes   |
| Elden Ring     | No            | Yes            | Yes   | Yes       | Yes   |
| Bloodborne     | Yes           | Yes            | Yes   | Yes       | Yes   |

(Measured in 2026. For Sekiro, Singapore and Korea sell the same product, but only Korea
publishes the layers.)

`collectConsoleArt` (`src/providers/playstation/consoleArt.ts`) completes them:

1. If the images of the page already contain both layers, nothing is read.
2. Else it reads the concept page of each Store of `CONSOLE_ART_STORES` (`en-us`, `en-gb`,
   `ja-jp`, `en-sg`, `ko-kr`), but not the Store of the page: a maximum of 5 pages, at the same
   time, at the pace of [6.10](#610-pace-of-the-store-requests).
3. It keeps only the images of the missing layers, without duplicates, in the order of the
   Stores. The layers have no text, so they are art of the game whatever Store they come from:
   they have no `locales` and no language badge.

`collectRelatedImages` runs it after the add-ons, when the page names its concept. It does not
run for a Wayback Machine snapshot (`ExtractionContext.isArchive`). If a Store refuses the
requests, the result has the notice `storeBlocked`.

### 6.12 Nintendo providers

Three providers read the Nintendo sites. Their code is in `src/providers/nintendo/`. They
implement `ImageProvider` directly: after the page, they read other sources and they check
some files before they give the final result.

| Class                     | `id`                | Pages                                                                                              |
|---------------------------|---------------------|----------------------------------------------------------------------------------------------------|
| `NintendoWebsiteProvider` | `nintendo-website`  | `www.nintendo.com/<locale>/store/products/<slug>/` (Americas) and `www.nintendo.com/<locale>/<Games>/…/<Game>-<page id>.html` (Europe) |
| `MyNintendoStoreProvider` | `my-nintendo-store` | `store.nintendo.com/<locale>/<slug>-<nsuid>` (Europe) and `store-jp.nintendo.com/item/software/D<nsuid>` (Japan) |
| `NintendoEshopProvider`   | `nintendo-eshop`    | `ec.nintendo.com/<COUNTRY>/<language>/titles/<nsuid>`                                              |

The games section of a European game page has a name in each language: `Games`, `Juegos`,
`Spiele`, `Jeux`, `Giochi` or `Jogos`. News and support pages are not supported.

#### 6.12.1 Identifiers

| Identifier                    | Example              | Same in all regions? | Where                                                                 |
|-------------------------------|----------------------|----------------------|-----------------------------------------------------------------------|
| nsuid (eShop id)              | `70010000053337`     | No                   | All the stores. `7001…` games, `7005…` add-ons, `7007…` bundles.      |
| Application id (title id)     | `010074f013262000`   | Yes                  | Americas (`applicationId`), European store (`c_applicationId`), European search API (`application_id_s`). |
| Product code                  | `HACPAZ3HA`          | Yes                  | Americas (`productCode`), European search API (`product_code_txt`), Japan (`icode`: `AZ3HA`). |
| SHA-256 of an eShop picture   | `c1ac1b23…`          | Yes                  | The name of each eShop picture in all the CDNs.                       |

The nsuid of one game is different in each region (for example 70010000053335 in Japan,
70010000053336 in the Americas and 70010000053337 in Europe). Do not calculate it from the nsuid
of another region. A Nintendo Switch 2 Edition can have the application id of the Nintendo
Switch game.

#### 6.12.2 Image CDNs

`src/providers/nintendo/cdn.ts` makes the images of each CDN.

| Host                            | Contents                                                     | Original file                                | Previews                                     |
|---------------------------------|--------------------------------------------------------------|----------------------------------------------|----------------------------------------------|
| `img-eshop.cdn.nintendo.net`    | eShop pictures: hero banners, screenshots, square icons. The file name is the SHA-256 of the file. | `/i/<sha256>.jpg` (byte for byte)            | `?w=640`, `?w=1000`, `?w=1920` only. Other widths give 404. |
| `atum-img-lp1.cdn.nintendo.net` | The icon of the game, as the console shows it.                | `/i/c/<id>_1024`                             | `_128` to `_1024`                            |
| `assets.nintendo.com`           | Cloudinary of the Americas.                                  | `/image/upload/<public id>` (byte for byte)  | Cloudinary transformations                   |
| `assets.nintendo.eu`            | Cloudinary of Europe.                                        | `/image/<type>/q_100/<public id>`. Cloudinary always encodes the image again; `q_100` gives the nearest copy. | Cloudinary transformations |
| `www.nintendo.com/eu/media/images/` | Media library of Europe.                                 | The name without the width suffix (see 6.12.4) | The server does not resize.                  |

On `assets.nintendo.eu`, an id that Cloudinary generated (for example `nnv6s09ipxmll1yeclj7`)
has the type `private`. A named id (for example `MNS/NOE/<nsuid>/1.1_ProductTile_…`) has the
type `upload`. The other type gives 404.

The images of a store that keep the SHA-256 name of an eShop picture get the eShop CDN URL as
their `id` and `downloadUrl`. Thus, the same picture from two sources is one image.

#### 6.12.3 Store pages of the Americas

The page has the Apollo cache of the store in `__NEXT_DATA__` (`props.pageProps.initialApolloState`).
The product of the page is the `Product:{"sku":"…"}` entry with the nsuid of
`pageProps.analytics.product`. `parseAmericasStorePage` (`americasStore.ts`) reads:

| Field                                 | Category / variant                              |
|---------------------------------------|-------------------------------------------------|
| `productImage`                        | `cover` / `wide` (eShop hero banner, 1920 × 1080) |
| `productImage({"shape":"square"})`    | `cover` / `square` (console icon, 1024 × 1024)  |
| `productGallery` (type `image`)       | `screenshot`. Videos are ignored.               |
| `downloadableContents`                | The hero banner of each add-on, with its kind (`dlcType.label`) and its page. |

All the data is in the page: the provider reads no other page.

#### 6.12.4 Game pages of Europe

The page shows the files of the media library of Europe. `scanEuropeMedia` (`europeMedia.ts`)
finds them, also in JSON and in escaped URLs, and joins the copies of one file. The CMS
publishes copies at fixed widths, with a suffix such as `_image500w`. The file without the
suffix is usually the original (for example 1080 × 1080 instead of 500 × 500), but not always.

`classifyEuropeMedia` finds the category from the folder and from the words of the name:

| Folder or name                                          | Category / variant         |
|---------------------------------------------------------|----------------------------|
| `05_packshots/`, `PS_…`                                 | `cover` / `portrait`       |
| `11_square_images/`, `1x1_…`, `SQ_…`                     | `cover` / `square`         |
| `10_share_images/`, `2x1_…`, `H2x1_…`, `SI_…`, `16x9_…` | `cover` / `wide`           |
| `06_screenshots/`, words `Scr`, `Screenshot`            | `screenshot`               |
| Words that start or end with `Logo`                     | `logo`                     |
| Words `Char…`                                           | `artwork` / `character`    |
| Words `BG`, `Background` (or a word that ends with `BG`) | `artwork` / `background`  |
| Other files                                             | `other`                    |

The provider ignores the files of the site design (`01_website_elements`, teasers, hubs of a
series), the thumbnails (`_TM_Standard`), the page decoration (words such as `Separator`,
`Border`, `Pattern`, `Icon`, `Thumbs`) and the GIF animations.

The names changed in time. Before 2022: `SQ_NSwitch_<Game>`, `H2x1_…` and `PS_…_PEGI`. From 2022:
`1x1_NSwitch_<Game>` and `2x1_…`. For the Nintendo Switch 2:
`assets/nintendo_switch_2_games/<game>/16x9_NSwitch2_<Game>_…`. Do not make these names: read
them from the page or from the search API.

The provider uses this procedure:

1. It reads the page and gives the partial result: the media files of the page.
2. It reads the search API of Nintendo of Europe:
   `searching.nintendo-europe.com/<language>/select?q=*&fq=fs_id:<page id>&rows=10&wt=json`.
   The language is the first part of the locale (`es`, `de`, `fr`, `it`, `nl`, `pt`, `ru`),
   else `en`. The document gives the title, the nsuid, the application id and the main art
   (`image_url_sq_s`, `image_url_h16x9_s`, `image_url_h2x1_s`, `image_url`).
3. It reads the eShop art of the nsuid from the web eShop of Australia (see 6.12.6). Australia
   sells the products of Nintendo of Europe with the same nsuid.
4. For each file whose original the page and the API do not mention, it makes `HEAD` requests
   (`HttpClient.exists`): first the original, then the copies at 1600, 1280 and 950 pixels. It
   downloads the first file that exists, else the largest copy that was mentioned
   (`resolveEuropeMediaDownloads`).

The images of the search API come first. If the API or the eShop cannot be read, the result
has the images of the page only. For a Wayback Machine snapshot, the provider does not read
the API or the eShop.

#### 6.12.5 My Nintendo Store

**Europe.** The store is a Next.js front end of Salesforce Commerce Cloud.
`parseEuropeStorePage` (`europeStore.ts`) reads `props.pageProps.product` of `__NEXT_DATA__`:

- `c_productTileImage`: the square tile (2000 × 2000 since 2022), `cover` / `square`. It can be
  a list separated by commas.
- `c_productImages`: the tile and the screenshots, as a JSON array (sometimes in a string).
  `Switch/NCMS/NOE/<nsuid>/screenshots/<sha256>` are the eShop screenshots: they come from the
  eShop CDN. The other generated ids are `screenshot`.

Then the provider reads the search API (filter `nsuid_txt:<nsuid>`) and the web eShop, as for a
game page of Europe. The slug of the URL is not important: `store.nintendo.com/es-es/x-<nsuid>`
gives the same page.

> **NOTE:** The store can send a waiting room (Queue-it) instead of the page. The waiting room
> redirects to `queue-noe.nintendo.com`, and the proxy refuses that host (`redirect_not_allowed`).
> Then the provider uses the nsuid of the URL to read the search API and the web eShop. The
> result does not have the square tile of the store. If nothing can be read, the error of the
> page is shown.

**Japan.** The store copies the eShop pictures to its catalogue with the same SHA-256 names:
`…/products/D<nsuid>/heroBanner/<sha256>.jpg` and `…/screenShot/<sha256>.jpg`.
`parseJapanStorePage` (`japanStore.ts`) reads them. Then the provider searches the title of the
page (`og:title`) with the search API of Nintendo Japan:
`search.nintendo.jp/nintendo_soft/search.json?q=<title>&limit=20`. It takes the item with the
nsuid of the page: `siurl` (square icon with the Japanese logo, 1024 × 1024), `iurl` (hero
banner) and `sslurl` (screenshots). The square icon comes first.

> **CAUTION:** Write the spaces of the query as `%20`. The API does not read `+` as a space.

#### 6.12.6 Nintendo eShop on the web

For most countries, `ec.nintendo.com/<COUNTRY>/<language>/titles/<nsuid>` redirects to the store
page of the region (Nintendo.com, My Nintendo Store). For other countries, for example
Australia and New Zealand, it is a Next.js page. Its React Server Components data
(`self.__next_f.push([1,"…"])`) has the `serverFragment` object of the title.
`parseEshopTitlePage` (`eshopTitle.ts`) reads:

| Field                                       | Category / variant                        |
|---------------------------------------------|-------------------------------------------|
| `heroBannerUrl`                             | `cover` / `wide`                          |
| `screenshotUrls`                            | `screenshot`                              |
| `dlcItems.items[].heroBannerUrl`            | `cover` / `wide` of the add-on (`dlc:<nsuid>`) |
| `upgradeInfo[].upgradeDlcItem.heroBannerUrl` | `cover` / `wide` of the upgrade pack     |

If the address redirects, the proxy follows the redirect. `NintendoEshopProvider` then reads the
page that it gets as a store page of the Americas, of Japan or of Europe.

`decodeFlightData` and `readJsonValueAfterKey` (`src/providers/shared/nextJs.ts`) join the
payload and read the object. `findNextData` reads `__NEXT_DATA__`.

#### 6.12.7 Art in other regions

The three Nintendo providers give a `LanguageSearch` ([6.9](#69-art-in-other-languages)) when they
know the application id of the game: `NintendoRegionalSearch` (`regionalImages.ts`). The
application id comes from the page (Americas, Japan, eShop, European store) or from the search
API of Europe (game pages of Europe).

The nsuid is different in each region, but two public routes go from the application id to a
store:

| Store locales                            | Route                                                                                       | Page that the application reads                    |
|------------------------------------------|---------------------------------------------------------------------------------------------|----------------------------------------------------|
| `en-us`, `es-mx`, `pt-br`                | `ec.nintendo.com/apps/<application id>/<COUNTRY>`. It redirects (4 times) to the store page. | Store page of the Americas ([6.12.3](#6123-store-pages-of-the-americas)) |
| `ja-jp`                                  | The same address. It redirects to the Japanese store.                                       | Product page of the Japanese store, with the search API of Nintendo Japan |
| `en-au`, `zh-hant-hk`                    | The same address. It redirects to the web eShop.                                            | Title page of the web eShop ([6.12.6](#6126-nintendo-eshop-on-the-web)) |
| `en-gb`, `es-es`, `fr-fr`, `de-de`, `it-it`, `nl-nl`, `pt-pt` | Search API of Europe, in the language of the store, with the filter `application_id_s:<id>`. | The main art of the API and the game page of that language (its `url`), with the art of the language. |

The proxy follows the redirects, so the application does not know the nsuid of the region:
`readAnyStorePage` (`storePages.ts`) reads the page that it gets as a page of the eShop, of the
Americas, of Japan or of Europe.

An application id can name several products: a Nintendo Switch 2 Edition keeps the application id
of the Nintendo Switch game. The search API of Europe then gives several game documents. The
search takes the one of the platform of the page (`HAC` or `BEE`). The `apps` address always gives
the Nintendo Switch game.

The search uses this procedure:

1. It reads the stores that the user selected, except the store of the page, 3 at the same time.
   The stop signal leaves the stores that did not start.
2. If the page of a store names another application id, the store does not sell the game: its
   images are not used. A store that cannot be read gives no images.
3. Each image gets the locale of its store. An image that several stores show (for example the
   same eShop screenshot in Japan and in Hong Kong) gets all their locales.
4. The images of add-ons are kept only if the user selected **Include DLC**.

The sites of Nintendo did not refuse these requests in the tests, so the outcome is never
`blocked`.

These countries are not in the list: Korea (the address gives a list of games), Taiwan and
Singapore (a page without the product).

`NintendoRegionalSearch.expectedImageTypes` gives the kinds of art that the Nintendo stores
publish: square cover, wide cover and screenshots. The notice of the missing kinds
(`missingImageTypes`) uses this list instead of the PlayStation list (which expects a portrait
cover, a logo and the PS5 layers).

---

## 7. File names

`CategoryFolderNamingStrategy` gives the names.

| Item               | Format                                      | Example                               |
|--------------------|---------------------------------------------|---------------------------------------|
| File stem          | `<category>[-<variant>]-<number>`           | `cover-portrait-01`                   |
| Other language     | `<category>[-<variant>]-<locale>-<number>`  | `cover-square-ja-jp-01`               |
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
Some CDNs (for example the Nintendo eShop CDN) send images as `application/octet-stream`. For
this type, the extension comes from the signature of the file (its first bytes). If the
signature is not an image signature, the download fails with `invalidContent`.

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
| `proxy/adapters/nodeFetch.ts`        | Upstream client of the Vite adapter, on `node:https` (HTTP/1.1).                               |

The Vite adapter does not use the global `fetch` of Node.js for the upstream requests. In
Node.js 26, this `fetch` (undici) uses HTTP/2 with the PlayStation servers. When a server
closes a connection while a cancelled stream is open (for example after a `Range` request),
undici emits an `error` event that has no listener (`UND_ERR_SOCKET: other side closed`), and
Node.js stops the development server. `createNodeFetch` uses HTTP/1.1 only: each failure goes to
its own request or response body. It does not follow redirects and it sends
`accept-encoding: identity`, so the body is relayed as the server sends it. The Cloudflare
Worker keeps the `fetch` of the platform.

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

The proxy sends only these headers to the upstream server:

- `user-agent`: a fixed browser identity. Some sites refuse requests that do not come from a browser.
- `accept`: the value from the browser, or `*/*`.
- `accept-language`: the value from the browser, if there is one.
- `range`: the value from the browser, only if it is one simple byte range (for example
  `bytes=0-131071`).
- `accept-encoding: identity`: development and preview servers only (see [8.2](#82-adapters)).

The proxy does not send cookies or authentication headers.

### 8.5 Response

- Raster images keep their `Content-Type`.
- Generic binary data (`application/octet-stream` and `binary/octet-stream`) keeps its
  `Content-Type`. A browser does not show this type, it only downloads it. Some image CDNs
  use it for images.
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

**Theme.** The design tokens (`src/styles/tokens.css`) give each colour as
`light-dark(<light>, <dark>)`, so the colour scheme of the page selects the palette. Without a
choice, the scheme follows the system (`color-scheme: light dark`). `ThemeToggle` (in `AppHeader`,
next to the language selector) switches between the light and the dark theme: `useTheme` stores the
choice in `localStorage` (`game-art-downloader.theme`) and `applyTheme` sets `data-theme` on the
root element (`color-scheme: light` or `dark`) and the `color-scheme` meta tag. A small script in
`index.html` applies the stored theme before the first paint, so the page never flashes in the
other theme. The button shows the theme that it switches to: a moon in the light theme, a sun in
the dark one.

**Icons.** Each icon is an SVG file in `src/shared/ui/icons/` (for example `check.svg`), drawn
on a 24 × 24 grid with 2 px strokes in `currentColor`, so it follows the colour of the text. The
product mark (`app-mark.svg`) uses the theme colours (CSS variables), and `spinner.svg` is the
activity indicator. `src/shared/ui/icons.tsx` imports each file as text (`?raw`) and
`createSvgIcon` (`svgAsset.tsx`) makes a React component of it: the attributes of the file are
the defaults (size, stroke), and the props replace them (`width`, `strokeWidth`, `className`).
The SVG is drawn inline, not as an `<img>`, so `currentColor` and the CSS variables apply. To add
an icon, add its SVG file and export it from `icons.tsx`. The test `svgAsset.test.ts` reads
every file of the folder.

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

In the state `success`, the field `languages` (`LanguagesState`) contains the search in other
languages: the Stores already searched (`searched`), the Stores of the search in progress
(`running`), `blocked`, the number of images added (`added`), the Stores whose images the user
hid (`hidden`) and an unexpected error. The events are `languagesStarted`, `languagesSucceeded`,
`languagesFailed` and `languagesVisibility`. Only one search runs at a
time, and only after the result is complete. After a refusal or a stop, the Stores are not
marked as searched, so the user can search them again.

### 9.3 Gallery

- The gallery shows one section for each category.
- Each image shows with its real aspect ratio. The CSS variable `--ratio` controls the width
  of each image in the row. Thus, all the images in a row have the same height.
- The last row of a section also fills the width. Each image can grow to a maximum of 1.8 times
  its natural size (the row height `--row-height` multiplied by its ratio). Thus, a last row with
  only one or two images stops at that size and does not become very large.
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

- They are the same file (`contentHash`): the same size in bytes and the same first 64 KiB.
  The Store often publishes one file under several URLs and roles (for example a wide cover
  and an edition cover). Then the other conditions are not examined.
- Or all these conditions are true:
  - Their fingerprints have a maximum difference of 12 bits (of 256). Copies have a difference
    of 0 to 3 bits. Different pictures of the same series have a difference of 25 bits or more.
  - Their aspect ratios have a maximum difference of 2 %. Thus, a crop is not a copy.
  - Their detail thumbnails do not show a changed area. The fingerprint sees the picture as a
    16 × 16 grid, so the regional versions of a cover (a translated logo or subtitle) get a
    difference of 1 to 11 bits, the same as copies. `changedPixels` (`src/core/utils/detail.ts`)
    compares the two 128 × 128 thumbnails in 16 grey levels. A pixel is changed when its level
    differs by 2 or more and by half of the local contrast or more (the range of levels in the
    3 × 3 area around it). If an area of 8 × 8 pixels contains 7 changed pixels or more
    (`DETAIL_MIN_CHANGED_PIXELS`), the images are different pictures. If one of the images has
    no thumbnail, the fingerprint decides alone.

Why the file identity and the local contrast: the image CDN does not always scale a preview in
the same way. The same file can get previews with a different sharpness at different times.
That changes the contrast of every edge a little (up to 24 changed pixels without the local
contrast, up to 8 with it). A changed text puts a stroke where the other picture has
background, so its difference is near the full local contrast.

Measured on real Store art (local contrast applied): copies exported as different files give 0
to 7 changed pixels; translated subtitles give 7 (Chinese and Japanese) to more than 30. The
limit 7 shows a picture as different when the result is not clear, so that a regional version
is never hidden by error. Thus, some copies that are different files, for example two exports
of one cover for two regions, can show as different pictures.

**Another framing.** The stores of different regions often export one key art for their own
layout: the picture is zoomed and moved, and the logo can be placed again on its own (for
example the US and the Australian hero banners of Xenoblade Chronicles 3, or the US icon and
the European square image). These covers get fingerprints 50 or more bits apart, so the
conditions above do not find them. Two covers are also copies when all these conditions are
true (`areReframedCopies`, `src/core/utils/reframing.ts`):

- They have the same category and variant, of the category `cover`, and belong to the same
  add-on (or to none). The search is slow (tens of milliseconds for each pair), and covers are
  few.
- Their stores share a language (`en-us` and `en-gb`). The images of the page have no locales:
  their language comes from the store of the page (`pageLocale`, given to `deduplicate`).
  Between stores of different languages, a small change is usually a translated subtitle,
  which this tolerance can miss.
- Their aspect ratios have a maximum difference of 2 %.
- `alignDetails` finds the zoom (from 0.7 to 1.43) and the offset that put one detail thumbnail
  on the other, from 16 × 16 to 128 × 128 pixels. The correlation of the grey levels where they
  overlap is 0.88 or more, and the alignment is a real change of framing: a zoom of more than
  2 % or an offset of 2 pixels or more. (With the same framing, a difference is a change of
  content, and the conditions above apply.)
- After the alignment, each block of 16 × 16 pixels can move up to 6 more pixels (the logo and
  the background are not always scaled together), and a pixel is changed only when no pixel in
  the 3 × 3 area around its match differs by less than 2 levels. The count is made on the
  pixels of each image, with the other one resampled onto it (resampling blurs thin text).
  An area of 8 × 8 pixels contains a maximum of 21 changed pixels
  (`REFRAMING_MAX_CHANGED_PIXELS`).

Measured on real store art: framings of one key art give 7 to 19 changed pixels; a small
Japanese subtitle added to the same framing, 23; other logos and texts, 50 or more.

In each group of copies, the application keeps the image with the most pixels. If the
images have the same size, it keeps the first image in the display order. The gallery hides
the other copies and gives the file names again without gaps.

Each copy has a reason (`DuplicateReason`):

| Reason            | Icon                            | Meaning                                                 |
|-------------------|---------------------------------|---------------------------------------------------------|
| `identical`       | Two equal frames                | The same picture at the same resolution.                |
| `lowerResolution` | A large frame and a small frame | The same picture with fewer pixels than the kept image. |
| `reframed`        | Two equal frames                | The same cover with another framing (see above).        |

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

The panel of other languages ([9.12](#912-search-in-other-languages)) also keeps one value in
the preferences, without a control in the dialog: the "Include DLC" checkbox (`languageAddOns`,
on by default). The Stores are not kept: each new link starts with no Store selected. A value
`languageStores` saved by an older version is ignored.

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
link to a search on PlayStation.com. If the Store refuses the requests while the add-ons load,
the result shows the notice `storeBlocked`.

When a list of images changes, the copies and the sizes found before stay in use until the new
analysis ends (`useImageAnalysis`). Thus, the hidden copies do not show again for some seconds.

### 9.12 Search in other languages

**Missing kinds of art.** Most game pages publish a square, a portrait and a wide cover,
screenshots, logos, and the character and background layers of the PS5. When the art of the
game (add-ons excluded) has none of one of these kinds (`missingImageTypes`, list
`EXPECTED_IMAGE_TYPES` in `src/features/gallery/imageTypes.ts`), a notice above the panel names
the missing kinds and suggests the stores of other regions or languages. Its button "Search
other regions" unfolds the panel and scrolls to it. The notice shows only for a complete result
that can be searched in other languages, and not during a search. It follows the images shown:
images of hidden Stores do not count. Rarer kinds (4:3 cover, edition cover, the PS4
background) are left out, so the notice does not show for most games.

If the result has a `LanguageSearch`, the panel "Art in other languages" (`LanguageSearchPanel`)
shows below the heading. The panel is folded at the start. The button "Pick stores" unfolds it.

1. The Stores are in groups by region: Americas, Europe, Middle East, Asia and Pacific
   (`groupStoresByRegion`). Each Store shows its name in the interface language
   (`Intl.DisplayNames`) and its code, for example "JA-JP".
2. The checkbox of a region selects or clears all its Stores. It shows a dash if only some
   Stores are selected.
3. Each checkbox means "show the art of this Store":
   - The Store of the page is checked at the start. A link icon and the tooltip "Store of the
     link" identify it. Clear its checkbox to hide the images of the page itself (for example to
     keep only the art of other Stores), and select it again to show them. The images of the
     page have no locales: `withoutHiddenStores` gives them the Store of the page
     (`pageLocale`).
   - A Store already searched has a check mark. Clear its checkbox to hide its images, and
     select it again to show them. Nothing is downloaded again: the images stay in the result
     (`languagesVisibility`). An image found in several Stores is hidden only when all its
     Stores are hidden (`withoutHiddenStores`). The hidden images are removed before the
     analysis of copies, so a hidden image never hides its copies from other Stores.
   - Any other Store is selected for the next search. A new link starts with none selected.
4. "Include DLC" also searches the add-ons.
5. The button "Search N stores" starts the search. During the search, the panel shows the
   progress and the button "Stop and keep what was found".

When the search ends, the panel shows the number of new images, a warning if the Store refused
the requests, or the error. The new images go into the sections of their category or add-on.
Each one has a badge with its Store, for example "JA-JP" or "ZH-HANT-HK +1". The code keeps the
script, because Hong Kong has a Store in each script. When an image comes from more than one
Store, the badge unfolds on hover, or when the image has the keyboard focus: the other Stores
show below the first one, one on each line (see [9.13](#913-motion)). The full names of the Stores are in the tooltip and in the text
for screen readers. When the gallery shows images of other Stores, the images of the page itself
also get a badge, with the Store of the link (`pageLocale`) and the link icon instead of the
globe, so that each image shows where it comes from (`pageStoreOf` and `badgeLocalesOf` in
`localeLabels.ts`). This badge is for display
only: these images keep no `locales`, so their file names do not change. The new images of the game are
selected. The new images of the add-ons follow the preference "Select the DLC images". Copies
are hidden and not selected, like all the copies.

### 9.13 Motion

All the animations use the motion tokens of `src/styles/tokens.css`:

| Token           | Value                               | Use                                         |
|-----------------|-------------------------------------|---------------------------------------------|
| `--motion-fast` | 140 ms                              | Hover, press and small colour changes.      |
| `--motion-base` | 240 ms                              | Things that appear, fold or unfold.         |
| `--motion-slow` | 360 ms                              | Larger surfaces.                            |
| `--ease-out`    | `cubic-bezier(0.22, 1, 0.36, 1)`    | Things that enter or grow (soft landing).   |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)`    | Things that change from one state to another. |
| `--ease-in`     | `cubic-bezier(0.55, 0, 1, 0.45)`    | Things that leave.                          |

Where possible, the animations change `transform` and `opacity` only, because these
properties do not recompute the layout. For example, the progress bar scales its fill.

| Element                            | Animation                                                                                     |
|------------------------------------|-----------------------------------------------------------------------------------------------|
| Gallery sections, store panel      | `Collapsible` animates the height and the opacity (Web Animations API). The content is clipped only during the animation. A new click starts from the current height. |
| Images                             | Each image fades in when it has loaded. The veil of an excluded image fades in and out.       |
| Language badge                     | The list of Stores unfolds below the first Store: the grid tracks go from `0fr` to `1fr`, so the badge grows in height and width at the same time. |
| Dialogs                            | They fade and rise when they open and fade when they close (`@starting-style`, `allow-discrete`). |
| Notifications                      | They enter from above. When dismissed, they fade out (`isLeaving`) before they are removed.   |
| Section index                      | The index and its round icon enter with a fade and a short slide from the right edge.         |
| Buttons                            | A short press feedback (scale 0.97).                                                          |
| Copies shown or hidden, order, Stores hidden | `withViewTransition` cross-fades the old page into the new one (View Transitions API).       |

If the user asks for reduced motion (`prefers-reduced-motion: reduce`), the changes occur at
once: `global.css` makes all the CSS animations and transitions instant, and `Collapsible` and
`withViewTransition` do not animate. Browsers without a feature (view transitions,
`@starting-style`) show the change at once.

---

## 10. Languages

### 10.1 Supported languages

| Code    | Language                                                  |
|---------|-----------------------------------------------------------|
| `en-GB` | English (UK). This is the default and reference language. |
| `en-US` | English (US)                                              |
| `es-ES` | Spanish (Spain)                                           |
| `de-DE` | German (Germany)                                          |
| `pt-BR` | Portuguese (Brazil)                                       |
| `ru-RU` | Russian                                                   |
| `fr-FR` | French (France)                                           |
| `ja-JP` | Japanese                                                  |
| `zh-CN` | Chinese (Simplified). `resolveLocale` also gives it for `zh-TW` and `zh-HK`. |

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

### 12.4.1 Take the screenshots of the README

Start the app (`npm run dev`), then run `node scripts/capture-readme-screenshots.mjs`. The script
drives headless Chrome through the DevTools protocol and saves the screenshots of the README in
`docs/images` (1440 × 900, dark theme, American English). Give scene names to take only some
of them, and set `CHROME` when Chrome is not in its usual place.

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
| `unsupportedSite` | The site has no provider.                                  | Use a page of a site of [1.1](#11-purpose).                                                           |
| `unsupportedPage` | The page is not a game page, for example a Store category. | Open the game page and use its URL.                                                                   |
| `network`         | The proxy is not available.                                | Make sure that the development server or the Worker runs. Make sure that `VITE_PROXY_URL` is correct. |
| `blocked`         | The Store refused the requests (HTTP 403 or 429) after too many requests. | Wait some hours. Search fewer Stores at a time.                                         |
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

The current problems, with their examples, checks and possible corrections, are in
[KNOWN_ISSUES.md](KNOWN_ISSUES.md). This section gives the general limits.

- **Changes on the PlayStation and Nintendo sites.** The application does not use an official
  API. If a site changes its pages, a provider can find fewer images or no images.
- **Nintendo: other regions.** The search in other regions ([6.12.7](#6127-art-in-other-regions))
  needs the application id. A game page of Europe gets it from the search API: if the API
  cannot be read, the search is not available. The add-ons of the same game in two regions have
  different nsuids, so each region gives them a section of their own. Korea, Taiwan and
  Singapore are not supported.
- **Nintendo: European store.** The waiting room of `store.nintendo.com` can stop the proxy.
  Then the square tile of the store is not in the result (see [6.12.5](#6125-my-nintendo-store)).
- **Nintendo: previews of Europe.** The media library of Europe does not resize. A game page of
  Europe can have more than 100 images, and the previews are often the original files. The
  analysis of these images downloads more data.
- **Nintendo: categories of Europe.** The categories of the media files of a game page come from
  their names. Many files get the category `other`. An original without the width suffix can be
  smaller than its copy (for example the square image of Mario Kart World: 380 × 380).
- **Category names on PlayStation.com.** The provider finds the category of Scene7 images from
  their names. Some images can get an incorrect category or the category `other`.
- **Duplicate detection.** The same file under two URLs is always found. For different files,
  the detection compares the pictures. The detail thumbnail finds a changed text or logo, but a
  change smaller than about 1 % of the width of the picture (a very small mark or a single
  letter) can still show as a copy. When the result is not clear, two pictures show as
  different: some copies that are different files (for example two exports of one cover for
  two regions) are not hidden. Two copies of a picture that are moved by some pixels also show
  as different pictures. The user can show the hidden copies to examine them.
- **Add-ons.** The add-on search downloads one Store page for each add-on. A game with 48
  add-ons makes the search slower (about 15 seconds) and gives hundreds of images.
- **Blocks of the Store.** The Store blocks an address that sends too many requests, for some
  hours. The pace of [6.10](#610-pace-of-the-store-requests) makes this less probable, but a
  search of many Stores with their add-ons can still cause it. When it occurs, the application
  stops the search and keeps the images that it found.
- **Archived pages.** The Internet Archive can be slow (20 seconds or more for a page with many
  add-ons) and does not have a capture of every page.
- **Memory use.** The application makes the ZIP file in the memory of the browser. A very large
  export needs much memory.
- **fflate vulnerability.** fflate 0.8.3 has a known vulnerability in `unzipSync`. There is no
  correction at this time. The application uses only `zip`. Only the test
  `FflateArchiveWriter.test.ts` uses `unzipSync`, with data that the test makes. Update fflate
  when a correction is available.
- **Not official.** The application has no relation with Sony Interactive Entertainment or with
  Nintendo. The images are the property of their owners.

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
