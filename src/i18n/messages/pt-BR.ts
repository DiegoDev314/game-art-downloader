import type { Messages } from '../types.ts';

/** Portuguese (Brazil) catalogue. */
const ptBR: Messages = {
  'app.name': 'Game Art Downloader',
  'app.loading': 'Carregando…',
  'language.label': 'Idioma',

  'hero.title': 'Baixe a arte oficial de qualquer jogo',
  'hero.lead':
    'Cole o link de um jogo da PlayStation Store ou do PlayStation.com. Você verá todas as capas, capturas de tela e logotipos publicados e poderá escolher quais baixar.',

  'search.label': 'Link da página do jogo',
  'search.placeholder': 'https://store.playstation.com/…',
  'search.submit': 'Buscar imagens',
  'search.cancel': 'Cancelar',
  'search.searching': 'Buscando em {host}…',
  'search.supportedSites': 'Funciona com {sites}.',
  'search.tryExample': 'Testar com um exemplo',

  'empty.title': 'Suas imagens vão aparecer aqui',
  'empty.body':
    'Elas ficam agrupadas por tipo e são exibidas nas proporções reais. Escolha as que quiser e baixe tudo em um único arquivo ZIP.',

  'error.title': 'Não foi possível carregar as imagens',
  'error.invalidUrl': 'Esse endereço não é válido. Copie o link da barra de endereços do navegador e tente de novo.',
  'error.unsupportedSite': '{host} não é compatível. Use um link da PlayStation Store ou do PlayStation.com.',
  'error.unsupportedPage': 'Esta página de {host} não é a página de um jogo. Abra a página do jogo e copie esse link.',
  'error.network':
    'Não foi possível conectar ao proxy. Verifique se o app está rodando com npm run dev ou npm run preview e confira sua conexão.',
  'error.httpStatus': 'O site respondeu com o erro {status}. Confira o link ou tente mais tarde.',
  'error.invalidContent': 'O site enviou algo que não é uma imagem.',
  'error.noImages': 'Esta página não contém imagens.',
  'error.exportFailed': 'Não foi possível baixar nenhuma das imagens selecionadas. Tente mais tarde.',
  'error.aborted': 'Cancelado.',
  'error.unknown': 'Algo deu errado. Tente de novo.',

  'results.count': '{count, plural, one {# imagem} other {# imagens}}',
  'results.source': 'Encontradas em {provider}',
  'results.openPage': 'Abrir página',
  'results.openSnapshot': 'Abrir captura',
  'results.snapshot': 'Captura de {date} no Internet Archive',
  'results.snapshotNear': 'Captura do Internet Archive mais próxima de {date}',
  'results.openCurrentPage': 'Abrir a página atual',
  'results.analyzing': 'Verificando resoluções e duplicatas… {done} de {total}',
  'results.duplicatesHidden': '{count, plural, one {# duplicata oculta} other {# duplicatas ocultas}}',
  'results.duplicatesShown': '{count, plural, one {# duplicata visível} other {# duplicatas visíveis}}',
  'results.showDuplicates': 'Mostrar',
  'results.hideDuplicates': 'Ocultar',
  'results.untitled': 'Jogo sem título',

  'category.cover': 'Capas',
  'category.screenshot': 'Capturas de tela',
  'category.artwork': 'Artes',
  'category.logo': 'Logotipos',
  'category.other': 'Outras imagens',

  'kind.cover': 'Capa',
  'kind.screenshot': 'Captura de tela',
  'kind.artwork': 'Arte',
  'kind.logo': 'Logotipo',
  'kind.other': 'Imagem',

  'variant.square': 'Capa quadrada',
  'variant.portrait': 'Capa vertical',
  'variant.wide': 'Capa widescreen',
  'variant.fourByThree': 'Capa 4:3',
  'variant.edition': 'Capa da edição',
  'variant.background': 'Plano de fundo',
  'variant.backgroundLayer': 'Camada de fundo',
  'variant.character': 'Personagem',
  'variant.mobile': 'Recorte para celular',

  'section.selectAll': 'Selecionar todas',
  'section.deselectAll': 'Desmarcar todas',
  'section.addOn': 'DLC',
  'section.duplicates.show': 'Mostrar {reasons}',
  'section.duplicates.hide': 'Ocultar {reasons}',
  'section.duplicates.onlyHidden': 'Todas as imagens desta seção são duplicatas ocultas.',

  'image.numbered': '{name} {index}',
  'image.addOnLabel': '{addOn} · {name}',
  'image.select': 'Incluir {name} no ZIP',
  'image.preview': 'Ampliar',
  'image.open': 'Abrir original',
  'image.copyLink': 'Copiar link',
  'image.copied': 'Link copiado',
  'image.download': 'Baixar',
  'image.unavailable': 'Prévia indisponível',
  'image.resolution': '{width} × {height}',
  'image.duplicate': 'Duplicata',
  'image.duplicateOf.identical': 'Cópia idêntica de “{name}”',
  'image.duplicateOf.lowerResolution': 'Cópia de “{name}” em resolução menor: {size} em vez de {keptSize}',
  'duplicate.identical': '{count, plural, one {# cópia idêntica} other {# cópias idênticas}}',
  'duplicate.lowerResolution': '{count, plural, one {# cópia em resolução menor} other {# cópias em resolução menor}}',

  'preview.close': 'Fechar',
  'preview.previous': 'Anterior',
  'preview.next': 'Próxima',
  'preview.position': '{current} de {total}',
  'preview.include': 'Incluir no ZIP',
  'preview.zoomIn': 'Aumentar zoom',
  'preview.zoomOut': 'Diminuir zoom',
  'preview.zoomReset': 'Ajustar à janela',
  'preview.zoomLevel': 'Zoom: {percent}',

  'export.summary':
    '{selected, plural, =0 {Nenhuma imagem selecionada} one {# de {total} selecionada} other {# de {total} selecionadas}}',
  'export.includeSources': 'Incluir uma lista de links (sources.txt)',
  'export.download': 'Baixar ZIP',
  'export.progress': 'Baixando {completed} de {total} ({size})',
  'export.packing': 'Criando o arquivo ZIP…',
  'export.cancel': 'Cancelar',

  'notify.exportDone': '{count, plural, one {# imagem baixada em {fileName}} other {# imagens baixadas em {fileName}}}',
  'notify.exportSkipped':
    '{count, plural, one {# imagem não pôde ser baixada e ficou de fora.} other {# imagens não puderam ser baixadas e ficaram de fora.}}',
  'notify.downloadDone': '{fileName} baixado',
  'notify.downloadFailed': 'Não foi possível baixar {name}.',
  'notify.copyFailed': 'Não foi possível copiar o link.',
  'notify.dismiss': 'Fechar aviso',

  'footer.disclaimer':
    'Ferramenta não oficial, sem vínculo com a Sony Interactive Entertainment. As imagens pertencem aos seus respectivos proprietários.',
  'results.addOnsLoading': 'Procurando DLC… {done} de {total}',
  'results.addOnsSearching': 'Procurando DLC…',
  'results.addOnsStop': 'Parar',
  'results.addOnsNotListed': 'Esta página da Store não lista DLC. Se o jogo tiver DLC, a página dele na PlayStation.com pode listá-los.',
  'results.addOnsSearchElsewhere': 'Pesquisar na PlayStation.com',
};

export default ptBR;
