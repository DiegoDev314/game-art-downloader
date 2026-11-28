import type {ProviderResult} from '../../core/domain/ExtractionResult.ts';
import type {ExtractionContext, ImageProvider} from '../../core/ports/ImageProvider.ts';
import {eshopTitleUrl} from './eshopTitle.ts';
import {NINTENDO_HOSTS} from './hosts.ts';
import {nintendoLanguageSearch, nintendoStoreLocale} from './regionalImages.ts';
import {readAnyStorePage} from './storePages.ts';

/** Title pages: `/<COUNTRY>/<language>/titles/<nsuid>`. */
const TITLE_PATH = /^\/([a-z]{2})\/([a-z]{2})\/titles\/(\d{14})\/?$/i;

/** Xenoblade Chronicles 3 in the web eShop of Australia, used by the "Try an example" action. */
const EXAMPLE_NSUID = '70010000053337';

/**
 * Reads the title pages of the Nintendo eShop on the web (`ec.nintendo.com/AU/en/titles/<nsuid>`):
 * the hero banner, the screenshots and the hero banners of the add-ons, as the console eShop
 * shows them.
 *
 * For most countries the address redirects to the store page of the region, which the proxy
 * follows: such a page is then read like the store page it is.
 */
export class NintendoEshopProvider implements ImageProvider {
	readonly id = 'nintendo-eshop';
	readonly displayName = 'Nintendo eShop';
	readonly pageHosts: readonly string[] = [NINTENDO_HOSTS.eshop];
	readonly assetHosts: readonly string[] = [NINTENDO_HOSTS.eshopImages];

	exampleUrl(): string {
		return eshopTitleUrl('AU', 'en', EXAMPLE_NSUID);
	}

	canHandle(url: URL): boolean {
		return url.hostname === NINTENDO_HOSTS.eshop && TITLE_PATH.test(url.pathname);
	}

	async extract(url: URL, context: ExtractionContext): Promise<ProviderResult> {
		const [, country = '', language = '', nsuid = ''] = TITLE_PATH.exec(url.pathname) ?? [];
		const html = await context.http.getText(eshopTitleUrl(country, language, nsuid), {signal: context.signal});
		const page = await readAnyStorePage(html, context, (addOnNsuid) => eshopTitleUrl(country, language, addOnNsuid));
		return {
			title: page.title,
			images: page.images,
			...nintendoLanguageSearch({applicationId: page.applicationId, platform: page.platform}, nintendoStoreLocale(country, language)),
		};
	}
}
