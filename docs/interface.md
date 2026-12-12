# User interface

The interface is React 19 with CSS Modules, without a component library. Each folder of
`src/features` holds one feature: its components, its hooks and its pure helpers.

## Contents

1. [Screens and components](#1-screens-and-components)
2. [State of a search](#2-state-of-a-search)
3. [Gallery](#3-gallery)
4. [Panels of the result](#4-panels-of-the-result)
5. [Preferences](#5-preferences)
6. [Languages](#6-languages)
7. [Theme, motion and accessibility](#7-theme-motion-and-accessibility)
8. [Add a language](#8-add-a-language)

---

## 1. Screens and components

The page has one screen: a header, the search box, the result and a footer.

| Folder                    | Main parts                                                              |
|---------------------------|-------------------------------------------------------------------------|
| `features/layout`         | `AppHeader` (name, preferences, theme button, language select), `AppFooter`. |
| `features/search`         | `SearchPanel` (link box, "Try an example", supported sites), `useImageSearch`, `searchReducer`, `shareLink`. |
| `features/gallery`        | `ResultsView`, `ResultsToolbar`, `SectionIndex`, `CategorySection`, `ImageTile`, `ImagePreviewDialog`, `ZoomableImage`, `LanguageSearchPanel`, `OlderArtPanel`, `EmptyState`, and the pure helpers (sections, groups, labels, selection). |
| `features/export`         | `ExportBar`, `useZipExport`.                                            |
| `features/preferences`    | `PreferencesDialog`, `PreferencesProvider`, `preferences.ts`.            |
| `features/notifications`  | `Toaster` and `useNotifications`: short messages (download done, link copied). |
| `features/theme`          | `ThemeToggle`, `useTheme`, `theme.ts`.                                   |
| `shared/ui`               | `Button`, `Select`, `Alert`, `Collapsible`, `ProgressBar`, `Spinner`, `Fraction`, `StableLabel`, `SelectAllCheckbox`, icons, `useMediaQuery`, `withViewTransition`. |

Components call services only through `useServices()`, and turn error codes into text with
`describeError`.

## 2. State of a search

`useImageSearch` (`features/search/useImageSearch.ts`) owns the state of the current search, in a
reducer (`searchReducer.ts`). It is a discriminated union, so every state is handled:

```text
idle ──search──▶ loading ──partial──▶ loading (with a partial result) ──succeeded──▶ success
                    │                                                                  │
                    └──failed──▶ error                         language / older-art searches
                                                               (only one at a time, on success)
```

A `success` state also holds the progress, outcome and stores of the searches in other languages
and of older art, the stores that the user hid, and whether a stop was asked. Every asynchronous
answer checks that its operation is still the current one before it changes the state.

**Address bar.** A search writes `?url=<link>` into the address (`shareLink.ts`), and a page opened
with `?url=` searches at once. **Share link** in the toolbar copies that address.

**Hidden stores.** The user can uncheck a store already searched: its images leave the gallery and
the ZIP file, and come back without a new request when it is checked again.

## 3. Gallery

`ResultsView` builds the gallery from the result, the analysis and the preferences:

1. `useImageAnalysis` gives the images to show, sorted and named (see
   [Image analysis and export](image-analysis.md)), and the progress of the analysis.
2. `buildSections` (`sections.ts`) splits them into sections: the game first, then each add-on.
   Inside a section, images are shown by category, or by the groups that the user chose
   (`grouping.ts`), each under a heading.
3. `CategorySection` shows each section with a select-all checkbox and a count; add-on sections
   can be folded. `ImageTile` shows one image in a justified grid (row height fixed, width by
   aspect ratio), with its size, badges (store, version, duplicate) and actions: enlarge, open
   the original, copy the link, download.

**Toolbar** (`ResultsToolbar`): the game and DLC counts, fold/unfold DLC, sort order, grouping,
**Share link**, and the count of hidden or shown duplicates with **Show**/**Hide**.

**Index** (`SectionIndex`): shown when the result has at least 6 sections (`INDEX_MIN_SECTIONS`),
that is, a game with several add-ons. On wide screens (64rem or more) it is a column beside the
gallery; on narrow screens it is a floating button with a panel. It marks the section in view and
shows how many images of each one are selected.

**Selection** (`selection.ts`). By default every image is selected except the `other` category,
`mobile` variants, add-ons (unless the preference says so) and copies. Shift+click selects a range.
New images (add-ons, other stores, older art) get the same rule when they appear; the choices of
the user are kept.

**Preview** (`ImagePreviewDialog`). A native `<dialog>` with the large preview, its name, size,
store, version and the reason why it is a copy; **Compare with the kept image** shows a copy side by
side with the image that hides it. **Include in ZIP**, **Open original**, **Copy link** and
**Download** act on the image shown. `ZoomableImage` zooms from 1× to 8×: the wheel
with Ctrl or a pinch, `+`, `-` and `0`, a click (2.5×), and dragging to move. The left and right
arrow keys go to the previous and next image of the gallery.

**Export bar** (`ExportBar`). Fixed at the bottom: the count of selected images, the option for
`sources.txt`, **Download ZIP**, and the progress of the export with **Cancel**.

**Notices.** The result shows the notices of the provider (`addOnsNotListed`, `storeBlocked`), the
date of a snapshot, and "Not found on this page" when kinds of art that the site usually has are
missing (`imageTypes.ts`), with a button to the search in other regions.

## 4. Panels of the result

**Art in other languages** (`LanguageSearchPanel`). Folded until the user opens it with **Pick
stores**. It lists the stores of `LanguageSearch.locales` grouped by region (Americas, Europe,
Middle East, Asia and Pacific, Other), with a checkbox per region, the store of the link marked,
the stores already searched marked (unchecking one hides its images), **Include DLC**, and
**Search N stores**. While it runs it shows the progress and **Stop and keep what was found**.
Every request goes to the stores, so the panel warns that too many can lead to a block.

**Older art** (`OlderArtPanel`). Shown when the result has an `OlderArtSearch`. **Search older
art** (or **Search older art in N stores**) reads the archive; the panel shows the progress, the
waits of the archive (`retrying`), **Stop and keep what was found**, and after an incomplete search
**Search what is missing**. When the search allows it (`byDate`), **Between two dates** opens two
date fields (default: the last 3 months; earliest 1996-01-01) and **Search these dates**.

Older images appear as they are found. Group by **Date** to see the versions by year.

## 5. Preferences

`PreferencesDialog`, opened from the header, edits `Preferences` (`features/preferences/preferences.ts`):

| Preference          | Default       | Effect                                                         |
|---------------------|---------------|----------------------------------------------------------------|
| `sortOrder`         | `aspectRatio` | Order of the images in each category.                         |
| `groupBy`           | `none`        | Groups of the images.                                          |
| `languageAddOns`    | `true`        | **Include DLC** in the search in other languages.             |
| `collapseAddOns`    | `false`       | Add-on sections start folded.                                  |
| `selectAddOns`      | `false`       | Images of add-ons are selected when they appear.               |
| `showDuplicates`    | `false`       | Copies stay visible, marked and unselected.                    |
| `showIndex`         | `true`        | The index starts unfolded.                                     |
| `includeSourceList` | `true`        | `sources.txt` is added to the ZIP file.                        |
| `remember`          | `true`        | Preferences are saved in `localStorage`. Turning it off removes them. |

The sort order and the grouping can also be changed in the toolbar; the change is saved too.
Stored preferences carry a version (`PREFERENCES_VERSION`); unknown or invalid values fall back
to the defaults.

## 6. Languages

The interface is translated into 9 languages (`SUPPORTED_LOCALES`, `src/i18n/locales.ts`): English
(UK and US), Spanish (Spain), German, Brazilian Portuguese, Russian, French, Japanese and
Simplified Chinese. Each catalogue is a separate chunk, loaded on demand.

**Choice of the language.** `?lang=` in the address, else the choice saved in `localStorage`, else
the languages of the browser (`navigator.languages`), else `en-GB`. `resolveLocale` takes an exact
match first, then the same language (`es-MX` → `es-ES`). The language select saves the choice and
sets `lang` on `<html>`.

**Catalogues** (`src/i18n/messages`). `en-GB.ts` is the reference: its keys define `MessageId`, and
the compiler requires every other catalogue to have exactly the same keys. Messages use ICU
MessageFormat (react-intl): plurals, placeholders, selects. Use typographic apostrophes (’), which
ICU does not read as quotes. `messages.test.ts` checks that every catalogue has the keys of the
reference, that every message parses with the placeholders of the reference, that plurals use the
categories of the language, and that every error code, category and variant has a message.

**Names of stores and languages** come from `Intl.DisplayNames` (`localeLabels.ts`), in the language
of the interface; site names (`displayName`) are brand names and are not translated.

**Catalogue failures.** A catalogue that cannot be loaded is replaced by `en-GB`. When a language
switch fails altogether, the language on screen stays. When not even the first catalogue loads,
`I18nProvider` throws the error and `FatalErrorBoundary` shows its error page, whose texts
(`fatalErrorTexts.ts`) are in every language but out of the catalogues.

**Exceptions to translation.** `<title>` and the meta description of `index.html` stay in English.

## 7. Theme, motion and accessibility

**Theme.** Light and dark themes are CSS variables in `src/styles/tokens.css`. Without a choice the
page follows the system (`prefers-color-scheme`); the theme button saves a choice
(`game-art-downloader.theme`), and an inline script of `index.html` applies it before the first
paint, so the page does not flash.

**Motion.** Durations are tokens (140, 240 and 360 ms). Changes that move much of the page (another
order, copies shown) use a view transition (`withViewTransition`) when the browser has them. With
`prefers-reduced-motion`, transitions and animations are off.

**Accessibility.** Native elements first (`<dialog>`, `<button>`, `<input type="checkbox">`): focus and
keyboard work without extra code. Folded content (`Collapsible`) is `hidden`, so it leaves the tab
order. Progress and counts are in `aria-live`
regions; icon buttons have an accessible name; images have alternative text from the site or from
their kind and number.

## 8. Add a language

1. Create `src/i18n/messages/<code>.ts` with every key of `en-GB.ts` (the compiler lists the missing
   ones).
2. Add it to `SUPPORTED_LOCALES` in `src/i18n/locales.ts`, with its native name and its `load`.
3. Run `npm test` (the catalogue test) and `npm run typecheck`.
4. Check the longest texts in the browser: buttons and the toolbar must not overflow.
