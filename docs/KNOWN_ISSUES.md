# Game Art Downloader — Known Issues

This document records the current problems of the project: art that the application cannot
find, results that are wrong, and limits of the sites and tools that it uses. For the design of
the application, see the [technical documentation](TECHNICAL.md).

## Contents

1. [How to document an issue](#1-how-to-document-an-issue)
2. [Summary](#2-summary)
3. [Issues](#3-issues)

---

## 1. How to document an issue

Document a problem here when a user or a developer finds it and it is not corrected in the same
change. Remove it, or set its status to **Corrected**, when a change corrects it.

### 1.1 Rules

- Write in English. Use short sentences and the present tense.
- Write facts, not guesses. If a cause is not confirmed, write "Probable cause" and give the
  evidence for it.
- Give the exact URLs, product ids and concept ids, so that anyone can repeat the checks. Pages
  and art change: write the date of each check.
- Write what was checked and gave no result, too. It prevents the same work again.
- Do not copy art or long text from the sites. Give the URL of the image instead.
- Do not add personal data, tokens or cookies, also not in example URLs.
- Add the issue to the [summary](#2-summary) table.

### 1.2 Fields of an issue

Give each issue the next free id (`KI-<number>`) and these fields:

| Field               | Content                                                                                   |
|---------------------|-------------------------------------------------------------------------------------------|
| Status              | One of the values of [1.3](#13-status-values).                                            |
| Area                | The part of the application: provider, analysis, interface, proxy, development…           |
| Found               | Date (YYYY-MM-DD) and how the problem was found.                                          |
| Symptom             | What the user sees, or does not see.                                                      |
| Example             | The link of the page, the expected image and the date of the check.                       |
| Checks              | What was examined, and the result of each check.                                          |
| Cause               | Why it occurs. Write "Probable cause" if it is not confirmed.                             |
| Impact              | Who is affected and how much: one game, a type of art, all the users…                     |
| Workaround          | What a user can do now, if anything.                                                      |
| Possible correction | Options, with their cost and risks. Write the recommended option first.                   |
| References          | Related code, sections of the technical description, other issues.                        |

Template:

```markdown
### KI-<number>: <short title>

| Field               | Value |
|---------------------|-------|
| Status              |       |
| Area                |       |
| Found               |       |

**Symptom.** …

**Example.** …

**Checks.** …

**Cause.** …

**Impact.** …

**Workaround.** …

**Possible correction.** …

**References.** …
```

### 1.3 Status values

| Status       | Meaning                                                                          |
|--------------|----------------------------------------------------------------------------------|
| Open         | Not corrected. A correction is possible.                                         |
| Mitigated    | A change reduces the problem, but some cases remain.                             |
| Not supported | The application does not cover this case, by decision. The reason is given.    |
| External     | The cause is in a site or a tool that the project does not control.             |
| Corrected    | A change corrects it. Keep the entry for one release, then remove it.           |

---

## 2. Summary

| Id    | Title                                                                  | Status        | Area        |
|-------|------------------------------------------------------------------------|---------------|-------------|
| KI-1  | Promotional art of the Store home page is not found (GTA VI)           | Not supported | Provider    |
| KI-2  | Console art layers are only in some regional Stores                    | Mitigated     | Provider    |
| KI-3  | Two kinds of near copies cannot be told apart                          | Open          | Analysis    |
| KI-4  | The image CDN scales the same preview in different ways                | Mitigated     | Analysis    |
| KI-5  | The Store blocks an address that sends too many requests               | Mitigated     | Provider    |
| KI-6  | The development proxy stopped on an HTTP/2 error                       | Mitigated     | Proxy       |
| KI-7  | Some Store pages do not list the add-ons of the game                   | External      | Provider    |
| KI-8  | The same product has different media in different Stores              | External      | Provider    |
| KI-9  | The Store of mainland China sells few games                            | External      | Provider    |
| KI-10 | Archived pages are often incomplete                                    | External      | Provider    |
| KI-11 | The notice of missing kinds of art can show for games that lack them   | Corrected     | Interface   |
| KI-12 | The interface has no automated tests                                   | Open          | Tests       |
| KI-13 | The development server keeps old modules after some changes           | External      | Development |
| KI-14 | fflate has a known vulnerability in `unzipSync`                        | External      | Dependency  |
| KI-15 | The Queue-it room of My Nintendo Store hides the store tile            | External      | Provider    |
| KI-16 | The same Nintendo add-on gets one section per region                   | Open          | Provider    |
| KI-17 | Some Nintendo stores cannot be searched                                | Not supported | Provider    |

---

## 3. Issues

### KI-1: Promotional art of the Store home page is not found (GTA VI)

| Field  | Value                                                                    |
|--------|--------------------------------------------------------------------------|
| Status | Not supported                                                            |
| Area   | Provider (PlayStation Store)                                             |
| Found  | 2026-11-23, by a user who found the image with the tool extract.pics.     |

**Symptom.** A character artwork of Grand Theft Auto VI does not show in the result, but other
tools find it.

**Example.** Page:
`https://store.playstation.com/es-es/product/EP1004-PPSA01547_00-GTAVISTANDARD001` (concept
`10000730`). Expected image (3840 × 3840, PNG, two characters, no text):
`https://image.api.playstation.com/pr/bam-art/230/550/d7c264b0-17de-4403-baf7-e866d8677c1b.png`.
Checked on 2026-11-23.

**Checks.**

| Check                                                                                       | Result                                         |
|---------------------------------------------------------------------------------------------|------------------------------------------------|
| HTML of the product page (487 `vulcan/ap` and 18 `grc/images` URLs)                         | No `pr/bam-art` URL, no id `d7c264b0`          |
| Same page with other user agents (Chrome, Googlebot, headless Chrome, iPhone, curl)         | Same HTML (same size), image not present       |
| Concept page `10000730` in `es-es`, `en-us` and `ja-jp`; product page in `en-us`            | Not present                                    |
| PlayStation.com page of the game in `es-es`, `en-us`, `en-gb`, `fr-fr` and `de-de`          | Not present                                    |
| Product page in a real browser, desktop and mobile, scrolled to the end                     | The image is not downloaded                     |
| The 8 GraphQL responses of the product page (media carousel, editions, upsell, reviews…)    | Not present                                    |
| extract.pics with the same link                                                             | Found, with 15 other `pr/bam-art` images of other games (NBA 2K, Shrek, Metro…) |
| Store home page `https://store.playstation.com/es-es/pages/latest` in a real browser       | Found: main banner (`ems-sdk-blueprint-hero#primaryArt`) |

**Cause.** The image is promotional art of the Store home page, not art of the game page. The
home page loads its banners after the HTML, with the GraphQL query `getExperience` (variables
`{"clientId": "b6de8d4d-bf9b-11ee-ad2a-aea73dc1ea43", "alias": "latest"}`) on
`web.np.playstation.com`. In the response, the image is an `EMSImageComponent`
(`telemetryData.interactAction`: `CODENAME_MASTER_CHEF_-_2026-11-18_-_HERO_CHARACTER`). The same
zone links to the product `EP1004-PPSA01547_00-GTAVISTANDARD001`. Probable cause of the result of
extract.pics: its browser ends on the home page or also reads it; the other images that it
found are on the home page, not on the game page.

**Impact.** Art that a campaign shows only on the home page, or on other Store collection pages,
is not found. The art stays there only while the campaign runs.

**Workaround.** Open the Store home page of the region while the campaign runs, and save the
image from the browser or with extract.pics.

**Possible correction.**

1. Read the experiences of the Store home page (`getExperience`, alias `latest`, and maybe other
   collection pages) and keep the `EMSImageComponent` images of the zones that link to the
   product or the concept of the game. Risks: the query is a persisted query identified by a
   hash that PlayStation can change at any time; the proxy must allow
   `web.np.playstation.com`; the art is temporary and the Wayback Machine does not keep these
   responses; more requests to the Store ([KI-5](#ki-5-the-store-blocks-an-address-that-sends-too-many-requests)).
2. Do nothing, and say in the documentation that promotional art is not supported (current
   state).

**References.** [7.2 PlayStation Store](TECHNICAL.md#72-playstation-store),
`src/providers/playstation/storeGameImages.ts`.

### KI-2: Console art layers are only in some regional Stores

| Field  | Value                                                                 |
|--------|-----------------------------------------------------------------------|
| Status | Mitigated                                                             |
| Area   | Provider (PlayStation Store)                                          |
| Found  | 2026-11-23, image of Dark Souls III that the result did not show.      |

**Symptom.** The character and background layers of the PS5 (roles `HERO_CHARACTER` and
`BACKGROUND_LAYER_ART`) are missing for some games.

**Example.** `https://store.playstation.com/ja-jp/product/JP0506-CUSA07339_00-DARKSOULS3BST000`
(concept `201190`). Expected image:
`https://image.api.playstation.com/vulcan/img/rnd/202010/0706/a6s2vvVy0GEnGyVgzPsF05SS.png`.

**Checks.** Concept pages of the regional Stores, 2026-11-23:

| Game           | United States | United Kingdom | Japan | Singapore | Korea |
|----------------|---------------|----------------|-------|-----------|-------|
| Dark Souls III | No            | No             | No    | Yes       | Yes   |
| Sekiro         | No            | No             | Yes   | No        | Yes   |
| Elden Ring     | No            | Yes            | Yes   | Yes       | Yes   |
| Bloodborne     | Yes           | Yes            | Yes   | Yes       | Yes   |

For Dark Souls III, all the Stores of Asia (Hong Kong, Taiwan, Singapore, Thailand, Korea) have
the layers; America, Europe and Japan do not. The legacy Chihiro API
(`/store/api/chihiro/00_09_000/container/JP/ja/999/<product id>`) does not have them either.

**Cause.** PlayStation added the layers for the PS5 to some regional Stores only. The product id
does not tell which Stores have them (see [KI-8](#ki-8-the-same-product-has-different-media-in-different-stores)).

**Impact.** Before the mitigation, the layers of these games were missing unless the user
searched the right Store by chance.

**Mitigation.** `collectConsoleArt` reads the concept page of 5 Stores (`en-us`, `en-gb`,
`ja-jp`, `en-sg`, `ko-kr`) when the page lacks a layer. Remaining risk: a game whose layers are
only in another Store is still incomplete, and since [KI-11](#ki-11-the-notice-of-missing-kinds-of-art-can-show-for-games-that-lack-them)
the notice of missing kinds of art does not point it out. The search in other regions finds it.

**References.** [7.4 PlayStation add-ons, console art and request pacing](TECHNICAL.md#74-playstation-add-ons-console-art-and-request-pacing),
`src/providers/playstation/consoleArt.ts`.

### KI-3: Two kinds of near copies cannot be told apart

| Field  | Value                         |
|--------|-------------------------------|
| Status | Open                          |
| Area   | Analysis (duplicate detection) |
| Found  | 2026-11-23, while measuring HELLDIVERS 2. |

**Symptom.** Some pictures show as two images when they are copies, or would hide each other
with a different limit.

**Example.** HELLDIVERS 2, concept `10000657`, 2026-11-23:

- Edition cover of `zh-hant-hk` and of `ja-jp`: different subtitles (Chinese and Japanese).
- Background layer of `de-de` and edition cover of `ru-ru`: the same art and the same subtitle
  ("DEVOID OF LIBERTY"), exported as two different files.

**Checks.** Both pairs give 7 changed pixels in the detail comparison (128 × 128, 16 grey
levels, local contrast applied). At 256 pixels the two groups also overlap (copies up to 50,
subtitle variants from 32).

**Cause.** The subtitles are 1 to 2 pixels high in the detail thumbnail, and two exports of one
picture differ about as much as two short subtitles in similar scripts.

**Impact.** With the limit 7, the second pair shows as two images (a copy is not hidden). With a
limit of 8, the first pair would hide a regional version.

**Workaround.** Hidden copies can be shown; shown copies can be cleared from the selection.

**Possible correction.** Compare the area of the logo at a higher resolution, only for the pairs
in doubt (on demand, from the cached previews). Cost: more downloads and an asynchronous step in
the analysis.

**References.** [8 Duplicate detection](TECHNICAL.md#8-duplicate-detection), `src/core/utils/detail.ts`.

### KI-4: The image CDN scales the same preview in different ways

| Field  | Value                                     |
|--------|-------------------------------------------|
| Status | Mitigated                                 |
| Area   | Analysis                                  |
| Found  | 2026-11-23, copies of Persona 4 Revival shown as different pictures. |

**Symptom.** Two URLs of one file showed as different pictures.

**Example.** `https://store.playstation.com/es-es/product/JP0005-PPSA23593_00-APPLICATION00000`:
wide covers 1 and 3, wide cover 2 and edition cover 1, portrait covers 1 and 2.

**Checks.** The originals have the same size and the same first 128 KiB. Their previews
(`?w=440`) were different at one time and byte for byte equal some minutes later. The detail
thumbnails of the same image, made at two times, differ by up to 24 changed pixels (8 with the
local contrast).

**Cause.** Probable cause: different nodes of the image CDN scale with slightly different
filters (sharpness).

**Mitigation.** The file identity (`contentHash`) groups the same file without looking at the
pictures, and the detail comparison uses the local contrast. Remaining risk: copies that are
different files ([KI-3](#ki-3-two-kinds-of-near-copies-cannot-be-told-apart)).

**References.** `src/infrastructure/browser/fileIdentity.ts`, `src/core/utils/detail.ts`.

### KI-5: The Store blocks an address that sends too many requests

| Field  | Value                                              |
|--------|----------------------------------------------------|
| Status | Mitigated                                          |
| Area   | Provider                                           |
| Found  | 2026-11-22, after a search of 21 Stores with their add-ons. |

**Symptom.** `store.playstation.com` answers `403 Access Denied` for some hours.
`www.playstation.com` and `image.api.playstation.com` continue to answer.

**Cause.** Bot protection of the Store, after some hundreds of requests in a short time.

**Mitigation.** The search in other regions is opt-in. Large batches use fewer parallel requests
and a pause ([7.4](TECHNICAL.md#74-playstation-add-ons-console-art-and-request-pacing)). The first refusal stops the
search, keeps what was found and shows a notice.

**Workaround.** Wait some hours. Search fewer Stores at a time.

### KI-6: The development proxy stopped on an HTTP/2 error

| Field  | Value                                              |
|--------|----------------------------------------------------|
| Status | Mitigated                                          |
| Area   | Proxy (Vite adapter)                               |
| Found  | 2026-11-23, the development server stopped during an analysis. |

**Symptom.** The development server stopped with `SocketError: other side closed`
(`UND_ERR_SOCKET`), emitted on a `ClientHttp2Stream`.

**Cause.** The global `fetch` of Node.js 26 (undici) uses HTTP/2 with the PlayStation servers and
emits an error that has no listener when a server closes the connection.

**Mitigation.** The Vite adapter uses an HTTP/1.1 client on `node:https`
(`proxy/adapters/nodeFetch.ts`). The original error could not be reproduced on demand (a test
with 72 cancelled partial downloads and 200 s of idle connection did not stop the old client),
so the correction is not proved against it. The Cloudflare Worker does not use this code.

### KI-7: Some Store pages do not list the add-ons of the game

| Field  | Value     |
|--------|-----------|
| Status | External  |
| Area   | Provider  |
| Found  | 2026-11-22 |

**Example.** `https://store.playstation.com/ja-jp/product/JP0005-PPSA03805_00-P5RGAME000000000`
(Persona 5 Royal, PS5) lists no add-ons; they are attached to the PS4 product.

**Workaround.** The result shows the notice `addOnsNotListed` with a link to a search on
PlayStation.com.

### KI-8: The same product has different media in different Stores

| Field  | Value     |
|--------|-----------|
| Status | External  |
| Area   | Provider  |
| Found  | 2026-11-23 |

**Example.** Sekiro (concept `232898`): Singapore and Korea sell `HP0506-CUSA13910`, but only
Korea publishes the console art layers. Elden Ring (concept `10000333`): Singapore sells the
European product `EP0700-PPSA04609`.

**Impact.** The product id cannot tell which Store has which art. Code must read the Stores
themselves ([KI-2](#ki-2-console-art-layers-are-only-in-some-regional-stores)).

### KI-9: The Store of mainland China sells few games

| Field  | Value     |
|--------|-----------|
| Status | External  |
| Area   | Provider  |
| Found  | 2026-11-23 |

**Symptom.** For most games, `zh-hans-cn` redirects to an error page
(`/zh-hans-cn/error?conceptId=…&widgetErrorType=emptyRequiredBatarang`). The error page has no
images, so the search simply finds nothing there.

### KI-10: Archived pages are often incomplete

| Field  | Value     |
|--------|-----------|
| Status | External  |
| Area   | Provider  |
| Found  | 2026-11-22 |

**Symptom.** The Wayback Machine does not have a capture of every page. For the add-ons it gives
the closest capture, which can be from another time. The art that a page loads after the HTML
is never archived. Other regional Stores are not read for an archived page.

### KI-11: The notice of missing kinds of art can show for games that lack them

| Field  | Value      |
|--------|------------|
| Status | Corrected  |
| Area   | Interface  |
| Found  | 2026-11-23 |

**Symptom.** The notice "Not found on this page" can name kinds of art that no Store has for the
game (for example older games without console art layers).

**Cause.** The list of expected kinds (`EXPECTED_IMAGE_TYPES`) was the same for every game.

**Correction** (2026-12-03). `collectConsoleArt` returns the layers that none of its Stores has
(`absent`), and `RegionalLanguageSearch` leaves them out of its `expectedImageTypes`. The notice
also goes away once every store of the search in other regions was searched. Remaining case: a
layer missing from the 5 Stores of the check but present in another one is no longer pointed out.

**References.** `src/providers/playstation/consoleArt.ts`, `src/features/gallery/imageTypes.ts`.

### KI-12: The interface has no automated tests

| Field  | Value  |
|--------|--------|
| Status | Open   |
| Area   | Tests  |
| Found  | 2026-11-23 |

**Symptom.** The tests cover the domain, the providers, the proxy and the pure functions of the
interface (reducers, labels, sections). React components are checked by hand in a browser, and
the README screenshots are taken with `scripts/capture-readme-screenshots.mjs`.

**Possible correction.** Add component tests (for example with Testing Library) for the panel of
other languages, the gallery and the export bar.

### KI-13: The development server keeps old modules after some changes

| Field  | Value        |
|--------|--------------|
| Status | External     |
| Area   | Development  |
| Found  | 2026-11-22   |

**Symptom.** After some edits, the page fails with errors such as
`ReferenceError: Collapsible is not defined`, although the code is correct and `tsc` passes.

**Workaround.** Stop and start the development server.

### KI-14: fflate has a known vulnerability in `unzipSync`

| Field  | Value       |
|--------|-------------|
| Status | External    |
| Area   | Dependency  |
| Found  | 2026-11-22  |

**Impact.** None in the application: it uses only `Zip` and `ZipPassThrough`. Only the test
`FflateArchiveWriter.test.ts` uses `unzipSync`, with data that the test makes. Update fflate
when a correction is available.

### KI-15: The Queue-it room of My Nintendo Store hides the store tile

| Field  | Value                                      |
|--------|--------------------------------------------|
| Status | External                                   |
| Area   | Provider (My Nintendo Store, Europe)       |
| Found  | 2026-11-28, while adding the Nintendo providers. |

**Symptom.** For some links of `store.nintendo.com`, the square store tile (2000 × 2000) is
missing. The rest of the art is found.

**Cause.** At busy times the store answers with a Queue-it waiting room on
`queue-noe.nintendo.com` instead of the product page. The proxy refuses that host, so the
product data of the page is not read.

**Mitigation.** The provider takes the nsuid from the URL and continues with the European search
API and the eShop, which give the main art and the screenshots.

**Workaround.** Search again later, or paste the game page of `www.nintendo.com` instead.

**References.** [7.5 Nintendo](TECHNICAL.md#75-nintendo),
`src/providers/nintendo/MyNintendoStoreProvider.ts`.

### KI-16: The same Nintendo add-on gets one section per region

| Field  | Value                                    |
|--------|------------------------------------------|
| Status | Open                                     |
| Area   | Provider (Nintendo, search in other regions) |
| Found  | 2026-11-28, while adding the regional search. |

**Symptom.** After a search in other regions with add-ons, one add-on can show in several
sections, one for each region where it was found.

**Cause.** The nsuid of an add-on is different in each region and cannot be derived, and the add-on
pages give no shared id (such as the application id of the game). Sections are grouped by
nsuid.

**Impact.** More sections than add-ons. Identical pictures are still hidden as copies.

**Workaround.** Use the index, or uncheck the regions whose add-ons are not needed.

**Possible correction.** Group add-ons of different regions by the eShop SHA-256 name of their
hero banner, which is the same on every CDN. Risk: an add-on whose banner is localised stays
separate.

**References.** [7.7 Search in other regions](TECHNICAL.md#77-search-in-other-regions),
`src/providers/nintendo/regionalImages.ts`.

### KI-17: Some Nintendo stores cannot be searched

| Field  | Value                                      |
|--------|--------------------------------------------|
| Status | Not supported                              |
| Area   | Provider (Nintendo, search in other regions) |
| Found  | 2026-11-28, while adding the regional search. |

**Symptom.** The search in other regions does not offer Korea, Taiwan or Singapore. For some
pages it is not offered at all.

**Cause.** The search goes from the application id to each store
(`ec.nintendo.com/apps/<application id>/<COUNTRY>`). For Korea this address gives a list of
games, and for Taiwan and Singapore a page without the product. When neither the page nor the
European search API gives the application id, there is no route to the other stores.

**Impact.** Art published only in these stores is not found.

**References.** [7.7 Search in other regions](TECHNICAL.md#77-search-in-other-regions),
`src/providers/nintendo/regionalImages.ts`.
