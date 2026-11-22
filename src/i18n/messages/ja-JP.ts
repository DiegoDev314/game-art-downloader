import type { Messages } from '../types.ts';

/** Japanese catalogue. */
const jaJP: Messages = {
  'app.name': 'Game Art Downloader',
  'app.loading': '読み込み中…',
  'language.label': '言語',

  'hero.title': 'ゲームの公式画像をまとめてダウンロード',
  'hero.lead':
    'PlayStation Store または PlayStation.com のゲームページのリンクを貼り付けてください。公開されているカバー、スクリーンショット、ロゴがすべて表示され、ダウンロードする画像を選べます。',

  'search.label': 'ゲームページのリンク',
  'search.placeholder': 'https://store.playstation.com/…',
  'search.submit': '画像を探す',
  'search.cancel': 'キャンセル',
  'search.searching': '{host} を検索しています…',
  'search.supportedSites': '対応サイト：{sites}',
  'search.tryExample': '例で試す',

  'empty.title': 'ここに画像が表示されます',
  'empty.body':
    '画像は種類ごとにまとめられ、実際の縦横比で表示されます。必要な画像を選んで、1つのZIPファイルでダウンロードできます。',

  'error.title': '画像を読み込めませんでした',
  'error.invalidUrl': '有効なURLではありません。ブラウザのアドレスバーからリンクをコピーして、もう一度お試しください。',
  'error.unsupportedSite': '{host} には対応していません。PlayStation Store または PlayStation.com のリンクを使用してください。',
  'error.unsupportedPage': 'この {host} のページはゲームのページではありません。ゲーム自体のページを開き、そのリンクをコピーしてください。',
  'error.network':
    'プロキシに接続できませんでした。npm run dev または npm run preview でアプリが起動しているか、接続状況を確認してください。',
  'error.httpStatus': 'サイトからエラー {status} が返されました。リンクを確認するか、時間をおいて再度お試しください。',
  'error.invalidContent': 'サイトから画像以外のデータが送られてきました。',
  'error.noImages': 'このページには画像がありません。',
  'error.exportFailed': '選択した画像を1枚もダウンロードできませんでした。時間をおいて再度お試しください。',
  'error.aborted': 'キャンセルしました。',
  'error.unknown': '問題が発生しました。もう一度お試しください。',

  'results.count': '{count, plural, other {#枚の画像}}',
  'results.source': '{provider} で見つかりました',
  'results.openPage': 'ページを開く',
  'results.analyzing': '解像度と重複を確認中… {done} / {total}',
  'results.duplicatesHidden': '{count, plural, other {#件の重複を非表示}}',
  'results.duplicatesShown': '{count, plural, other {#件の重複を表示中}}',
  'results.showDuplicates': '表示',
  'results.hideDuplicates': '非表示',
  'results.untitled': 'タイトル不明のゲーム',

  'category.cover': 'カバー',
  'category.screenshot': 'スクリーンショット',
  'category.artwork': 'アートワーク',
  'category.logo': 'ロゴ',
  'category.other': 'その他の画像',

  'kind.cover': 'カバー',
  'kind.screenshot': 'スクリーンショット',
  'kind.artwork': 'アートワーク',
  'kind.logo': 'ロゴ',
  'kind.other': '画像',

  'variant.square': '正方形カバー',
  'variant.portrait': '縦長カバー',
  'variant.wide': 'ワイドカバー',
  'variant.fourByThree': '4:3カバー',
  'variant.edition': 'エディションカバー',
  'variant.background': '背景',
  'variant.backgroundLayer': '背景レイヤー',
  'variant.character': 'キャラクター',
  'variant.mobile': 'モバイル用',

  'section.selectAll': 'すべて選択',
  'section.deselectAll': '選択を解除',
  'section.addOn': 'DLC',
  'section.duplicates.show': '{reasons}を表示',
  'section.duplicates.hide': '{reasons}を非表示',
  'section.duplicates.onlyHidden': 'このセクションの画像はすべて非表示の重複です。',

  'image.numbered': '{name} {index}',
  'image.addOnLabel': '{addOn} · {name}',
  'image.select': '{name}をZIPに含める',
  'image.preview': '拡大表示',
  'image.open': '元画像を開く',
  'image.copyLink': 'リンクをコピー',
  'image.copied': 'コピーしました',
  'image.download': 'ダウンロード',
  'image.unavailable': 'プレビューを表示できません',
  'image.resolution': '{width} × {height}',
  'image.duplicate': '重複',
  'image.duplicateOf.identical': '「{name}」と同一のコピー',
  'image.duplicateOf.lowerResolution': '「{name}」の低解像度コピー：{keptSize}ではなく{size}',
  'duplicate.identical': '{count, plural, other {同一のコピー#件}}',
  'duplicate.lowerResolution': '{count, plural, other {低解像度のコピー#件}}',

  'preview.close': '閉じる',
  'preview.previous': '前へ',
  'preview.next': '次へ',
  'preview.position': '{current} / {total}',
  'preview.include': 'ZIPに含める',
  'preview.zoomIn': '拡大',
  'preview.zoomOut': '縮小',
  'preview.zoomReset': 'ウィンドウに合わせる',
  'preview.zoomLevel': 'ズーム: {percent}',

  'export.summary': '{selected, plural, =0 {画像が選択されていません} other {{total}枚中#枚を選択中}}',
  'export.includeSources': 'リンク一覧（sources.txt）を含める',
  'export.download': 'ZIPをダウンロード',
  'export.progress': 'ダウンロード中 {completed} / {total}（{size}）',
  'export.packing': 'ZIPファイルを作成しています…',
  'export.cancel': 'キャンセル',

  'notify.exportDone': '{count, plural, other {#枚の画像を{fileName}にダウンロードしました}}',
  'notify.exportSkipped': '{count, plural, other {#枚の画像はダウンロードできなかったため除外されました。}}',
  'notify.downloadDone': '{fileName}をダウンロードしました',
  'notify.downloadFailed': '{name}をダウンロードできませんでした。',
  'notify.copyFailed': 'リンクをコピーできませんでした。',
  'notify.dismiss': '通知を閉じる',

  'footer.disclaimer':
    '非公式ツールであり、Sony Interactive Entertainmentとは関係ありません。画像の権利は各権利者に帰属します。',
  'results.addOnsLoading': 'DLCを検索中… {done} / {total}',
  'results.addOnsSearching': 'DLCを検索中…',
  'results.addOnsStop': '停止',
  'results.addOnsNotListed': 'このストアページにはDLCが掲載されていません。DLCがある場合、PlayStation.comのゲームページに掲載されている可能性があります。',
  'results.addOnsSearchElsewhere': 'PlayStation.comで検索',
};

export default jaJP;
