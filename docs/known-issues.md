# Known issues

The current problems of the project: art that the application cannot find, results that are
wrong, limits of the sites and tools that it uses, and gaps in the code and its checks.

## Contents

1. [How to document an issue](#1-how-to-document-an-issue)
2. [Summary](#2-summary)
3. [Issues](#3-issues)

---

## 1. How to document an issue

Document a problem here when it is found and not corrected in the same change. When a change
corrects it, set its status to **Corrected** with the date; remove the entry one release later.
Ids are never reused: the code refers to some of them (`KI-11` in `relatedImages.ts`).

Rules:

- Write facts. If a cause is not confirmed, write "Probable cause" and give the evidence.
- Give exact links and ids, and the date of each check: pages and art change.
- Write what was checked without a result, too: it saves the same work later.
- Do not copy art or long texts of the sites; give the address of the image. No personal data,
  tokens or cookies, also not in example links.
- Add the issue to the [summary](#2-summary).

Template (leave out the parts that do not apply):

```markdown
### KI-<number>: <short title>

| Field  | Value                                  |
|--------|----------------------------------------|
| Status | Open, Mitigated, Not supported, External or Corrected |
| Area   | Provider (…), analysis, export, interface, proxy, tests, development… |
| Found  | YYYY-MM-DD, and how.                   |

**Symptom.** What the user sees, or does not see.

**Example.** Link, expected result, date of the check.

**Checks.** What was examined, and the result of each check.

**Cause.** Why it occurs.

**Impact.** Who is affected, and how much.

**Workaround.** What a user can do now.

**Possible correction.** Options with their cost and risks, the recommended one first.

**References.** Code and documents.
```

| Status        | Meaning                                                                |
|---------------|------------------------------------------------------------------------|
| Open          | Not corrected. A correction is possible.                               |
| Mitigated     | A change reduces the problem; some cases remain.                       |
| Not supported | The application does not cover this case, by decision. The reason is given. |
| External      | The cause is in a site or a tool that the project does not control.    |
| Corrected     | A change corrects it.                                                  |

## 2. Summary

| Id                                                                                   | Title                                                               | Area                    | Status        |
|--------------------------------------------------------------------------------------|---------------------------------------------------------------------|-------------------------|---------------|
| [KI-1](#ki-1-promotional-art-of-the-store-home-page-is-not-found)                    | Promotional art of the Store home page is not found                 | Provider (PlayStation)  | Not supported |
| [KI-2](#ki-2-console-art-layers-are-only-in-some-regional-stores)                    | Console art layers are only in some regional Stores                 | Provider (PlayStation)  | Mitigated     |
| [KI-3](#ki-3-two-kinds-of-near-copies-cannot-be-told-apart)                          | Two kinds of near copies cannot be told apart                       | Analysis                | Open          |
| [KI-4](#ki-4-the-image-cdn-scales-the-same-preview-in-different-ways)                | The image CDN scales the same preview in different ways             | Analysis                | Mitigated     |
| [KI-5](#ki-5-the-playstation-store-blocks-an-address-that-sends-too-many-requests)   | The PlayStation Store blocks an address that sends too many requests | Provider (PlayStation) | Mitigated     |
| [KI-6](#ki-6-the-development-proxy-stopped-on-an-http2-error)                        | The development proxy stopped on an HTTP/2 error                    | Proxy                   | Mitigated     |
| [KI-7](#ki-7-some-store-pages-do-not-list-the-add-ons-of-the-game)                   | Some Store pages do not list the add-ons of the game                | Provider (PlayStation)  | External      |
| [KI-8](#ki-8-the-same-product-has-different-media-in-different-stores)               | The same product has different media in different Stores            | Provider (PlayStation)  | External      |
| [KI-9](#ki-9-the-store-of-mainland-china-sells-few-games)                            | The Store of mainland China sells few games                         | Provider (PlayStation)  | External      |
| [KI-10](#ki-10-archived-pages-are-often-incomplete)                                  | Archived pages are often incomplete                                 | Provider                | External      |
| [KI-11](#ki-11-the-notice-of-missing-kinds-of-art-can-show-for-games-that-lack-them) | The notice of missing kinds of art can show for games that lack them | Interface              | Corrected     |
| [KI-12](#ki-12-the-interface-has-few-automated-tests)                                | The interface has few automated tests                               | Tests                   | Mitigated     |
| [KI-13](#ki-13-the-development-server-keeps-old-modules-after-some-changes)          | The development server keeps old modules after some changes         | Development             | External      |
| [KI-14](#ki-14-fflate-had-a-known-vulnerability-in-unzipsync)                        | fflate had a known vulnerability in `unzipSync`                     | Dependency              | Corrected     |
| [KI-15](#ki-15-the-queue-it-room-of-my-nintendo-store-hides-the-store-tile)          | The Queue-it room of My Nintendo Store hides the store tile         | Provider (Nintendo)     | External      |
| [KI-16](#ki-16-the-same-nintendo-add-on-gets-one-section-per-region)                 | The same Nintendo add-on gets one section per region                | Provider (Nintendo)     | Open          |
| [KI-17](#ki-17-some-nintendo-stores-cannot-be-searched)                              | Some Nintendo stores cannot be searched                             | Provider (Nintendo)     | Not supported |
| [KI-18](#ki-18-the-older-art-of-a-steam-game-is-incomplete)                          | The older art of a Steam game is incomplete                         | Provider (Steam)        | External      |
| [KI-19](#ki-19-the-internet-archive-is-slow-and-limits-its-clients)                  | The Internet Archive is slow and limits its clients                 | Older art               | Mitigated     |
| [KI-20](#ki-20-archived-steam-pages-are-refused)                                     | Archived Steam pages are refused                                    | Provider (Steam)        | Not supported |
| [KI-21](#ki-21-the-steam-api-names-art-that-does-not-exist)                          | The Steam API names art that does not exist                         | Provider (Steam)        | Mitigated     |
| [KI-22](#ki-22-only-48-dlc-of-a-steam-game-are-read)                                 | Only 48 DLC of a Steam game are read                                | Provider (Steam)        | Not supported |
| [KI-23](#ki-23-some-steam-backgrounds-are-png-files-named-jpg)                       | Some Steam backgrounds are PNG files named `.jpg`                   | Export                  | External      |
| [KI-24](#ki-24-two-add-ons-with-the-same-name-make-the-zip-export-fail)              | Two add-ons with the same name make the ZIP export fail             | Export                  | Corrected     |
| [KI-25](#ki-25-an-unexpected-error-leaves-the-page-blank)                            | An unexpected error leaves the page blank                           | Interface               | Corrected     |
| [KI-26](#ki-26-the-inspection-cache-is-never-cleaned)                                | The inspection cache is never cleaned                               | Analysis                | Open          |
| [KI-27](#ki-27-the-edge-cache-of-the-worker-may-ignore-vary)                         | The edge cache of the Worker may ignore `Vary`                      | Proxy                   | Open          |
| [KI-28](#ki-28-the-worker-trusts-the-origin-header)                                  | The Worker trusts the `Origin` header                               | Proxy                   | Open          |
| [KI-29](#ki-29-continuous-integration-does-not-run-the-end-to-end-tests-or-the-coverage-thresholds) | Continuous integration does not run the end-to-end tests or the coverage thresholds | Tests | Corrected |
| [KI-30](#ki-30-the-fallback-title-is-cut-at-the-first-dash)                          | The fallback title is cut at the first dash                         | Provider                | Corrected     |

---

## 3. Issues

### KI-1: Promotional art of the Store home page is not found

| Field  | Value                                                                |
|--------|----------------------------------------------------------------------|
| Status | Not supported                                                        |
| Area   | Provider (PlayStation Store)                                         |
| Found  | 2026-11-23, by a user who found the image with another tool.         |

**Symptom.** A character artwork of Grand Theft Auto VI is missing from the result, but another
tool finds it from the same link.

**Example.** `https://store.playstation.com/es-es/product/EP1004-PPSA01547_00-GTAVISTANDARD001`
(concept `10000730`). Expected image (3840 × 3840, PNG):
`https://image.api.playstation.com/pr/bam-art/230/550/d7c264b0-17de-4403-baf7-e866d8677c1b.png`.
Checked on 2026-11-23.

**Checks.** The image is in none of these: the HTML of the product page with several user agents;
the concept page in `es-es`, `en-us` and `ja-jp`; the PlayStation.com page in five languages; the
8 GraphQL answers of the product page; the product page in a real browser, scrolled to the end. It
is on the Store home page (`/es-es/pages/latest`), as the main banner, loaded after the HTML by the
GraphQL query `getExperience` on `web.np.playstation.com`.

**Cause.** It is promotional art of the Store home page, not art of the game page. The other tool
probably reads the home page too: the other images it found belong to other games of that page.

**Impact.** Art that a campaign shows only on the home page or on collection pages is not found,
and it stays there only while the campaign runs.

**Workaround.** Open the Store home page of the region while the campaign runs and save the image.

**Possible correction.** Read the experiences of the home page and keep the images of the zones
that link to the game. Risks: a persisted query whose hash can change at any time, one more host
in the proxy, temporary art that the archive does not keep, and more requests to the Store
([KI-5](#ki-5-the-playstation-store-blocks-an-address-that-sends-too-many-requests)).

**References.** [PlayStation Store](providers.md#21-playstation-store),
`src/providers/playstation/storeGameImages.ts`.

### KI-2: Console art layers are only in some regional Stores

| Field  | Value                                                            |
|--------|------------------------------------------------------------------|
| Status | Mitigated                                                        |
| Area   | Provider (PlayStation Store)                                     |
| Found  | 2026-11-23, a Dark Souls III image that the result did not show. |

**Symptom.** The PS5 character and background layers (`HERO_CHARACTER`, `BACKGROUND_LAYER_ART`)
are missing for some games.

**Example.** `https://store.playstation.com/ja-jp/product/JP0506-CUSA07339_00-DARKSOULS3BST000`
(concept `201190`). Expected:
`https://image.api.playstation.com/vulcan/img/rnd/202010/0706/a6s2vvVy0GEnGyVgzPsF05SS.png`.

**Checks.** Concept pages, 2026-11-23:

| Game           | United States | United Kingdom | Japan | Singapore | Korea |
|----------------|---------------|----------------|-------|-----------|-------|
| Dark Souls III | No            | No             | No    | Yes       | Yes   |
| Sekiro         | No            | No             | Yes   | No        | Yes   |
| Elden Ring     | No            | Yes            | Yes   | Yes       | Yes   |
| Bloodborne     | Yes           | Yes            | Yes   | Yes       | Yes   |

**Cause.** PlayStation added the layers to some regional Stores only, and the product id does not
tell which ([KI-8](#ki-8-the-same-product-has-different-media-in-different-stores)).

**Mitigation.** When the page lacks a layer, `collectConsoleArt` reads the concept page of 5 Stores
(`en-us`, `en-gb`, `ja-jp`, `en-sg`, `ko-kr`). A game whose layers are only in another Store stays
incomplete, and the notice of missing art does not point it out
([KI-11](#ki-11-the-notice-of-missing-kinds-of-art-can-show-for-games-that-lack-them)); the search in
other languages finds them.

**References.** [Add-ons, console art and pacing](providers.md#23-add-ons-console-art-and-pacing),
`src/providers/playstation/consoleArt.ts`.

### KI-3: Two kinds of near copies cannot be told apart

| Field  | Value                                     |
|--------|-------------------------------------------|
| Status | Open                                      |
| Area   | Analysis (duplicate detection)            |
| Found  | 2026-11-23, while measuring HELLDIVERS 2. |

**Symptom.** Some pictures show as two images although they are copies, and a stricter limit would
hide regional versions.

**Example.** HELLDIVERS 2, concept `10000657`, 2026-11-23:

- Edition covers of `zh-hant-hk` and `ja-jp`: different subtitles (Chinese and Japanese).
- Background layer of `de-de` and edition cover of `ru-ru`: the same art and subtitle, exported
  twice.

**Checks.** Both pairs give 7 changed pixels in the detail comparison (128 × 128, 16 grey levels,
local contrast). At 256 × 256 the two groups overlap too.

**Cause.** A subtitle is 1 or 2 pixels high in the detail thumbnail, and two exports of one picture
differ about as much as two short subtitles in similar scripts.

**Impact.** With the limit at 7 (`DETAIL_MIN_CHANGED_PIXELS`), the second pair shows as two images.
With 8, the first pair would hide a regional version.

**Workaround.** Show hidden copies, or clear shown copies from the selection.

**Possible correction.** Compare the logo area at a higher resolution, only for the pairs in doubt,
from the cached previews. Cost: more downloads and an asynchronous step in the analysis.

**References.** [Duplicate detection](image-analysis.md#2-duplicate-detection), `src/core/utils/detail.ts`.

### KI-4: The image CDN scales the same preview in different ways

| Field  | Value                                                             |
|--------|-------------------------------------------------------------------|
| Status | Mitigated                                                         |
| Area   | Analysis                                                          |
| Found  | 2026-11-23, copies of Persona 4 Revival shown as different pictures. |

**Symptom.** Two addresses of one file showed as different pictures.

**Example.** `https://store.playstation.com/es-es/product/JP0005-PPSA23593_00-APPLICATION00000`.

**Checks.** The originals have the same size and the same first 128 KiB. Their previews (`?w=440`)
differed at one time and were equal byte for byte minutes later. Detail thumbnails of one image
made at two times differ by up to 24 changed pixels (8 with the local contrast).

**Cause.** Probable cause: nodes of the image CDN scale with slightly different filters.

**Mitigation.** The file identity (`contentHash`) groups one file without comparing pictures, and the
detail comparison uses the local contrast. Copies that are different files remain
([KI-3](#ki-3-two-kinds-of-near-copies-cannot-be-told-apart)).

**References.** `src/infrastructure/browser/fileIdentity.ts`, `src/core/utils/detail.ts`.

### KI-5: The PlayStation Store blocks an address that sends too many requests

| Field  | Value                                                    |
|--------|----------------------------------------------------------|
| Status | Mitigated                                                |
| Area   | Provider (PlayStation)                                   |
| Found  | 2026-11-22, after a search of 21 Stores with their add-ons. |

**Symptom.** `store.playstation.com` answers `403 Access Denied` for some hours.
`www.playstation.com` and `image.api.playstation.com` go on answering.

**Cause.** Bot protection of the Store, after some hundreds of requests in a short time.

**Mitigation.** The search in other languages is opt-in and warns about the cost. Large batches use
fewer parallel requests and pauses. The first refusal stops the search, keeps what was found and
shows a notice. The edge cache of the Worker answers repeated pages without asking the Store.

**Workaround.** Wait some hours. Search fewer Stores at a time.

**References.** [Add-ons, console art and pacing](providers.md#23-add-ons-console-art-and-pacing),
`src/providers/playstation/storeRequests.ts`.

### KI-6: The development proxy stopped on an HTTP/2 error

| Field  | Value                                                      |
|--------|------------------------------------------------------------|
| Status | Mitigated                                                  |
| Area   | Proxy (Vite adapter)                                       |
| Found  | 2026-11-23, the development server stopped during an analysis. |

**Symptom.** The development server stopped with `SocketError: other side closed`
(`UND_ERR_SOCKET`), emitted on a `ClientHttp2Stream`.

**Cause.** The global `fetch` of Node.js (undici) uses HTTP/2 with the PlayStation servers and emits
an error without a listener when a server closes the connection.

**Mitigation.** The Vite adapter uses an HTTP/1.1 client on `node:https` (`proxy/adapters/nodeFetch.ts`).
The original error could not be reproduced on demand, so the correction is not proved against it.
The Worker does not use this code.

**References.** [The local proxy](proxy.md#4-the-local-proxy).

### KI-7: Some Store pages do not list the add-ons of the game

| Field  | Value                  |
|--------|------------------------|
| Status | External               |
| Area   | Provider (PlayStation) |
| Found  | 2026-11-22             |

**Example.** `https://store.playstation.com/ja-jp/product/JP0005-PPSA03805_00-P5RGAME000000000`
(Persona 5 Royal, PS5) lists no add-ons; they are attached to the PS4 product.

**Workaround.** The result shows the notice `addOnsNotListed`, with a search on PlayStation.com.

### KI-8: The same product has different media in different Stores

| Field  | Value                  |
|--------|------------------------|
| Status | External               |
| Area   | Provider (PlayStation) |
| Found  | 2026-11-23             |

**Example.** Sekiro (concept `232898`): Singapore and Korea sell `HP0506-CUSA13910`, but only Korea
publishes the console art layers. Elden Ring (concept `10000333`): Singapore sells the European
product `EP0700-PPSA04609`.

**Impact.** The product id cannot tell which Store has which art: the code must read the Stores
([KI-2](#ki-2-console-art-layers-are-only-in-some-regional-stores)).

### KI-9: The Store of mainland China sells few games

| Field  | Value                  |
|--------|------------------------|
| Status | External               |
| Area   | Provider (PlayStation) |
| Found  | 2026-11-23             |

**Symptom.** For most games, `zh-hans-cn` redirects to an error page
(`/zh-hans-cn/error?conceptId=…&widgetErrorType=emptyRequiredBatarang`) without images, so the search
finds nothing there.

### KI-10: Archived pages are often incomplete

| Field  | Value      |
|--------|------------|
| Status | External   |
| Area   | Provider   |
| Found  | 2026-11-22 |

**Symptom.** The Wayback Machine does not have every page. For an add-on it gives the closest
capture, which can be from another time. Art that a page loads after the HTML is never archived.
Other stores are not read for an archived page.

### KI-11: The notice of missing kinds of art can show for games that lack them

| Field  | Value      |
|--------|------------|
| Status | Corrected  |
| Area   | Interface  |
| Found  | 2026-11-23 |

**Symptom.** "Not found on this page" could name kinds of art that no Store has for the game.

**Correction** (2026-12-03). `collectConsoleArt` returns the layers that none of its Stores has
(`absent`), and `RegionalLanguageSearch` leaves them out of `expectedImageTypes`. The notice also
goes away once every store was searched. A layer missing from the 5 Stores of the check but present
in another one is no longer pointed out.

**References.** `src/providers/playstation/consoleArt.ts`, `src/features/gallery/imageTypes.ts`.

### KI-12: The interface has few automated tests

| Field  | Value      |
|--------|------------|
| Status | Mitigated  |
| Area   | Tests      |
| Found  | 2026-11-23; updated 2026-12-12 |

**Symptom.** Unit tests cover the domain, the providers, the proxy and the pure functions of the
interface, but not the React hooks (`useImageSearch`, `useZipExport`, most of `useImageAnalysis`)
nor the browser adapters (`CanvasImageInspector`, `IndexedDbInspectionCache`, `AnchorFileSaver`,
`NavigatorClipboard`). The end-to-end tests (31 on 2026-12-12, 3 of them API tests of the proxy, run by continuous integration since
[KI-29](#ki-29-continuous-integration-does-not-run-the-end-to-end-tests-or-the-coverage-thresholds))
drive the whole interface, but only with the Steam provider.

**Possible correction.** End-to-end scenarios with fake PlayStation and Nintendo pages (the parsers
already have fixtures), and for the panels of other languages and older art.

**References.** [Tests](development.md#5-tests).

### KI-13: The development server keeps old modules after some changes

| Field  | Value        |
|--------|--------------|
| Status | External     |
| Area   | Development  |
| Found  | 2026-11-22   |

**Symptom.** After some edits the page fails with errors such as
`ReferenceError: Collapsible is not defined`, although the code is correct and `tsc` passes.

**Workaround.** Restart the development server.

### KI-14: fflate had a known vulnerability in `unzipSync`

| Field  | Value       |
|--------|-------------|
| Status | Corrected   |
| Area   | Dependency  |
| Found  | 2026-11-22  |

**Correction.** fflate 0.8.4; `npm audit` reports no vulnerability (2026-12-12). The application never
used `unzipSync`: only the test of `FflateArchiveWriter` does, with data it makes.

### KI-15: The Queue-it room of My Nintendo Store hides the store tile

| Field  | Value                                      |
|--------|--------------------------------------------|
| Status | External                                   |
| Area   | Provider (My Nintendo Store, Europe)       |
| Found  | 2026-11-28, while adding the Nintendo providers. |

**Symptom.** For some links of `store.nintendo.com` the square store tile (2000 × 2000) is missing.
The rest of the art is found.

**Cause.** At busy times the store answers with a Queue-it waiting room on `queue-noe.nintendo.com`.
The proxy refuses that host, so the product data of the page is not read.

**Mitigation.** The provider takes the nsuid from the link and goes on with the European search API
and the eShop.

**Workaround.** Search again later, or paste the game page of `www.nintendo.com`.

**References.** [My Nintendo Store](providers.md#32-my-nintendo-store).

### KI-16: The same Nintendo add-on gets one section per region

| Field  | Value                                         |
|--------|-----------------------------------------------|
| Status | Open                                          |
| Area   | Provider (Nintendo, other languages)          |
| Found  | 2026-11-28, while adding the regional search. |

**Symptom.** After a search in other languages with add-ons, one add-on can show in several
sections, one per region.

**Cause.** The nsuid of an add-on is different in each region, and add-on pages give no shared id.
Sections are grouped by nsuid.

**Impact.** More sections than add-ons. Identical pictures are still hidden as copies.

**Possible correction.** Group add-ons by the SHA-256 name of their eShop hero banner, which is the
same on every CDN. Risk: an add-on with a localized banner stays apart.

**References.** [Art in other languages](providers.md#5-art-in-other-languages),
`src/providers/nintendo/regionalImages.ts`.

### KI-17: Some Nintendo stores cannot be searched

| Field  | Value                                         |
|--------|-----------------------------------------------|
| Status | Not supported                                 |
| Area   | Provider (Nintendo, other languages)          |
| Found  | 2026-11-28, while adding the regional search. |

**Symptom.** Korea, Taiwan and Singapore are not offered. For some pages no store is offered.

**Cause.** `ec.nintendo.com/apps/<application id>/<COUNTRY>` gives a list of games for Korea and a
page without the product for Taiwan and Singapore. Without an application id (from the page or the
European search API) there is no route to the other stores.

**References.** [Art in other languages](providers.md#5-art-in-other-languages).

### KI-18: The older art of a Steam game is incomplete

| Field  | Value                                        |
|--------|----------------------------------------------|
| Status | External                                     |
| Area   | Provider (Steam, older art)                  |
| Found  | 2026-12-03, while adding the Steam provider. |

**Symptom.** **Search older art** finds some earlier versions, not all.

**Example.** Cyberpunk 2077 (`store.steampowered.com/app/1091500/`), 2026-12-03: the active seasonal
art is number 9; `header_alt_assets_<n>.jpg` exists for 1, 2, 5 and 6 only. The Wayback Machine has
4 versions of `header.jpg` on `steamcdn-a.akamaihd.net` (2019 to 2023).

**Checks.** Current art lives in hash folders whose names cannot be guessed and that no public API
lists. `GetItems` gives the current art and the usual art behind seasonal art, never older versions.
Third-party histories of Steam art forbid scraping or block automated clients: the application does
not use them.

**Cause.** Valve replaced unhashed files in place for years, and the archive has only the versions
that someone captured.

**Impact.** Older art is a best effort: what is found is real, but the list is not complete.

**References.** [Older art on Steam](providers.md#61-steam), `src/providers/steam/olderArt.ts`.

### KI-19: The Internet Archive is slow and limits its clients

| Field  | Value                                        |
|--------|----------------------------------------------|
| Status | Mitigated                                    |
| Area   | Older art, Wayback Machine                   |
| Found  | 2026-12-03, while adding the Steam provider. |

**Symptom.** **Search older art** takes minutes. Some archived previews fail ("Preview unavailable").

**Checks.** On 2026-12-03 one CDX query took 12 to 40 seconds; after about 25 queries in a row the
CDX server sent empty bodies; later it answered 503 to every query for half an hour, while the
sparkline and the raw snapshots answered in 1 or 2 seconds.

**Cause.** The Wayback Machine is slow under load and limits the requests of each address.

**Mitigation.** Each source is tried again for about 7 minutes, and the panel shows the wait. Sources
that still fail are reported, and **Search what is missing** reads only those. Steam falls back to
archived pages when a list of captures does not answer. The whole application keeps one pace for
the archive (2 requests at a time, 3 s between starts, a minute of pause after a refusal), and the
analysis downloads each archived image once. Images appear as they are found.

**Impact.** Only when the user asks for older art. On PlayStation and Nintendo every store shown
adds its archived pages, read one store after the other, so a search over many stores takes several
times longer.

**Workaround.** Wait, or **Stop and keep what was found** and search again later.

**References.** [The Internet Archive](providers.md#64-the-internet-archive),
`src/core/services/archiveRequests.ts`, `src/infrastructure/http/hostThrottle.ts`.

### KI-20: Archived Steam pages are refused

| Field  | Value                                        |
|--------|----------------------------------------------|
| Status | Not supported                                |
| Area   | Provider (Steam)                             |
| Found  | 2026-12-03, while adding the Steam provider. |

**Symptom.** A Wayback Machine link of a Steam page gives "This store.steampowered.com page isn’t a
game page".

**Cause.** The provider reads the Steam API, which has no past. The archived HTML would not help
either: its image addresses are mostly files replaced in place, which now give the current art.

**Workaround.** Use the current link and **Search older art**.

**Possible correction.** Read the archived page and take each image from the archive at the time of
the snapshot. It needs the HTML of the page, which the provider avoids by design.

**References.** [Wayback Machine links](providers.md#7-wayback-machine-links).

### KI-21: The Steam API names art that does not exist

| Field  | Value                                              |
|--------|----------------------------------------------------|
| Status | Mitigated                                          |
| Area   | Provider (Steam)                                   |
| Found  | 2026-12-03, while checking the provider in the browser. |

**Symptom.** A DLC showed a portrait cover with "Preview unavailable".

**Example.** `GetItems` for app 1495710, 2026-12-03: `library_capsule` is `portrait.png`, which
returns 404; `header_2x` equals `header`.

**Cause.** Older items keep default names for art that was never uploaded.

**Mitigation.** The provider skips `portrait.png` (`PLACEHOLDER_FILES`) and uses a `_2x` file only when
it differs from the normal one. Another default name would show as an unavailable preview.

**References.** `src/providers/steam/storeApi.ts`.

### KI-22: Only 48 DLC of a Steam game are read

| Field  | Value                                        |
|--------|----------------------------------------------|
| Status | Not supported                                |
| Area   | Provider (Steam)                             |
| Found  | 2026-12-03, while adding the Steam provider. |

**Symptom.** Games with many DLC show 48 DLC sections at most.

**Example.** Euro Truck Simulator 2 (app 227300) lists 108 DLC (2026-12-03). The fallback
`GetDLCForAppsSolr` lists 20.

**Cause.** A limit of the application (`MAX_STEAM_DLC`, as on PlayStation): each DLC adds about ten
images to analyse.

**Workaround.** Open the store page of the DLC itself: each DLC has its own link.

**References.** `src/providers/steam/SteamStoreProvider.ts`.

### KI-23: Some Steam backgrounds are PNG files named `.jpg`

| Field  | Value                                |
|--------|--------------------------------------|
| Status | External                             |
| Area   | Provider (Steam), export             |
| Found  | 2026-12-03, while checking the CDN.  |

**Symptom.** A background saved as `artwork-background-02.jpg` is a PNG file.

**Example.** `…/steam/apps/1091500/644eb087007768417a847e52c38eeaf34b57fd12/page_bg_raw.jpg`
(2026-12-03) is served as `image/jpeg` but holds PNG data.

**Cause.** The CDN sends the type of the file name, and the export takes the extension from the
`Content-Type`.

**Impact.** Most image viewers open the file anyway.

**Possible correction.** Read the signature of every downloaded file (`extensionFromSignature`), not
only of `application/octet-stream` ones.

**References.** [File names and the ZIP file](image-analysis.md#4-file-names-and-the-zip-file).

### KI-24: Two add-ons with the same name make the ZIP export fail

| Field  | Value                                             |
|--------|---------------------------------------------------|
| Status | Corrected                                         |
| Area   | Export                                            |
| Found  | 2026-12-12, during a review of the code.          |

**Symptom.** **Download ZIP** fails as a whole when the selection holds images of two different
add-ons with the same name.

**Checks.** A script gave two square covers of the add-ons `dlc:1` and `dlc:2`, both named
"Season Pass", to `CategoryFolderNamingStrategy` and `ZipExportService` with `FflateArchiveWriter`.
Both got the path `dlc/Season Pass/cover-square-01.jpg`, and the export failed with
`Duplicate archive entry`.

**Cause.** Stems are numbered per add-on id, but the folder is the add-on name
(`archivePath`), and the archive writer refuses a second entry with the same path.

**Impact.** Any game whose store lists two add-ons with the same name (editions of one pack for
two platforms, packs sold in several stores after a search in other languages). The error is not
reported as `exportFailed`: the user sees a generic error.

**Correction** (2026-12-12). `FileNamingStrategy.archiveLayout` places all the images of one archive
at once: an add-on whose folder is already taken by another add-on, compared without case, gets
`<name> (2)`, `(3)`… in display order. Tests of the naming strategy and of the export cover it.

**References.** `src/core/naming/CategoryFolderNamingStrategy.ts`,
`src/infrastructure/archive/FflateArchiveWriter.ts`.

### KI-25: An unexpected error leaves the page blank

| Field  | Value                                    |
|--------|------------------------------------------|
| Status | Corrected                                |
| Area   | Interface                                |
| Found  | 2026-12-12, during a review of the code. |

**Symptom.** An exception while React renders, or a failure to load the catalogue of the default
language, leaves an empty page (or the loading state) without a message.

**Cause.** The application has no error boundary. `loadCatalogue` falls back to `en-GB` when another
catalogue fails, but when `en-GB` itself fails the promise is rejected and nothing renders.

**Impact.** Rare (a bug, or a network failure while loading a chunk), but then the page gives no
way out but a reload.

**Correction** (2026-12-12). `FatalErrorBoundary` wraps the whole interface and shows a short message
with a button that reloads the page. Its texts (`fatalErrorTexts`) are in the 9 languages but out
of the catalogues, so they work when a catalogue cannot be loaded. `I18nProvider` throws the error
of the first catalogue while it renders, so the boundary shows it; a failed language switch keeps
the language on screen. An end-to-end test blocks the catalogues and checks the page.

**References.** `src/app/FatalErrorBoundary.tsx`, `src/i18n/I18nProvider.tsx`, `e2e/errors.spec.ts`.

### KI-26: The inspection cache is never cleaned

| Field  | Value                                    |
|--------|------------------------------------------|
| Status | Open                                     |
| Area   | Analysis                                 |
| Found  | 2026-12-12, during a review of the code. |

**Symptom.** The IndexedDB database `game-art-downloader` only grows.

**Cause.** `IndexedDbInspectionCache` ignores entries older than 30 days but never deletes them, and
entries of a former `INSPECTION_VERSION` are never read again. Each entry holds a detail thumbnail
(a few KiB). The memory copy of the cache also grows for the life of the page.

**Impact.** A few MiB after hundreds of searches. The browser can evict the data under storage
pressure.

**Possible correction.** On start, delete the expired entries with a cursor over an index of
`savedAt`, at a quiet moment; limit the memory copy.

**References.** `src/infrastructure/browser/IndexedDbInspectionCache.ts`.

### KI-27: The edge cache of the Worker may ignore `Vary`

| Field  | Value                                    |
|--------|------------------------------------------|
| Status | Open (to be checked)                     |
| Area   | Proxy (Cloudflare Worker)                |
| Found  | 2026-12-12, during a review of the code. |

**Symptom.** Not observed. Possible: a page cached for one interface language served to another,
or an answer cached for one allowed origin served to another.

**Cause.** Probable cause, not checked: the Worker relies on `Vary: Origin` and, for text, on
`Vary: Accept-Language` to keep the cached copies apart, and the cache of Cloudflare does not honour
every `Vary` value.

**Impact.** Only with Workers Caching on. The store pages of the supported providers usually carry
their language in the address, which limits the effect.

**Possible correction.** Check it with two requests that differ only in `Accept-Language`. If the
cache mixes them, put the values that matter into the cache key, or leave text answers out of the
edge cache.

**References.** [The Cloudflare Worker](proxy.md#5-the-cloudflare-worker),
`proxy/adapters/cloudflareWorker.ts`.

### KI-28: The Worker trusts the `Origin` header

| Field  | Value                                    |
|--------|------------------------------------------|
| Status | Open                                     |
| Area   | Proxy (Cloudflare Worker)                |
| Found  | 2026-12-12, during a review of the code. |

**Symptom.** Any client outside a browser can use a deployed Worker by sending an allowed `Origin`.

**Cause.** `ALLOWED_ORIGINS` keeps other websites from using the Worker from a browser; it is not
authentication.

**Impact.** The host policy still limits the Worker to the hosts of the providers, `https`, port 443,
`GET` and `HEAD`. An abuser can only fetch store pages and pictures, at the cost of the account that
runs the Worker, and can make the stores block the address of the Worker.

**Possible correction.** A rate limit of Cloudflare on the route of the Worker, per client address.

**References.** [Security rules](proxy.md#3-security-rules), [security policy](../SECURITY.md).

### KI-29: Continuous integration does not run the end-to-end tests or the coverage thresholds

| Field  | Value                                    |
|--------|------------------------------------------|
| Status | Corrected                                |
| Area   | Tests                                    |
| Found  | 2026-12-12, during a review of the code. |

**Symptom.** A pull request can break the interface, or lower the coverage below its thresholds,
with a green check.

**Cause.** `.github/workflows/ci.yml` runs `npm test`, not `npm run test:coverage` nor
`npm run test:e2e`. The deployment workflow runs neither.

**Correction** (2026-12-12). The `check` job runs `npm run test:coverage`, which fails below the
thresholds, and a second job, `e2e`, installs Chromium and runs `npm run test:e2e`. The Playwright
report is kept for 7 days when it fails.

**References.** [Checks](development.md#4-checks), `playwright.config.ts`.

### KI-30: The fallback title is cut at the first dash

| Field  | Value                                    |
|--------|------------------------------------------|
| Status | Corrected                                |
| Area   | Provider                                 |
| Found  | 2026-12-12, during a review of the code. |

**Symptom.** A game whose title contains " - " can get a shorter title, and so a shorter ZIP file
name, when its page has no structured title.

**Cause.** `stripTitleSuffix` removes everything after the first " | " and then after the first " - ",
to drop the site suffix of a `<title>`.

**Impact.** Only for pages without JSON-LD or product data, where the title is the fallback.

**Correction** (2026-12-12). After the first ` | `, `stripTitleSuffix` removes only the last ` - ` parts
that name the site or a platform (`PS5 Games`, `Nintendo Store`, `Juegos de PS4`…). A game whose
own subtitle names a platform after a dash still loses it.

**References.** `src/providers/shared/titles.ts`.
