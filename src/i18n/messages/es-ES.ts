import type { Messages } from '../types.ts';

/** Spanish (Spain) catalogue. */
const esES: Messages = {
  'app.name': 'Game Art Downloader',
  'app.loading': 'Cargando…',
  'language.label': 'Idioma',

  'hero.title': 'Consigue el arte oficial de cualquier juego',
  'hero.lead':
    'Pega el enlace de un juego de PlayStation Store o PlayStation.com. Verás todas las portadas, capturas y logotipos que publica y podrás elegir cuáles descargar.',

  'search.label': 'Enlace de la página del juego',
  'search.placeholder': 'https://store.playstation.com/…',
  'search.submit': 'Buscar imágenes',
  'search.cancel': 'Cancelar',
  'search.searching': 'Buscando en {host}…',
  'search.supportedSites': 'Funciona con {sites}.',
  'search.tryExample': 'Probar con un ejemplo',

  'empty.title': 'Aquí aparecerán tus imágenes',
  'empty.body':
    'Se agrupan por tipo y se muestran con sus proporciones reales. Elige las que quieras y descárgalas en un único archivo ZIP.',

  'error.title': 'No se han podido cargar las imágenes',
  'error.invalidUrl':
    'Esa dirección web no es válida. Copia el enlace desde la barra de direcciones del navegador y vuelve a intentarlo.',
  'error.unsupportedSite': '{host} no es compatible. Usa un enlace de PlayStation Store o PlayStation.com.',
  'error.unsupportedPage': 'Esta página de {host} no es la de un juego. Abre la página del juego y copia ese enlace.',
  'error.network':
    'No se ha podido conectar con el proxy. Comprueba que la aplicación se está ejecutando con npm run dev o npm run preview y revisa tu conexión.',
  'error.httpStatus': 'La web ha respondido con el error {status}. Revisa el enlace o inténtalo más tarde.',
  'error.invalidContent': 'La web ha enviado algo que no es una imagen.',
  'error.noImages': 'Esta página no contiene imágenes.',
  'error.exportFailed': 'No se ha podido descargar ninguna de las imágenes seleccionadas. Inténtalo más tarde.',
  'error.aborted': 'Cancelado.',
  'error.unknown': 'Algo ha fallado. Vuelve a intentarlo.',

  'results.count': '{count, plural, one {# imagen} other {# imágenes}}',
  'results.source': 'Encontradas en {provider}',
  'results.openPage': 'Abrir página',
  'results.openSnapshot': 'Abrir instantánea',
  'results.snapshot': 'Instantánea del {date} en Internet Archive',
  'results.snapshotNear': 'Instantánea de Internet Archive más cercana a {date}',
  'results.openCurrentPage': 'Abrir la página actual',
  'results.analyzing': 'Comprobando resoluciones y duplicados… {done} de {total}',
  'results.duplicatesHidden': '{count, plural, one {# duplicado oculto} other {# duplicados ocultos}}',
  'results.duplicatesShown': '{count, plural, one {# duplicado visible} other {# duplicados visibles}}',
  'results.showDuplicates': 'Mostrar',
  'results.hideDuplicates': 'Ocultar',
  'results.untitled': 'Juego sin título',

  'category.cover': 'Portadas',
  'category.screenshot': 'Capturas',
  'category.artwork': 'Ilustraciones',
  'category.logo': 'Logotipos',
  'category.other': 'Otras imágenes',

  'kind.cover': 'Portada',
  'kind.screenshot': 'Captura',
  'kind.artwork': 'Ilustración',
  'kind.logo': 'Logotipo',
  'kind.other': 'Imagen',

  'variant.square': 'Portada cuadrada',
  'variant.portrait': 'Portada vertical',
  'variant.wide': 'Portada panorámica',
  'variant.fourByThree': 'Portada 4:3',
  'variant.edition': 'Portada de edición',
  'variant.background': 'Fondo',
  'variant.backgroundLayer': 'Capa de fondo',
  'variant.character': 'Personaje',
  'variant.mobile': 'Recorte para móvil',

  'section.selectAll': 'Seleccionar todas',
  'section.deselectAll': 'Deseleccionar todas',
  'section.addOn': 'DLC',
  'section.duplicates.show': 'Mostrar {reasons}',
  'section.duplicates.hide': 'Ocultar {reasons}',
  'section.duplicates.onlyHidden': 'Todas las imágenes de esta sección son duplicados ocultos.',

  'image.numbered': '{name} {index}',
  'image.addOnLabel': '{addOn} · {name}',
  'image.select': 'Incluir {name} en el ZIP',
  'image.preview': 'Ampliar',
  'image.open': 'Abrir original',
  'image.copyLink': 'Copiar enlace',
  'image.copied': 'Enlace copiado',
  'image.download': 'Descargar',
  'image.unavailable': 'Vista previa no disponible',
  'image.resolution': '{width} × {height}',
  'image.duplicate': 'Duplicado',
  'image.duplicateOf.identical': 'Copia idéntica de «{name}»',
  'image.duplicateOf.lowerResolution': 'Copia de «{name}» a menor resolución: {size} en lugar de {keptSize}',
  'duplicate.identical': '{count, plural, one {# copia idéntica} other {# copias idénticas}}',
  'duplicate.lowerResolution': '{count, plural, one {# copia a menor resolución} other {# copias a menor resolución}}',

  'preview.close': 'Cerrar',
  'preview.previous': 'Anterior',
  'preview.next': 'Siguiente',
  'preview.position': '{current} de {total}',
  'preview.include': 'Incluir en el ZIP',
  'preview.zoomIn': 'Acercar',
  'preview.zoomOut': 'Alejar',
  'preview.zoomReset': 'Ajustar a la ventana',
  'preview.zoomLevel': 'Zoom: {percent}',

  'export.summary':
    '{selected, plural, =0 {Ninguna imagen seleccionada} one {# de {total} seleccionada} other {# de {total} seleccionadas}}',
  'export.includeSources': 'Incluir una lista de enlaces (sources.txt)',
  'export.download': 'Descargar ZIP',
  'export.progress': 'Descargando {completed} de {total} ({size})',
  'export.packing': 'Creando el archivo ZIP…',
  'export.cancel': 'Cancelar',

  'notify.exportDone':
    '{count, plural, one {Se ha descargado # imagen en {fileName}} other {Se han descargado # imágenes en {fileName}}}',
  'notify.exportSkipped':
    '{count, plural, one {# imagen no se ha podido descargar y se ha omitido.} other {# imágenes no se han podido descargar y se han omitido.}}',
  'notify.downloadDone': 'Se ha descargado {fileName}',
  'notify.downloadFailed': 'No se ha podido descargar {name}.',
  'notify.copyFailed': 'No se ha podido copiar el enlace.',
  'notify.dismiss': 'Cerrar aviso',

  'footer.disclaimer':
    'Herramienta no oficial, sin relación con Sony Interactive Entertainment. Las imágenes pertenecen a sus respectivos propietarios.',
  'results.addOnsLoading': 'Buscando DLC… {done} de {total}',
  'results.addOnsSearching': 'Buscando DLC…',
  'results.addOnsStop': 'Detener',
  'results.addOnsNotListed': 'Esta página de la Store no indica DLC. Si el juego tiene DLC, puede que su página de PlayStation.com sí los muestre.',
  'results.addOnsSearchElsewhere': 'Buscar en PlayStation.com',
};

export default esES;
