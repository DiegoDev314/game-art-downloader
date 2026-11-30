# Game Art Downloader

Get the official art of a PlayStation or Nintendo game (covers, screenshots, artwork and logos)
at its original resolution, without duplicates, in one ZIP file.

![The home page: paste the link of a game page](docs/images/home.webp)

Store pages show their art small, cropped and spread over the page. Saving each picture by hand
gives you thumbnails, copies of the same picture and files with random names. Game Art
Downloader reads the page for you. It finds every image that the page publishes, gets the
original file (for example 3840 × 2160), hides the copies, and saves your selection in a tidy ZIP.

It is useful when you need the art of a game for a wiki, an article, a video, a collection or
a wallpaper.

## How to use it

1. Open the page of a game on PlayStation Store, PlayStation.com, Nintendo.com, My Nintendo Store
   or the Nintendo eShop, and copy its link.
2. Paste the link and select **Find images**.
3. Clear the images that you do not want, then select **Download ZIP**.

You can also try it with the **Try an example** link below the search box.

## What you get

### Every image, sorted and at full size

![Results: images grouped by type, with their resolution, an index and the download bar](docs/images/results.webp)

- The images are grouped by type: covers, screenshots, artwork and logos. Each image shows in
  its real proportions, with the resolution of its original file.
- The add-ons (DLC) of the game get a section each. The images of the game show at once; the
  add-ons follow when they are ready.
- An index takes you to any section. Checkboxes select a whole section, all the game images or
  all the DLC images. Shift + click selects a range.
- The character and background layers that the PS5 uses are included too. PlayStation does not
  publish them in every country, so when the page lacks them, a few other regional stores are
  checked for them.
- Sort the images by shape, by resolution or in the order of the page.

### No duplicates

![Duplicates shown on request: the copy is greyed out and marked](docs/images/duplicates.webp)

A store often publishes the same picture several times: under another link, in another format
or at a lower resolution. Game Art Downloader shows each picture once and keeps the largest
version. A cover that only changes its logo or subtitle for another language is not a copy, so
it stays. The same cover from another store in the same language, only zoomed or moved, is a
copy with another framing.

The copies are hidden, not deleted. Select **Show** to see them, each with the reason why it is
a copy, and compare it side by side with the image that was kept.

### Art from other regions

![Store picker: stores grouped by region, with the store of the link already checked](docs/images/languages-picker.webp)

The same game often has different art in other countries: a translated logo, a localized cover,
another edition. Open **Art in other languages**, pick the stores that you want, and search.

![Results from other stores: each image has a badge with the stores where it was found](docs/images/languages-results.webp)

- The new images go into their sections, each with a badge such as `JA-JP`. Hover the badge of
  an image found in several stores to see all of them. The images of your link then show the
  badge of its store too.
- Copies are hidden, as usual: you only get the art that is really different.
- Uncheck a store to hide its images again. Check it to show them; nothing is downloaded again.
- The search is opt-in and paced, because PlayStation blocks addresses that send too many
  requests. If it does, the search stops and keeps what it found.
- For Nintendo links, the search covers the United States, Mexico, Brazil, seven European
  languages, Australia, Japan and Hong Kong.

### Preview before you download

![Preview: the full image, its resolution, zoom and download buttons](docs/images/preview.webp)

Open any image to see it full size, zoom in up to 800 %, open the original, copy its direct
link or download it alone.

### A ZIP that is ready to use

The ZIP is named after the game and sorted into folders, with clear file names:

```text
HELLDIVERS™ 2.zip
├── covers/        cover-wide-01.jpg, cover-square-01.png, cover-square-ja-jp-01.png…
├── screenshots/   screenshot-01.jpg…
├── artwork/
├── logos/         logo-01.png (with transparency)…
├── dlc/
│   └── <add-on name>/
└── sources.txt    (optional) the original link of each file
```

### And also

- **Shareable links:** the address of the page opens the same search, for example
  `?url=https://store.playstation.com/…`.
- **Old versions of a page:** paste a [Wayback Machine](https://web.archive.org) link of a store
  page to get the art that the game had at that time.
- **Preferences:** the order, the hidden copies, the DLC selection and the stores you picked
  are remembered in your browser (you can turn this off).
- **Your language:** English (UK and US), Spanish, French, German, Portuguese (Brazil),
  Russian, Japanese and Chinese (Simplified). The light or dark theme follows your system; the moon and sun button next to the
  language switches it and remembers your choice.

## Supported links

| Site                    | Example                                                                                |
|-------------------------|----------------------------------------------------------------------------------------|
| PlayStation Store       | `https://store.playstation.com/en-us/concept/10000657` or `…/product/<id>`             |
| PlayStation.com         | `https://www.playstation.com/en-us/games/helldivers-2/`                                |
| Nintendo.com (Americas) | `https://www.nintendo.com/us/store/products/xenoblade-chronicles-3-switch/`            |
| Nintendo.com (Europe)   | `https://www.nintendo.com/es-es/Juegos/Juegos-de-Nintendo-Switch/Xenoblade-Chronicles-3-2168340.html` |
| My Nintendo Store       | `https://store.nintendo.com/en-gb/xenoblade-chronicles-3-70010000053337` or `https://store-jp.nintendo.com/item/software/D70010000053335` |
| Nintendo eShop          | `https://ec.nintendo.com/AU/en/titles/70010000053337`                                  |
| Wayback Machine         | `https://web.archive.org/web/20230121145624/https://store.playstation.com/es-es/concept/228748` |

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.19 or later.

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>. The development server includes a small proxy: browsers
cannot read PlayStation or Nintendo pages directly, so the app asks the proxy, which only talks
to the hosts of the supported sites.

To use an optimized build, run `npm run build` and then `npm run preview`
(<http://localhost:4173>). To publish the app on a static host such as GitHub Pages, see
[Publish on GitHub Pages](docs/TECHNICAL.md#126-publish-on-github-pages).

## For developers

The [technical description](docs/TECHNICAL.md) explains the architecture, how each site is
read, the duplicate detection, the [proxy and its security](docs/TECHNICAL.md#8-cors-proxy), and
how to [add a site](docs/TECHNICAL.md#124-add-a-provider-for-a-new-site) or
[a language](docs/TECHNICAL.md#125-add-a-language). The [known issues](docs/KNOWN_ISSUES.md) list
the current problems, such as art that the application cannot find yet.

| Script              | What it does                                    |
|---------------------|-------------------------------------------------|
| `npm run dev`       | Development server, with the proxy.             |
| `npm run build`     | Type check and production build.                |
| `npm run preview`   | Serves the production build, with the proxy.    |
| `npm test`          | Unit tests (Vitest).                            |
| `npm run lint`      | Linter (oxlint).                                |
| `npm run typecheck` | Type check only.                                |

## Disclaimer

This is an unofficial tool, not affiliated with Sony Interactive Entertainment. The images
belong to their owners: use them according to their terms.
