# Game Art Downloader

Game Art Downloader gets the official art of a PlayStation, Nintendo or Steam game (covers,
screenshots, artwork and logos) at its original resolution, without duplicates, in one ZIP file.

Store pages show their art small, cropped and spread across the page. Saving it by hand gives
you thumbnails, several copies of the same picture and files with meaningless names. This
application reads the page for you and gives you each picture once, at full size, with a clear
name. It is useful for wikis, articles, videos, collections or wallpapers.

## How to use it

1. Open the page of a game on one of the supported sites and copy its link.
2. Paste the link and select **Find images**.
3. Uncheck the images you do not want and select **Download ZIP**. You can also download any
   image on its own.

Not sure what to paste? Select **Try an example** below the search box.

### Supported links

Use the link of the page of the game itself, in any country or language:

| Site                  | Page to use                                                     |
|-----------------------|-----------------------------------------------------------------|
| PlayStation Store     | The page of the game or of one of its editions.                 |
| PlayStation.com       | The page of the game.                                           |
| Nintendo.com          | The store page of the game (Americas) or its game page (Europe). |
| My Nintendo Store     | The product page of the game, in Europe or in Japan.            |
| Nintendo eShop        | The title page of the game on the web eShop.                    |
| Steam                 | The store page of the game (`store.steampowered.com/app/…`).    |
| Wayback Machine       | An archived copy of any of the pages above, except Steam.       |

Category, news and search pages do not work: open the game and copy that link.

## Screenshots

**Start page.** Paste the link of a game page.

![The start page with the search box](docs/images/home.webp)

**Results.** The images are grouped by type, shown in their real proportions and labelled with
their resolution. The bar at the bottom downloads the selection.

![Results grouped by type, with the resolution of each image, an index and the download bar](docs/images/results.webp)

**Preview.** Any image opens full size, with zoom, its direct link and a download button.

![Preview of a cover at full size](docs/images/preview.webp)

**Copies.** Hidden copies can be shown on request. Each one is greyed out and says why it is a
copy.

![A copy shown on request, greyed out and marked as a duplicate](docs/images/duplicates.webp)

**Other regions.** Pick the stores of other countries to look for art that the page does not
have.

![The store picker, with the stores grouped by region](docs/images/languages-picker.webp)

![Covers from other stores, each with a badge naming its store](docs/images/languages-results.webp)

**Older art.** Earlier versions of the art come from the archived copies of the store pages, in
every store shown. Each section can be grouped by date, size, shape or store.

![Older covers grouped by date, each with a badge giving the date of its version](docs/images/older-art.webp)

## What it does

### Original files, sorted

- Every image is downloaded at the resolution of its original file (for example 3840 × 2160),
  not as the thumbnail the page shows.
- Images are grouped into covers, screenshots, artwork and logos, and can be sorted by shape,
  by resolution, by date (newest first) or in page order. Each section can also be split into
  groups by size, shape, date or store.
- The add-ons (DLC) of the game get a section each. The game images show first, and the add-ons
  follow while they load.
- On PlayStation, the background and character layers that the PS5 menu uses are included.
  Not every country publishes them, so when the page lacks them a few other stores are checked.
- An index takes you to any section. Checkboxes select a section, the whole game or every
  add-on, and Shift + click selects a range.

### No duplicates

Stores often publish the same picture several times: under another link, in another format, at
a lower resolution or with the picture zoomed for another layout. The application compares the
pictures themselves, keeps the largest version and hides the others. A cover whose logo or
subtitle is translated is different art, so it stays.

Copies are hidden, not deleted. Select **Show** to see them with the reason why each one is a
copy, and compare any of them side by side with the version that was kept.

### Art from other regions

The same game often has different art in other countries: a translated logo, a localised cover,
another edition. Open **Art in other languages**, pick the stores and search.

- New images go into their sections with a badge such as `JA-JP`. When an image appears in
  several stores, hovering the badge lists all of them.
- Copies of art you already have are hidden, so you only see what is really new.
- Unchecking a store hides its images; checking it again shows them without downloading
  anything. The store of your link can be unchecked too.
