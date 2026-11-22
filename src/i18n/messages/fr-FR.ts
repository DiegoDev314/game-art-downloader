import type { Messages } from '../types.ts';

/** French (France) catalogue. */
const frFR: Messages = {
  'app.name': 'Game Art Downloader',
  'app.loading': 'Chargement…',
  'language.label': 'Langue',

  'hero.title': 'Récupérez les visuels officiels de n’importe quel jeu',
  'hero.lead':
    'Collez le lien d’un jeu sur PlayStation Store ou PlayStation.com. Vous verrez toutes les jaquettes, captures d’écran et logos publiés, et choisirez ceux à télécharger.',

  'search.label': 'Lien de la page du jeu',
  'search.placeholder': 'https://store.playstation.com/…',
  'search.submit': 'Rechercher les images',
  'search.cancel': 'Annuler',
  'search.searching': 'Recherche sur {host}…',
  'search.supportedSites': 'Fonctionne avec {sites}.',
  'search.tryExample': 'Essayer avec un exemple',

  'empty.title': 'Vos images apparaîtront ici',
  'empty.body':
    'Elles sont regroupées par type et affichées dans leurs proportions réelles. Choisissez celles que vous voulez et téléchargez-les dans un seul fichier ZIP.',

  'error.title': 'Impossible de charger les images',
  'error.invalidUrl':
    'Cette adresse web n’est pas valide. Copiez le lien depuis la barre d’adresse du navigateur et réessayez.',
  'error.unsupportedSite': '{host} n’est pas pris en charge. Utilisez un lien PlayStation Store ou PlayStation.com.',
  'error.unsupportedPage': 'Cette page de {host} n’est pas celle d’un jeu. Ouvrez la page du jeu et copiez ce lien.',
  'error.network':
    'Impossible de joindre le proxy. Vérifiez que l’application tourne avec npm run dev ou npm run preview, ainsi que votre connexion.',
  'error.httpStatus': 'Le site a répondu avec l’erreur {status}. Vérifiez le lien ou réessayez plus tard.',
  'error.invalidContent': 'Le site a envoyé autre chose qu’une image.',
  'error.noImages': 'Cette page ne contient aucune image.',
  'error.exportFailed': 'Aucune des images sélectionnées n’a pu être téléchargée. Réessayez plus tard.',
  'error.aborted': 'Annulé.',
  'error.unknown': 'Une erreur s’est produite. Réessayez.',

  'results.count': '{count, plural, one {# image} other {# images}}',
  'results.source': 'Trouvées sur {provider}',
  'results.openPage': 'Ouvrir la page',
  'results.openSnapshot': 'Ouvrir la capture',
  'results.snapshot': 'Capture du {date} sur Internet Archive',
  'results.snapshotNear': 'Capture d’Internet Archive la plus proche de {date}',
  'results.openCurrentPage': 'Ouvrir la page actuelle',
  'results.analyzing': 'Vérification des résolutions et des doublons… {done} sur {total}',
  'results.duplicatesHidden': '{count, plural, one {# doublon masqué} other {# doublons masqués}}',
  'results.duplicatesShown': '{count, plural, one {# doublon affiché} other {# doublons affichés}}',
  'results.showDuplicates': 'Afficher',
  'results.hideDuplicates': 'Masquer',
  'results.untitled': 'Jeu sans titre',

  'category.cover': 'Jaquettes',
  'category.screenshot': 'Captures d’écran',
  'category.artwork': 'Illustrations',
  'category.logo': 'Logos',
  'category.other': 'Autres images',

  'kind.cover': 'Jaquette',
  'kind.screenshot': 'Capture d’écran',
  'kind.artwork': 'Illustration',
  'kind.logo': 'Logo',
  'kind.other': 'Image',

  'variant.square': 'Jaquette carrée',
  'variant.portrait': 'Jaquette verticale',
  'variant.wide': 'Jaquette panoramique',
  'variant.fourByThree': 'Jaquette 4:3',
  'variant.edition': 'Jaquette d’édition',
  'variant.background': 'Arrière-plan',
  'variant.backgroundLayer': 'Calque d’arrière-plan',
  'variant.character': 'Personnage',
  'variant.mobile': 'Recadrage mobile',

  'section.selectAll': 'Tout sélectionner',
  'section.deselectAll': 'Tout désélectionner',
  'section.addOn': 'DLC',
  'section.duplicates.show': 'Afficher : {reasons}',
  'section.duplicates.hide': 'Masquer : {reasons}',
  'section.duplicates.onlyHidden': 'Toutes les images de cette section sont des doublons masqués.',

  'image.numbered': '{name} {index}',
  'image.addOnLabel': '{addOn} · {name}',
  'image.select': 'Inclure {name} dans le ZIP',
  'image.preview': 'Agrandir',
  'image.open': 'Ouvrir l’original',
  'image.copyLink': 'Copier le lien',
  'image.copied': 'Lien copié',
  'image.download': 'Télécharger',
  'image.unavailable': 'Aperçu indisponible',
  'image.resolution': '{width} × {height}',
  'image.duplicate': 'Doublon',
  'image.duplicateOf.identical': 'Copie identique de « {name} »',
  'image.duplicateOf.lowerResolution': 'Copie de « {name} » en résolution inférieure : {size} au lieu de {keptSize}',
  'duplicate.identical': '{count, plural, one {# copie identique} other {# copies identiques}}',
  'duplicate.lowerResolution': '{count, plural, one {# copie en résolution inférieure} other {# copies en résolution inférieure}}',

  'preview.close': 'Fermer',
  'preview.previous': 'Précédente',
  'preview.next': 'Suivante',
  'preview.position': '{current} sur {total}',
  'preview.include': 'Inclure dans le ZIP',
  'preview.zoomIn': 'Zoom avant',
  'preview.zoomOut': 'Zoom arrière',
  'preview.zoomReset': 'Ajuster à la fenêtre',
  'preview.zoomLevel': 'Zoom : {percent}',

  'export.summary':
    '{selected, plural, =0 {Aucune image sélectionnée} one {# sur {total} sélectionnée} other {# sur {total} sélectionnées}}',
  'export.includeSources': 'Ajouter une liste des liens (sources.txt)',
  'export.download': 'Télécharger le ZIP',
  'export.progress': 'Téléchargement de {completed} sur {total} ({size})',
  'export.packing': 'Création du fichier ZIP…',
  'export.cancel': 'Annuler',

  'notify.exportDone':
    '{count, plural, one {# image téléchargée dans {fileName}} other {# images téléchargées dans {fileName}}}',
  'notify.exportSkipped':
    '{count, plural, one {# image n’a pas pu être téléchargée et a été ignorée.} other {# images n’ont pas pu être téléchargées et ont été ignorées.}}',
  'notify.downloadDone': '{fileName} téléchargé',
  'notify.downloadFailed': 'Impossible de télécharger {name}.',
  'notify.copyFailed': 'Impossible de copier le lien.',
  'notify.dismiss': 'Fermer la notification',

  'footer.disclaimer':
    'Outil non officiel, sans lien avec Sony Interactive Entertainment. Les images appartiennent à leurs propriétaires respectifs.',
  'results.addOnsLoading': 'Recherche des DLC… {done} sur {total}',
  'results.addOnsSearching': 'Recherche des DLC…',
  'results.addOnsStop': 'Arrêter',
  'results.addOnsNotListed': 'Cette page du Store ne liste aucun DLC. Si le jeu en a, sa page PlayStation.com les liste peut-être.',
  'results.addOnsSearchElsewhere': 'Rechercher sur PlayStation.com',
};

export default frFR;
