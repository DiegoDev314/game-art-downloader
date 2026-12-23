import type {LocaleCode} from '../src/i18n/locales.ts';
import {resolveLocale} from '../src/i18n/resolveLocale.ts';

/** Texts that the desktop shell shows itself, outside the page. */
export interface DesktopTexts {
	readonly cut: string;
	readonly copy: string;
	readonly paste: string;
	readonly selectAll: string;
	/** `{version}` is replaced with the new version. */
	readonly updateAvailable: string;
	readonly updateDetail: string;
	readonly download: string;
	readonly later: string;
}

const TEXTS: Readonly<Record<LocaleCode, DesktopTexts>> = {
	'en-GB': {
		cut: 'Cut', copy: 'Copy', paste: 'Paste', selectAll: 'Select all',
		updateAvailable: 'Version {version} is available',
		updateDetail: 'Stores change their pages, so older versions can stop finding images.',
		download: 'Open the download page', later: 'Later',
	},
	'en-US': {
		cut: 'Cut', copy: 'Copy', paste: 'Paste', selectAll: 'Select all',
		updateAvailable: 'Version {version} is available',
		updateDetail: 'Stores change their pages, so older versions can stop finding images.',
		download: 'Open the download page', later: 'Later',
	},
	'es-ES': {
		cut: 'Cortar', copy: 'Copiar', paste: 'Pegar', selectAll: 'Seleccionar todo',
		updateAvailable: 'La versión {version} está disponible',
		updateDetail: 'Las tiendas cambian sus páginas, así que las versiones antiguas pueden dejar de encontrar imágenes.',
		download: 'Abrir la página de descarga', later: 'Más tarde',
	},
	'de-DE': {
		cut: 'Ausschneiden', copy: 'Kopieren', paste: 'Einfügen', selectAll: 'Alles auswählen',
		updateAvailable: 'Version {version} ist verfügbar',
		updateDetail: 'Die Stores ändern ihre Seiten, daher finden ältere Versionen möglicherweise keine Bilder mehr.',
		download: 'Download-Seite öffnen', later: 'Später',
	},
	'pt-BR': {
		cut: 'Recortar', copy: 'Copiar', paste: 'Colar', selectAll: 'Selecionar tudo',
		updateAvailable: 'A versão {version} está disponível',
		updateDetail: 'As lojas mudam suas páginas, então versões antigas podem deixar de encontrar imagens.',
		download: 'Abrir a página de download', later: 'Mais tarde',
	},
	'ru-RU': {
		cut: 'Вырезать', copy: 'Копировать', paste: 'Вставить', selectAll: 'Выделить всё',
		updateAvailable: 'Доступна версия {version}',
		updateDetail: 'Магазины меняют свои страницы, поэтому старые версии могут перестать находить изображения.',
		download: 'Открыть страницу загрузки', later: 'Позже',
	},
	'fr-FR': {
		cut: 'Couper', copy: 'Copier', paste: 'Coller', selectAll: 'Tout sélectionner',
		updateAvailable: 'La version {version} est disponible',
		updateDetail: 'Les boutiques modifient leurs pages : les anciennes versions peuvent ne plus trouver les images.',
		download: 'Ouvrir la page de téléchargement', later: 'Plus tard',
	},
	'ja-JP': {
		cut: '切り取り', copy: 'コピー', paste: '貼り付け', selectAll: 'すべて選択',
		updateAvailable: 'バージョン {version} が利用できます',
		updateDetail: 'ストアのページは変更されるため、古いバージョンでは画像が見つからなくなることがあります。',
		download: 'ダウンロードページを開く', later: '後で',
	},
	'zh-CN': {
		cut: '剪切', copy: '复制', paste: '粘贴', selectAll: '全选',
		updateAvailable: '版本 {version} 已可用',
		updateDetail: '商店会更改页面，旧版本可能无法再找到图片。',
		download: '打开下载页面', later: '稍后',
	},
};

const LOCALES = Object.keys(TEXTS) as LocaleCode[];

/**
 * Texts in the best supported language.
 * @param preferred - Language tags by decreasing preference; empty ones are ignored.
 */
export function desktopTexts(preferred: readonly string[]): DesktopTexts {
	return TEXTS[resolveLocale(preferred.filter(Boolean), LOCALES, 'en-GB')];
}
