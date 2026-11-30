import type {Messages} from './types.ts';

/** A language the interface is available in. */
export interface LocaleDefinition {
	/** BCP 47 tag, e.g. `es-ES`. */
	readonly code: string;
	/** Name of the language written in that language, shown in the language selector. */
	readonly nativeName: string;
	/** Loads the catalogue on demand, so each language is a separate chunk. */
	readonly load: () => Promise<Messages>;
}

/**
 * Supported languages, in the order they are listed in the selector.
 * To add one: create `messages/<code>.ts` (the compiler lists any missing key) and add it here.
 */
export const SUPPORTED_LOCALES = [
	{
		code: 'en-GB',
		nativeName: 'English (UK)',
		load: () => import('./messages/en-GB.ts').then(({default: messages}) => messages)
	},
	{
		code: 'en-US',
		nativeName: 'English (US)',
		load: () => import('./messages/en-US.ts').then(({default: messages}) => messages)
	},
	{
		code: 'es-ES',
		nativeName: 'Español (España)',
		load: () => import('./messages/es-ES.ts').then(({default: messages}) => messages)
	},
	{
		code: 'de-DE',
		nativeName: 'Deutsch (Deutschland)',
		load: () => import('./messages/de-DE.ts').then(({default: messages}) => messages)
	},
	{
		code: 'pt-BR',
		nativeName: 'Português (Brasil)',
		load: () => import('./messages/pt-BR.ts').then(({default: messages}) => messages)
	},
	{
		code: 'ru-RU',
		nativeName: 'Русский',
		load: () => import('./messages/ru-RU.ts').then(({default: messages}) => messages)
	},
	{
		code: 'fr-FR',
		nativeName: 'Français (France)',
		load: () => import('./messages/fr-FR.ts').then(({default: messages}) => messages)
	},
	{
		code: 'ja-JP',
		nativeName: '日本語',
		load: () => import('./messages/ja-JP.ts').then(({default: messages}) => messages)
	},
	{
		code: 'zh-CN',
		nativeName: '简体中文',
		load: () => import('./messages/zh-CN.ts').then(({default: messages}) => messages)
	},
] as const satisfies readonly LocaleDefinition[];

/** Tag of a supported language. */
export type LocaleCode = (typeof SUPPORTED_LOCALES)[number]['code'];

/** Language used when no preference matches a supported one. */
export const DEFAULT_LOCALE: LocaleCode = 'en-GB';

/** Tags of every supported language, in selector order. */
export const SUPPORTED_LOCALE_CODES: readonly LocaleCode[] = SUPPORTED_LOCALES.map(({code}) => code);

/** Tells whether a string is the exact tag of a supported language. */
export function isSupportedLocale(value: string): value is LocaleCode {
	return (SUPPORTED_LOCALE_CODES as readonly string[]).includes(value);
}

/** Definition of a supported language. */
export function getLocaleDefinition(code: LocaleCode): LocaleDefinition {
	return SUPPORTED_LOCALES.find((locale) => locale.code === code) ?? SUPPORTED_LOCALES[0];
}