- Nothing is searched until you ask, because stores limit the number of requests. If
  PlayStation stops answering, the search stops and keeps what it found.
- PlayStation links can search 23 stores. Nintendo links can search the United States, Mexico,
  Brazil, seven European stores, Australia, Japan and Hong Kong. Steam links can search the 30
  languages of the store.

### A ready-to-use ZIP file

The ZIP file is named after the game and organised in folders:

```text
HELLDIVERS™ 2.zip
├── covers/        cover-wide-01.jpg, cover-square-01.png, cover-square-ja-jp-01.png…
├── screenshots/   screenshot-01.jpg…
├── artwork/
├── logos/         logo-01.png (with transparency)…
├── dlc/
│   └── <add-on name>/
└── sources.txt    the original link of each file (optional)
```

### Other features

- **Old versions of a page.** Paste a [Wayback Machine](https://web.archive.org) link of a
  supported page to get the art the game had at that time.
- **Older art.** Select **Search older art** to find earlier versions of the art, as the
  Internet Archive kept them. On Steam, it reads the lists of captures of the old Steam CDNs (each
  different file once), and the seasonal art of past events; it reads the archived store pages,
  busiest months first, only when a list does not answer. On PlayStation and Nintendo, which give
  each version of a picture its own address, it reads one archived copy of the page per month,
  the most recent month first, and takes each old image from the store when it still has it.
  **Between two dates** reads instead the copy of every day that the archive kept in a range, for
  art that lasted less than a month (it asks the archive for more pages). It searches every
  store shown: the store of the link and the stores searched in **Art in other languages**; a
  store that you show later is searched too, and its older images carry its badge. The archive is
  slow, so it can take several minutes: the images appear as they are found, and if the archive
  does not answer, **Search what is missing** reads only the rest later. Each one shows a badge
  with its version (`Past event`, `Jun 2019`…). Steam is read through its public API, and the
  seasonal art that the store shows now is marked too.
- **Shareable results.** The address of the application repeats the search, for example
  `?url=https://store.playstation.com/…`.
- **Preferences.** Order, groups, copies, index, DLC selection and `sources.txt` are remembered in
  your browser. This can be turned off.
- **Languages.** English (UK and US), Spanish, French, German, Portuguese (Brazil), Russian,
  Japanese and Simplified Chinese.
- **Light and dark theme.** It follows your system until you choose one with the button next to
  the language.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.19 or later.

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>. Browsers cannot read store pages directly, so the development
server includes a small proxy that only talks to the supported sites.

For an optimised build, run `npm run build` and then `npm run preview`
(<http://localhost:4173>). To host it on GitHub Pages or another static host, see
[Publish on GitHub Pages](docs/TECHNICAL.md#144-publish-on-github-pages).

## For developers

Contributions are welcome. Read the [contributing guide](CONTRIBUTING.md) to learn how to
propose a change: one branch per change, the checks to run and the pull request steps.

The [technical documentation](docs/TECHNICAL.md) explains the architecture, how each site is
read, the duplicate detection, the [proxy and its security rules](docs/TECHNICAL.md#10-cors-proxy),
and how to [add a site](docs/TECHNICAL.md#141-add-a-provider) or
[a language](docs/TECHNICAL.md#142-add-a-language). [Known issues](docs/KNOWN_ISSUES.md) lists the
current problems of each site.

| Script                  | Function                                        |
|-------------------------|-------------------------------------------------|
| `npm run dev`           | Development server, with the proxy.             |
| `npm run build`         | Type check and production build.                |
| `npm run preview`       | Serves the production build, with the proxy.    |
| `npm test`              | Unit tests (Vitest).                            |
| `npm run test:coverage` | Unit tests with a coverage report.              |
| `npm run test:e2e`      | End-to-end tests of the interface (Playwright). |
| `npm run lint`          | Linter (oxlint).                                |
| `npm run typecheck`     | Type check only.                                |

## License

The code is free software under the [GNU General Public License v3.0 or later](LICENSE). The
license covers the code of the application only, not the images that it downloads.

## Disclaimer

This is an unofficial tool. It is not affiliated with Sony Interactive Entertainment,
Nintendo or Valve. The images belong to their owners: use them according to their terms.
