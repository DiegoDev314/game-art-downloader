# Providers

A provider is the integration with one site: it recognises the links of the site, reads its
pages or its API, and returns the pictures it finds, classified. Everything specific to a store
lives in `src/providers`.

## Contents

1. [How a provider works](#1-how-a-provider-works)
2. [PlayStation](#2-playstation)
3. [Nintendo](#3-nintendo)
4. [Steam](#4-steam)
5. [Art in other languages](#5-art-in-other-languages)
6. [Older art](#6-older-art)
7. [Wayback Machine links](#7-wayback-machine-links)
8. [Add a provider](#8-add-a-provider)

---

## 1. How a provider works

`imageProviders` in `src/providers/index.ts` lists the providers in priority order:

| `id`                  | Class                        | Links it accepts (`canHandle`)                                                      |
|-----------------------|------------------------------|-------------------------------------------------------------------------------------|
| `playstation-store`   | `PlayStationStoreProvider`   | `store.playstation.com/[<locale>/]concept/<id>` and `…/product/<id>`                |
| `playstation-website` | `PlayStationWebsiteProvider` | Any page of `www.playstation.com` or `playstation.com`                              |
| `nintendo-website`    | `NintendoWebsiteProvider`    | `nintendo.com/<locale>/store/products/<slug>/` (Americas) and `nintendo.com/<locale>/<Games>/…/<Game>-<page id>.html` (Europe) |
| `my-nintendo-store`   | `MyNintendoStoreProvider`    | `store.nintendo.com/<locale>/<slug>-<nsuid>` and `store-jp.nintendo.com/item/software/D<nsuid>` |
| `nintendo-eshop`      | `NintendoEshopProvider`      | `ec.nintendo.com/<COUNTRY>/<language>/titles/<nsuid>`                               |
| `steam-store`         | `SteamStoreProvider`         | `store.steampowered.com/[agecheck/]app/<appid>/…`                                    |

Each provider implements `ImageProvider` (`src/core/ports/ImageProvider.ts`):

| Member              | Function                                                                     |
|---------------------|------------------------------------------------------------------------------|
| `id`                | Stable kebab-case identifier.                                                |
| `displayName`       | Brand name of the site, not translated. The search box lists them.           |
| `pageHosts`         | Hosts of the pages and APIs it reads.                                        |
| `assetHosts`        | Hosts of the pictures it returns.                                            |
| `exampleUrl(locale)`| A game page in the language of the interface. "Try an example" uses the first provider's. |
| `canHandle(url)`    | Synchronous and cheap: it runs for every provider on every search.           |
| `extract(url, context)` | Reads the page and returns a `ProviderResult` (title, images, notices, searches). |

`collectProxyHosts` builds the allow-list of the proxy from `pageHosts` and `assetHosts`. A host
declared there becomes reachable through the proxy, so declare only the hosts that the provider
needs.

The `ExtractionContext` gives the provider an `HttpClient` that already goes through the proxy,
a cancellation signal, `onPartialResult` (the images of the page, before the related pages are
read) and `onRelatedProgress`. Two flags change what the provider reads:

- `isArchive`: the page comes from the Wayback Machine. Providers then read no other live source
  (other stores, search APIs).
- `pageOnly`: only the images of the page itself, without add-ons. The search for older art
  sets it, because it reads dozens of archived copies of one page.

**Base class.** `HtmlPageProvider` (`src/providers/shared/HtmlPageProvider.ts`) is a template for
providers that read one HTML page: `extract()` downloads it, calls the pure `parse()`, gives the
partial result and then calls `extractRelated()` for the images of other pages. The PlayStation
providers extend it; the Nintendo and Steam providers combine several sources and implement
`ImageProvider` directly.

**Shared helpers** (`src/providers/shared`):

| File                | Function                                                                  |
|---------------------|---------------------------------------------------------------------------|
| `html.ts`           | Regex-based readers of `<script>`, `<meta>`, `<title>` and entities. No DOM, so they also run in Node and in the Worker. |
| `json.ts`           | Defensive readers of JSON of unknown shape (`asRecord`, `readPath`…).     |
| `jsonLd.ts`         | Name of the `VideoGame`/`Product` entity of JSON-LD data.                 |
| `nextJs.ts`         | `__NEXT_DATA__` and the React Server Components payload (`self.__next_f`) of Next.js pages. |
| `titles.ts`         | Removes the site suffix of a page title (fallback only).                  |
| `ImageCollection.ts`| Keeps one entry per `id`; on a collision, the richer one (a known category, a variant, an alternative text). |

## 2. PlayStation

Files: `src/providers/playstation/`.

### 2.1 PlayStation Store

`PlayStationStoreProvider` reads concept and product pages of `store.playstation.com`. The page
embeds JSON documents (an Apollo cache). Every object of the form `{ role, type, url }` with type
`IMAGE` is a picture, wherever it sits in the JSON (`collectStoreMedia`). The role gives the
category (`storeMedia.ts`):

| Role                                          | Category / variant            |
|-----------------------------------------------|-------------------------------|
| `MASTER`                                      | `cover` / `square`            |
| `PORTRAIT_BANNER`                             | `cover` / `portrait`          |
| `GAMEHUB_COVER_ART`, `SIXTEEN_BY_NINE_BANNER` | `cover` / `wide`              |
| `FOUR_BY_THREE_BANNER`                        | `cover` / `fourByThree`       |
| `EDITION_KEY_ART`                             | `cover` / `edition`           |
| `SCREENSHOT`                                  | `screenshot`                  |
| `BACKGROUND`                                  | `artwork` / `background`      |
| `BACKGROUND_LAYER_ART`                        | `artwork` / `backgroundLayer` |
| `HERO_CHARACTER`                              | `artwork` / `character`       |
| `LOGO`                                        | `logo`                        |
| Any other role                                | `other`                       |

Age-rating badges (`/grc/` paths) are not art. A page without structured media falls back to
every `image.api.playstation.com` address of its HTML, as `other`. The title comes from JSON-LD,
else from `<title>`.

On `image.api.playstation.com` the address without a query string is the original file;
`?w=440&thumb=false` (and 880, 1920) gives the gallery and preview sizes (`imageApiCdn.ts`).

### 2.2 PlayStation.com

`PlayStationWebsiteProvider` reads any page of `www.playstation.com` and combines:

- the Store media of the page JSON (the Store widget of a game page);
- every Adobe Scene7 asset of `gmedia.playstation.com` in the HTML (`gmediaCdn.ts`). Scene7 has
  no roles: the category comes from words of the file name (`screenshot`, `logo`, `packshot`,
  `key-art`, `background`…), and site elements (icons, favicons, the PlayStation logo) are left
  out. The download is `…?$native$&bfc=off` (original size, without the automatic WebP
  conversion), and `$native--t$` for logos and other transparent pictures;
- the `og:image` when it is on `image.api.playstation.com`.

### 2.3 Add-ons, console art and pacing

Both PlayStation providers call `collectRelatedImages` (`relatedImages.ts`) after the page:

**Add-ons.** `collectAddOnImages` (`addOnImages.ts`) reads the list of the root query
`addOnProductsByProductIdRetrieve(…)` (up to 48 add-ons). A concept page has no list, so it first
reads the page of `Concept.defaultProduct`. Then it reads the page of each add-on and keeps only
the media of `Product:<add-on id>`, because those pages also embed the art of the game. When an
add-on page cannot be read, its square cover from the list is used. When the Store does not list
add-ons, the result gets the notice `addOnsNotListed` with a search on PlayStation.com.

Each add-on image carries an `AddOnReference` whose `id` is the last part of the product id
(`dlc:ADDCONTENT100012` for `JP0005-PPSA07651_00-ADDCONTENT100012`, `addOnGroupKey`): it is the
same in every region, so the same add-on from several stores shares one section.

**Console art.** The PS5 shows character and background layers (`HERO_CHARACTER`,
`BACKGROUND_LAYER_ART`), but not every regional Store publishes them
([KI-2](known-issues.md#ki-2-console-art-layers-are-only-in-some-regional-stores)). When the page lacks
one, `collectConsoleArt` (`consoleArt.ts`) reads the concept page in `en-us`, `en-gb`, `ja-jp`,
`en-sg` and `ko-kr` and keeps only the missing layers, without locale (they have no text). A
layer that none of these Stores has is reported as `absent`, and the notice of missing art does
not ask for it.

**Pacing.** The Store blocks an address for hours after too many requests
([KI-5](known-issues.md#ki-5-the-playstation-store-blocks-an-address-that-sends-too-many-requests)).
`mapStorePages` (`storeRequests.ts`) adapts to the size of each batch of pages:

| Pages in the batch | Requests at a time | Pause before each request |
|--------------------|--------------------|---------------------------|
| 1 to 12            | 6                  | none                      |
| 13 to 40           | 3                  | 100 ms                    |
| more than 40       | 2                  | 250 ms                    |

`StoreBlockGuard` watches every request of one search: on the first 403 or 429 it cancels the
requests in flight, starts no new ones and keeps what was found. The result then shows the
notice `storeBlocked`.

## 3. Nintendo

Files: `src/providers/nintendo/`. Three providers share the readers of each kind of page.

**Identifiers.** The eShop id (nsuid: `7001…` games, `7005…` add-ons, `7007…` bundles) differs
in each region and cannot be derived. The application id (for example `010074f013262000`) is the
same everywhere; a Nintendo Switch 2 Edition can keep the one of the Switch game, so the
platform (`HAC` or `BEE`, `platform.ts`) tells them apart. eShop pictures are named after the
SHA-256 of their file, and that name is the same on every CDN: images that keep it get the eShop
CDN address as `id` and download, so one picture from two sources is one image.

**CDNs** (`cdn.ts`):

| Host                                | Original file                                  | Notes                                           |
|-------------------------------------|------------------------------------------------|-------------------------------------------------|
| `img-eshop.cdn.nintendo.net`        | `/i/<sha256>.jpg`, byte for byte                | Previews only at `?w=640`, `1000` and `1920`. Some files are served as `application/octet-stream`. |
| `atum-img-lp1.cdn.nintendo.net`     | `/i/c/<id>_1024`                               | Console icon, from `_128` to `_1024`.           |
| `assets.nintendo.com`               | `/image/upload/<public id>`, byte for byte      | Cloudinary of the Americas.                     |
| `assets.nintendo.eu`                | `/image/<upload or private>/q_100/<public id>`  | Cloudinary of Europe: always encoded again; `q_100` is the closest copy. Generated ids are `private`. |
| `www.nintendo.com/eu/media/images/` | The name without its `_image<N>w` suffix        | Media library of Europe; no resizing.           |

### 3.1 Nintendo.com

`NintendoWebsiteProvider` reads two kinds of pages:

- **Store pages of the Americas** (`/us/store/products/…`, `/es-mx/…`, `/pt-br/…`…).
  `parseAmericasStorePage` (`americasStore.ts`) reads the Apollo cache of `__NEXT_DATA__`, at the
  product of the page: `productImage` (hero banner, `cover`/`wide`), the square icon
  (`cover`/`square`), the gallery pictures (`screenshot`) and the hero banner, icon and
  screenshots of each add-on (`downloadableContents`). One request.
- **Game pages of Europe** (`/es-es/Juegos/…-2168340.html`; the section is `Games`, `Juegos`,
  `Spiele`, `Jeux`, `Giochi` or `Jogos`). `scanEuropeMedia` (`europeMedia.ts`) collects the media
  library files of the page, also from JSON and escaped addresses, and `classifyEuropeMedia`
  classifies them by folder and name (packshots, square images, share images, screenshots,
  logos, characters, backgrounds), leaving out site design, gallery thumbnails and GIF files.
  Then `readEuropeProductArt` (`europeProduct.ts`):
  1. queries the Solr search API of Nintendo of Europe
     (`searching.nintendo-europe.com/<language>/select?…&fq=fs_id:<page id>`, `europeSearch.ts`)
     for the title, the ids and the main art (square image, 16:9 and 2:1 banners, box art);
  2. reads the eShop art of the product (hero banner, screenshots, add-ons) from the web eShop
     of Australia, which sells the products of Nintendo of Europe with the same nsuid;
  3. checks with `HEAD` requests whether the original of each media file exists, else its copies
     at 1600, 1280 and 950 pixels (`resolveEuropeMediaDownloads`).

  When the API or the eShop fails, the result keeps the art of the page.

### 3.2 My Nintendo Store

`MyNintendoStoreProvider`:

- **Europe** (`store.nintendo.com/<locale>/<slug>-<nsuid>`). `parseEuropeStorePage`
  (`europeStore.ts`) reads the product of `__NEXT_DATA__`: the square tile (`c_productTileImage`,
  2000 × 2000) and the screenshots (`c_productImages`). Then the provider continues as for a
  European game page, by nsuid. The store sometimes answers with a Queue-it waiting room on a
  host that the proxy refuses; the nsuid of the link is then enough for the rest of the art
  ([KI-15](known-issues.md#ki-15-the-queue-it-room-of-my-nintendo-store-hides-the-store-tile)).
- **Japan** (`store-jp.nintendo.com/item/software/D<nsuid>`). `parseJapanStorePage`
  (`japanStore.ts`) reads the hero banner and the screenshots, which keep their eShop names.
  `readJapanStorePage` (`storePages.ts`) then searches the title on the search API of Nintendo
  Japan (`search.nintendo.jp/nintendo_soft/search.json`; spaces must be `%20`) and adds the
  square icon with the Japanese logo (`siurl`, 1024 × 1024) of the item with the same nsuid.

### 3.3 Nintendo eShop on the web

`NintendoEshopProvider` reads `ec.nintendo.com/<COUNTRY>/<language>/titles/<nsuid>`. For most
countries that address redirects to the store page of the region, which the proxy follows;
`readAnyStorePage` (`storePages.ts`) recognises the page that arrives. For Australia, New
Zealand and Hong Kong it is a page of its own: `parseEshopTitlePage` (`eshopTitle.ts`) reads the
`serverFragment` of its React Server Components data (hero banner, screenshots, and the hero
banner of each add-on and upgrade).

## 4. Steam

Files: `src/providers/steam/`. `SteamStoreProvider` reads `store.steampowered.com/app/<appid>/…`
links (also behind `/agecheck/`) through public JSON APIs that need no key, never the store page:

| Request                                                            | Gives                                                         |
|--------------------------------------------------------------------|---------------------------------------------------------------|
| `api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=…` | Up to 50 apps per request, in one language: name, `assets` (the art shown now), `assets_without_overrides` (the usual art behind seasonal art) and screenshots. |
| `store.steampowered.com/api/appdetails?appids=<appid>&filters=basic` | The list of DLC.                                             |
| `api.steampowered.com/IStoreBrowseService/GetDLCForAppsSolr/v1/`    | The list of DLC again, 20 at most: fallback of `appdetails`.  |
| `HEAD …/steam/apps/<appid>/logo_2x.png`, then `logo.png`            | The library logo, which `GetItems` does not describe.         |

The language is the `l` parameter of the link (`?l=japanese`), else `english`, whose art is the
base art of every game. The requests use `country_code: US`, so that regional restrictions do not
hide items; the art depends on the language only.

**Art** (`storeApi.ts`, `storeImages.ts`). `asset_url_format` under
`https://shared.akamai.steamstatic.com/store_item_assets/` gives each file. The `_2x` file (double
size) is downloaded when it exists and the normal one is the preview. The `id` is the address
without its `?t=` cache key.

| Key                                         | Category / variant       | Size at `_2x`                     |
|---------------------------------------------|--------------------------|-----------------------------------|
| `header`, `main_capsule`, `small_capsule`   | `cover` / `wide`         | 920 × 430, 1232 × 706, 462 × 174 |
| `hero_capsule`, `library_capsule`           | `cover` / `portrait`     | 748 × 896, 600 × 900             |
| `library_hero`                              | `artwork` / `background` | 3840 × 1240, without logo         |
| `raw_page_background` (else `page_background`) | `artwork` / `background` | as uploaded                    |
| `logo.png`                                  | `logo`                   | as uploaded, transparent          |
| Screenshots                                 | `screenshot`             | `ss_<hash>.jpg` is the original; `.600x338.jpg` and `.1920x1080.jpg` are previews |

Seasonal art (a sale, an event) replaces some files with `…_alt_assets_<n>…` ones: those images
get `version: {kind: 'seasonal'}`, and the usual art of `assets_without_overrides` is added too.
Older items name a library capsule `portrait.png` that does not exist; it is skipped
([KI-21](known-issues.md#ki-21-the-steam-api-names-art-that-does-not-exist)).

**DLC.** After the partial result, up to 48 DLC (`MAX_STEAM_DLC`) are read with `GetItems`, 50 per
request. Each one is an add-on `dlc:<appid>` with its store page. If they fail, the result keeps
the art of the game.

A Wayback Machine link of a Steam page is refused (`unsupportedPage`): the API has no past, and
the search for older art is the way to it.

## 5. Art in other languages

A provider that can find the same game in other stores puts a `LanguageSearch` in its result. The
user picks the stores in the panel; `ImageExtractionService.searchOtherLanguages` merges what is
found (see [Architecture](architecture.md#63-art-in-other-languages-and-older-art)).

| Site        | Class (file)                                   | Stores | How a store is read                                       |
|-------------|------------------------------------------------|--------|-----------------------------------------------------------|
| PlayStation | `RegionalLanguageSearch` (`playstation/regionalImages.ts`) | 23 | The concept page of the store, by concept id. |
| Nintendo    | `NintendoRegionalSearch` (`nintendo/regionalImages.ts`)    | 13 | By application id, through the eShop or the European search API. |
| Steam       | `SteamLanguageSearch` (`steam/regionalImages.ts`)          | 30 languages | One `GetItems` request per language, and the localized logo. |

**PlayStation.** The concept id is the same in every Store; `findConceptId` takes it from the
link, the concept query of a PlayStation.com page, the concept of the product, or the concept
the page mentions most. The 23 Stores are in `REGIONAL_STORE_LOCALES` (`storeLocales.ts`), four
of them Chinese (`zh-hant-hk`, `zh-hant-tw`, `zh-hans-hk`, `zh-hans-cn`). With add-ons, the main
product page of each Store gives its add-ons, joined with the known ones by label; the page of a
regional add-on is read only when its square cover is new, which avoids hundreds of identical
pages. The covers and add-ons seen are kept between searches. A refusal (403, 429) stops the
search and sets `blocked`. The batches use the pacing of [2.3](#23-add-ons-console-art-and-pacing).

**Nintendo.** It needs the application id, from the page or from the European search API.
Three stores are read at a time.

| Stores                                                         | Route                                                                     |
|----------------------------------------------------------------|---------------------------------------------------------------------------|
| `en-us`, `es-mx`, `pt-br`, `ja-jp`, `en-au`, `zh-hant-hk`      | `ec.nintendo.com/apps/<application id>/<COUNTRY>` redirects to the product page of the country (Americas store, Japanese store or web eShop), read by `readAnyStorePage`. |
| `en-gb`, `es-es`, `fr-fr`, `de-de`, `it-it`, `nl-nl`, `pt-pt`  | The European search API by `application_id_s`, in the language of the store; among several documents, the one of the page platform. Then the game page of that language. |

A page whose application id differs (a redirect to a list or a home page) gives nothing. Korea,
Taiwan and Singapore have no usable route
([KI-17](known-issues.md#ki-17-some-nintendo-stores-cannot-be-searched)). Nintendo does not refuse
these few requests, so the outcome is never `blocked`.

**Steam.** Art is localized per language, not per country, so the 30 languages of the store
(`languages.ts`) are the "stores", each with a locale that places it in a region (`schinese` →
`zh-hans-cn`, `latam` → `es-419`). Per language: one `GetItems` request (with the DLC when asked)
and up to two `HEAD` requests for `logo_<language>_2x.png` and `logo_<language>.png`; three
languages at a time. Files that are the same in every language have the same address, so only
the localized ones are new.

## 6. Older art

A result can carry an `OlderArtSearch`. It reads the Internet Archive, which is slow, so it is
opt-in and its images appear as soon as they are found. Every image carries a `version`
(`archived` with the date of its first capture, or `pastSeasonal`), and copies of the current art
are hidden by the duplicate detection.

### 6.1 Steam

`SteamOlderArtSearch` (`steam/olderArt.ts`) has three sources:

1. **Past seasonal art.** The unhashed `header_alt_assets_<n>.jpg` and
   `capsule_616x353_alt_assets_<n>.jpg` of past events often stay on the CDN. With seasonal art
   active (its number `n` comes from its file name), numbers 1 to `n − 1` are checked with `HEAD`;
   without, numbers from 1 until three missing in a row (at most 30).
2. **Lists of captures.** One CDX query per former CDN (`STEAM_LEGACY_ASSET_FOLDERS`:
   `steamcdn-a.akamaihd.net`, `cdn.akamai.steamstatic.com`, `cdn.cloudflare.steamstatic.com` and
   `shared.akamai.steamstatic.com`) lists the captures of the art files of the app folder with
   their digest (`archiveQueryUrl`). Each different content becomes one image, dated by its first
   capture. This is the main source: four requests give every file that the archive has,
   including the library art that store pages do not show.
3. **Archived store pages**, only for the CDNs whose list did not answer. The sparkline of the
   Wayback Machine (captures of the store page per month) gives the months; each month, from the
   one with the most captures down, the page nearest to the 15th is read and the art files it
   names on those CDNs are kept (`findArtUrls`, `readArtFile`). The `?t=` of a Steam file changes
   whenever any art of the game changes, so versions of a file replaced in place are told apart
   by their size (`HttpClient.probe`).

Kept files: the named art (`header`, `capsule_616x353`, `capsule_467x181`, `hero_capsule`,
`library_600x900`, `library_capsule`, `library_hero`, `logo`, `page_bg_*`) with their seasonal,
language and `_2x` suffixes; screenshots; description images; files in hash folders. A file with a
unique name usually stays on the Steam CDN and is downloaded from there; a file replaced in place
is downloaded from the archive (`web.archive.org/web/<timestamp>id_/<address>`).

### 6.2 PlayStation and Nintendo: archived pages

These stores give each version of a picture its own address, so an old page names the old art
and the store usually still has it. `ArchivedPagesOlderArtSearch`
(`src/core/services/ArchivedPagesOlderArtSearch.ts`) reads the archived copies of the page:

1. The sparkline of the page gives its captures per month.
2. The page of each month (`web/<YYYYMM>15id_/…`), the most recent first, is read by the provider
   itself, as for a snapshot (`isArchive`), without other pages (`pageOnly`).
3. Each image that the result does not have is checked on the store (`HEAD`), else taken from the
   archive at the time of the page. It is dated by the oldest page that shows it: when an older
   page shows an image already found, the image is given again with that date.

**A range of days** (`byDate`). One page per month misses art that lasted less than a month.
**Between two dates** reads instead the first capture of every day of a range: one CDX query
(`collapse=timestamp:8`) lists them, and each is read at its exact time, the most recent first.
A range is not all the older art of a store: it does not mark the search as done.

### 6.3 Every store shown

`StoreArchivesOlderArtSearch` (`src/core/services/StoreArchivesOlderArtSearch.ts`) wraps one
`ArchivedPagesOlderArtSearch` per store: the store of the link and the stores of other languages
that the gallery shows (searched and not hidden). Stores are read one after the other, the store
of the link first; the older images of another store carry its locale. The page of a store comes
from `LanguageSearch.storePage`:

| Site        | Page of a store                                                                           |
|-------------|-------------------------------------------------------------------------------------------|
| PlayStation | The concept page of the store, known before the store is searched.                        |
| Nintendo    | The page that the search in other languages read, rebuilt from the ids it gave (`storePageAddress`). Known once the store was searched. |

`completeLocales` names the stores read in full. Once the user searched older art, a store shown
later is searched without asking, once (`storesToSearchAutomatically` in `searchReducer.ts`).

### 6.4 The Internet Archive

The Wayback Machine is often overloaded: it answers 503, the proxy gives up after 60 seconds
(504), or the CDX server sends an empty body. Three mechanisms keep the searches working
([KI-19](known-issues.md#ki-19-the-internet-archive-is-slow-and-limits-its-clients)):

- **Patience** (`readArchiveText`, `src/core/services/archiveRequests.ts`). A request that fails
  with a network error, a cut answer, 408, 425, 429, 5xx or 52x is tried again after 5, 15, 30, 60,
  120 and 180 seconds (about 7 minutes). The panel shows the wait (`retryInSeconds`). A 404 means
  that the archive has nothing there.
- **Sources left for later** (`ArchiveSources`, `ArchiveSearchRun`). Each source (a list, a page)
  is read once. A source that still fails is not marked as read and the outcome is `incomplete`:
  **Search what is missing** reads only those sources.
- **One pace for the whole application** (`createHostThrottledFetch`,
  `src/infrastructure/http/hostThrottle.ts`). Every request to `web.archive.org`, from the
  searches, the existence checks or the analysis, waits for its turn: 2 at a time, 3 seconds
  between two starts (20 a minute at most). After a 429, or a 502 of the proxy (the archive closed
  the connection), no request starts for a minute.

## 7. Wayback Machine links

For a link such as `web.archive.org/web/20230115000000/https://store.playstation.com/…`,
`parseArchivedUrl` (`src/core/utils/archive.ts`) gives the original address and the timestamp;
the registry picks the provider of the original, and `ArchivedHttpClient` rewrites every page
request to the raw capture (`web/<timestamp>id_/<address>`: the original HTML, without the
toolbar). Pictures keep their CDN addresses. The result shows the date of the snapshot; it offers
neither the search in other languages nor older art. Steam refuses snapshots
([KI-20](known-issues.md#ki-20-archived-steam-pages-are-refused)).

## 8. Add a provider

1. Create `src/providers/<site>/<Site>Provider.ts`. Extend `HtmlPageProvider` when one HTML page
   holds the data; otherwise implement `ImageProvider`.
2. Set `id`, `displayName`, `pageHosts` and `assetHosts` (only the hosts you need), and implement
   `exampleUrl()` and `canHandle()`.
3. Keep the parsing in pure functions that return `DiscoveredImage` objects. Use the canonical
   address of the original file as `id` and `downloadUrl`.
4. Add the instance to `imageProviders` in `src/providers/index.ts`, at the right priority.
5. Add a fixture of a real page (without personal data) and tests.
6. Optionally, add a `LanguageSearch` or an `OlderArtSearch`. Without one, the result gets the
   search of archived pages of [6.2](#62-playstation-and-nintendo-archived-pages) automatically.
7. Run the checks of [Development](development.md#4-checks).

The search box lists the new site and the proxy accepts its hosts without other changes.
