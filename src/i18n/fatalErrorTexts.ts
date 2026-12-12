import {DEFAULT_LOCALE, type LocaleCode, SUPPORTED_LOCALE_CODES} from './locales.ts';
import {resolveLocale} from './resolveLocale.ts';

/** Texts of the page shown when the application stops on an unexpected error. */
export interface FatalErrorTexts {
	readonly title: string;
	readonly body: string;
	readonly reload: string;
}

/**
 * The texts of the error page, in every language of the interface. They live here, not in the
 * catalogues, because the error page must work when a catalogue cannot be loaded.
 */
const FATAL_ERROR_TEXTS: Readonly<Record<LocaleCode, FatalErrorTexts>> = {
	'en-GB': {
		title: 'Something went wrong',
		body: 'The page stopped because of an unexpected error. Reload it to try again; your preferences are kept.',
		reload: 'Reload the page',
	},
	'en-US': {
		title: 'Something went wrong',
		body: 'The page stopped because of an unexpected error. Reload it to try again; your preferences are kept.',
		reload: 'Reload the page',
	},
	'es-ES': {
		title: 'Algo ha fallado',
		body: 'La página se ha detenido por un error inesperado. Recárgala para volver a intentarlo; tus preferencias se conservan.',
		reload: 'Recargar la página',
	},
	'de-DE': {
		title: 'Etwas ist schiefgelaufen',
		body: 'Die Seite wurde wegen eines unerwarteten Fehlers angehalten. Lade sie neu, um es erneut zu versuchen; deine Einstellungen bleiben erhalten.',
		reload: 'Seite neu laden',
	},
	'pt-BR': {
		title: 'Algo deu errado',
		body: 'A página parou por causa de um erro inesperado. Recarregue para tentar de novo; suas preferências são mantidas.',
		reload: 'Recarregar a página',
	},
	'ru-RU': {
		title: 'Что-то пошло не так',
		body: 'Страница остановилась из-за непредвиденной ошибки. Перезагрузите её, чтобы повторить попытку; ваши настройки сохранятся.',
		reload: 'Перезагрузить страницу',
	},
	'fr-FR': {
		title: 'Une erreur s’est produite',
		body: 'La page s’est arrêtée à cause d’une erreur inattendue. Rechargez-la pour réessayer ; vos préférences sont conservées.',
		reload: 'Recharger la page',
	},
	'ja-JP': {
		title: '問題が発生しました',
		body: '予期しないエラーのため、ページが停止しました。ページを再読み込みして、もう一度お試しください。設定は保持されます。',
		reload: 'ページを再読み込み',
	},
	'zh-CN': {
		title: '出了点问题',
		body: '页面因意外错误而停止。请重新加载页面后重试；你的偏好设置会保留。',
		reload: '重新加载页面',
	},
};

/**
 * The texts of the error page in the best language for the user.
 * @param preferred - Language tags in order of preference: the language of the page, then those
 *   of the browser.
 */
export function fatalErrorTexts(preferred: readonly string[]): FatalErrorTexts {
	return FATAL_ERROR_TEXTS[resolveLocale(preferred, SUPPORTED_LOCALE_CODES, DEFAULT_LOCALE)];
}
