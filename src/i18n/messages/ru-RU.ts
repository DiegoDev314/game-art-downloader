import type { Messages } from '../types.ts';

/** Russian catalogue. */
const ruRU: Messages = {
  'app.name': 'Game Art Downloader',
  'app.loading': 'Загрузка…',
  'language.label': 'Язык',

  'hero.title': 'Официальные изображения любой игры',
  'hero.lead':
    'Вставьте ссылку на игру в PlayStation Store или на PlayStation.com. Вы увидите все опубликованные обложки, скриншоты и логотипы и сможете выбрать, какие скачать.',

  'search.label': 'Ссылка на страницу игры',
  'search.placeholder': 'https://store.playstation.com/…',
  'search.submit': 'Найти изображения',
  'search.cancel': 'Отмена',
  'search.searching': 'Ищем на {host}…',
  'search.supportedSites': 'Поддерживаются {sites}.',
  'search.tryExample': 'Попробовать на примере',

  'empty.title': 'Здесь появятся изображения',
  'empty.body':
    'Они сгруппированы по типу и показаны в реальных пропорциях. Выберите нужные и скачайте их одним ZIP-архивом.',

  'error.title': 'Не удалось загрузить изображения',
  'error.invalidUrl':
    'Это не похоже на адрес сайта. Скопируйте ссылку из адресной строки браузера и попробуйте ещё раз.',
  'error.unsupportedSite': '{host} не поддерживается. Используйте ссылку на PlayStation Store или PlayStation.com.',
  'error.unsupportedPage': 'Эта страница {host} не является страницей игры. Откройте страницу самой игры и скопируйте её ссылку.',
  'error.network':
    'Не удалось подключиться к прокси. Убедитесь, что приложение запущено командой npm run dev или npm run preview, и проверьте подключение.',
  'error.httpStatus': 'Сайт ответил ошибкой {status}. Проверьте ссылку или повторите попытку позже.',
  'error.invalidContent': 'Сайт прислал данные, которые не являются изображением.',
  'error.noImages': 'На этой странице нет изображений.',
  'error.exportFailed': 'Не удалось скачать ни одно из выбранных изображений. Повторите попытку позже.',
  'error.aborted': 'Отменено.',
  'error.unknown': 'Что-то пошло не так. Повторите попытку.',

  'results.count':
    '{count, plural, one {# изображение} few {# изображения} many {# изображений} other {# изображения}}',
  'results.source': 'Найдено на {provider}',
  'results.openPage': 'Открыть страницу',
  'results.openSnapshot': 'Открыть снимок',
  'results.snapshot': 'Снимок от {date} из Internet Archive',
  'results.snapshotNear': 'Ближайший к {date} снимок из Internet Archive',
  'results.openCurrentPage': 'Открыть текущую страницу',
  'results.analyzing': 'Проверка разрешения и дубликатов… {done} из {total}',
  'results.duplicatesHidden':
    '{count, plural, one {# дубликат скрыт} few {# дубликата скрыто} many {# дубликатов скрыто} other {# дубликата скрыто}}',
  'results.duplicatesShown':
    '{count, plural, one {# дубликат показан} few {# дубликата показано} many {# дубликатов показано} other {# дубликата показано}}',
  'results.showDuplicates': 'Показать',
  'results.hideDuplicates': 'Скрыть',
  'results.untitled': 'Игра без названия',

  'category.cover': 'Обложки',
  'category.screenshot': 'Скриншоты',
  'category.artwork': 'Арты',
  'category.logo': 'Логотипы',
  'category.other': 'Другие изображения',

  'kind.cover': 'Обложка',
  'kind.screenshot': 'Скриншот',
  'kind.artwork': 'Арт',
  'kind.logo': 'Логотип',
  'kind.other': 'Изображение',

  'variant.square': 'Квадратная обложка',
  'variant.portrait': 'Вертикальная обложка',
  'variant.wide': 'Широкоформатная обложка',
  'variant.fourByThree': 'Обложка 4:3',
  'variant.edition': 'Обложка издания',
  'variant.background': 'Фон',
  'variant.backgroundLayer': 'Слой фона',
  'variant.character': 'Персонаж',
  'variant.mobile': 'Мобильная версия',

  'section.selectAllOf': 'Выбрать все изображения раздела «{name}»',
  'section.addOn': 'DLC',
  'section.addOnPage': 'Открыть страницу {name} в Store',
  'section.duplicates.show': 'Показать: {reasons}',
  'section.duplicates.hide': 'Скрыть: {reasons}',
  'section.duplicates.onlyHidden': 'Все изображения в этом разделе — скрытые дубликаты.',

  'image.numbered': '{name} {index}',
  'image.addOnLabel': '{addOn} · {name}',
  'image.select': 'Добавить «{name}» в ZIP',
  'image.preview': 'Увеличить',
  'image.open': 'Открыть оригинал',
  'image.copyLink': 'Копировать ссылку',
  'image.copied': 'Ссылка скопирована',
  'image.download': 'Скачать',
  'image.unavailable': 'Предпросмотр недоступен',
  'image.resolution': '{width} × {height}',
  'image.duplicate': 'Дубликат',
  'image.duplicateOf.identical': 'Точная копия «{name}»',
  'image.duplicateOf.lowerResolution': 'Копия «{name}» в меньшем разрешении: {size} вместо {keptSize}',
  'duplicate.identical':
    '{count, plural, one {# точная копия} few {# точные копии} many {# точных копий} other {# точной копии}}',
  'duplicate.lowerResolution':
    '{count, plural, one {# копия в меньшем разрешении} few {# копии в меньшем разрешении} many {# копий в меньшем разрешении} other {# копии в меньшем разрешении}}',

  'preview.close': 'Закрыть',
  'preview.previous': 'Предыдущее',
  'preview.next': 'Следующее',
  'preview.position': '{current} из {total}',
  'preview.include': 'Добавить в ZIP',
  'preview.zoomIn': 'Увеличить',
  'preview.zoomOut': 'Уменьшить',
  'preview.zoomReset': 'По размеру окна',
  'preview.zoomLevel': 'Масштаб: {percent}',

  'export.summary': '{selected, plural, =0 {Ничего не выбрано} other {Выбрано # из {total}}}',
  'export.includeSources': 'Добавить список ссылок (sources.txt)',
  'export.download': 'Скачать ZIP',
  'export.progress': 'Скачивание: {completed} из {total} ({size})',
  'export.packing': 'Создаём ZIP-архив…',
  'export.cancel': 'Отмена',

  'notify.exportDone':
    '{count, plural, one {В архив {fileName} добавлено # изображение} few {В архив {fileName} добавлено # изображения} many {В архив {fileName} добавлено # изображений} other {В архив {fileName} добавлено # изображения}}',
  'notify.exportSkipped':
    '{count, plural, one {# изображение не удалось скачать, оно пропущено.} few {# изображения не удалось скачать, они пропущены.} many {# изображений не удалось скачать, они пропущены.} other {# изображения не удалось скачать, они пропущены.}}',
  'notify.downloadDone': 'Файл {fileName} скачан',
  'notify.downloadFailed': 'Не удалось скачать «{name}».',
  'notify.copyFailed': 'Не удалось скопировать ссылку.',
  'notify.dismiss': 'Закрыть уведомление',

  'footer.disclaimer':
    'Неофициальный инструмент, не связан с Sony Interactive Entertainment. Изображения принадлежат их правообладателям.',

  'section.selectedCount': 'Выбрано {selected} из {total}',
  'section.selectedFraction': '{selected}/{total}',
  'preview.compare.this': 'Это изображение',
  'preview.compare.kept': 'Оставленное изображение',
  'preview.compare.stop': 'Вернуться к изображению',
  'preview.compare.kept.action': 'Сравнить с оставленным',
  'toolbar.game': 'Игра',
  'toolbar.addOns': 'DLC',
  'toolbar.expandAddOns': 'Развернуть DLC',
  'toolbar.collapseAddOns': 'Свернуть DLC',
  'toolbar.sortBy': 'Сортировка',
  'toolbar.share': 'Поделиться ссылкой',
  'sort.aspectRatio': 'Пропорции (сначала широкие)',
  'sort.resolution': 'Разрешение (сначала большие)',
  'sort.page': 'Порядок страницы',
  'notify.linkShared': 'Ссылка на этот результат скопирована',
  'results.addOnsLoading': 'Поиск DLC… {done} из {total}',
  'results.addOnsSearching': 'Поиск DLC…',
  'results.addOnsStop': 'Остановить',
  'results.addOnsNotListed': 'На этой странице Store нет списка DLC. Если у игры есть DLC, их может показать её страница на PlayStation.com.',
  'results.addOnsSearchElsewhere': 'Искать на PlayStation.com',
  'index.label': 'Разделы результата',
  'index.title': 'Оглавление ({count})',
  'index.game': 'Игра',
  'index.addOns': 'DLC',
  'index.open': 'Показать оглавление (разделов: {count})',
  'index.close': 'Свернуть оглавление',
};

export default ruRU;
