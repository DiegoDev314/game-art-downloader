/**
 * British English catalogue. **It is the reference catalogue**: its keys define `MessageId`,
 * and every other locale must translate exactly the same keys (enforced by the compiler).
 *
 * Messages use the ICU MessageFormat syntax (plurals, placeholders). Use typographic
 * apostrophes (’) so that ICU never mistakes them for quoting characters.
 */
const enGB = {
  'app.name': 'Game Art Downloader',
  'app.loading': 'Loading…',
  'language.label': 'Language',

  'hero.title': 'Get the official art of any game',
  'hero.lead':
    'Paste the link to a game on PlayStation Store or PlayStation.com. You’ll see every cover, screenshot and logo it publishes, and choose which ones to download.',

  'search.label': 'Game page link',
  'search.placeholder': 'https://store.playstation.com/…',
  'search.submit': 'Find images',
  'search.cancel': 'Cancel',
  'search.searching': 'Searching {host}…',
  'search.supportedSites': 'Works with {sites}.',
  'search.tryExample': 'Try an example',

  'empty.title': 'Your images will appear here',
  'empty.body':
    'They’re grouped by type and shown in their real proportions. Pick the ones you want and download them in a single ZIP file.',

  'error.title': 'Couldn’t load the images',
  'error.invalidUrl': 'That isn’t a valid web address. Copy the link from your browser’s address bar and try again.',
  'error.unsupportedSite': '{host} isn’t supported. Use a link from PlayStation Store or PlayStation.com.',
  'error.unsupportedPage': 'This {host} page isn’t a game page. Open the game itself and copy that link.',
  'error.network':
    'Couldn’t connect to the proxy. Make sure the app is running with npm run dev or npm run preview, and check your connection.',
  'error.httpStatus': 'The site answered with error {status}. Check the link or try again later.',
  'error.invalidContent': 'The site sent something that isn’t an image.',
  'error.noImages': 'This page doesn’t contain any images.',
  'error.exportFailed': 'None of the selected images could be downloaded. Try again later.',
  'error.aborted': 'Cancelled.',
  'error.unknown': 'Something went wrong. Try again.',

  'results.count': '{count, plural, one {# image} other {# images}}',
  'results.source': 'Found on {provider}',
  'results.openPage': 'Open page',
  'results.openSnapshot': 'Open snapshot',
  'results.snapshot': 'Snapshot of {date} from the Internet Archive',
  'results.snapshotNear': 'Internet Archive snapshot closest to {date}',
  'results.openCurrentPage': 'Open the current page',
  'results.analyzing': 'Checking resolutions and duplicates… {done} of {total}',
  'results.duplicatesHidden': '{count, plural, one {# duplicate hidden} other {# duplicates hidden}}',
  'results.duplicatesShown': '{count, plural, one {# duplicate shown} other {# duplicates shown}}',
  'results.showDuplicates': 'Show',
  'results.hideDuplicates': 'Hide',
  'results.untitled': 'Untitled game',

  'category.cover': 'Covers',
  'category.screenshot': 'Screenshots',
  'category.artwork': 'Artwork',
  'category.logo': 'Logos',
  'category.other': 'Other images',

  'kind.cover': 'Cover',
  'kind.screenshot': 'Screenshot',
  'kind.artwork': 'Artwork',
  'kind.logo': 'Logo',
  'kind.other': 'Image',

  'variant.square': 'Square cover',
  'variant.portrait': 'Portrait cover',
  'variant.wide': 'Widescreen cover',
  'variant.fourByThree': '4:3 cover',
  'variant.edition': 'Edition cover',
  'variant.background': 'Background',
  'variant.backgroundLayer': 'Background layer',
  'variant.character': 'Character',
  'variant.mobile': 'Mobile crop',

  'section.selectAll': 'Select all',
  'section.deselectAll': 'Deselect all',
  'section.addOn': 'DLC',
  'section.duplicates.show': 'Show {reasons}',
  'section.duplicates.hide': 'Hide {reasons}',
  'section.duplicates.onlyHidden': 'Every image in this section is a hidden duplicate.',

  'image.numbered': '{name} {index}',
  'image.addOnLabel': '{addOn} · {name}',
  'image.select': 'Include {name} in the ZIP',
  'image.preview': 'Enlarge',
  'image.open': 'Open original',
  'image.copyLink': 'Copy link',
  'image.copied': 'Link copied',
  'image.download': 'Download',
  'image.unavailable': 'Preview unavailable',
  'image.resolution': '{width} × {height}',
  'image.duplicate': 'Duplicate',
  'image.duplicateOf.identical': 'Identical copy of “{name}”',
  'image.duplicateOf.lowerResolution': 'Copy of “{name}” at a lower resolution: {size} instead of {keptSize}',
  'duplicate.identical': '{count, plural, one {# identical copy} other {# identical copies}}',
  'duplicate.lowerResolution': '{count, plural, one {# copy at a lower resolution} other {# copies at a lower resolution}}',

  'preview.close': 'Close',
  'preview.previous': 'Previous',
  'preview.next': 'Next',
  'preview.position': '{current} of {total}',
  'preview.include': 'Include in ZIP',
  'preview.zoomIn': 'Zoom in',
  'preview.zoomOut': 'Zoom out',
  'preview.zoomReset': 'Fit to window',
  'preview.zoomLevel': 'Zoom: {percent}',

  'export.summary': '{selected, plural, =0 {No images selected} one {# of {total} selected} other {# of {total} selected}}',
  'export.includeSources': 'Include a list of links (sources.txt)',
  'export.download': 'Download ZIP',
  'export.progress': 'Downloading {completed} of {total} ({size})',
  'export.packing': 'Creating the ZIP file…',
  'export.cancel': 'Cancel',

  'notify.exportDone': '{count, plural, one {Downloaded # image in {fileName}} other {Downloaded # images in {fileName}}}',
  'notify.exportSkipped':
    '{count, plural, one {# image couldn’t be downloaded and was left out.} other {# images couldn’t be downloaded and were left out.}}',
  'notify.downloadDone': 'Downloaded {fileName}',
  'notify.downloadFailed': 'Couldn’t download {name}.',
  'notify.copyFailed': 'Couldn’t copy the link.',
  'notify.dismiss': 'Dismiss',

  'footer.disclaimer':
    'Unofficial tool, not affiliated with Sony Interactive Entertainment. Images are the property of their respective owners.',
  'results.addOnsLoading': 'Looking for DLC… {done} of {total}',
  'results.addOnsSearching': 'Looking for DLC…',
  'results.addOnsStop': 'Stop',
  'results.addOnsNotListed': 'This Store page does not list DLC. If the game has DLC, its PlayStation.com page may list them.',
  'results.addOnsSearchElsewhere': 'Search on PlayStation.com',
} satisfies Record<string, string>;

export default enGB;
