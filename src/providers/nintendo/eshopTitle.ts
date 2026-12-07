import type {DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import {ImageCollection} from '../shared/ImageCollection.ts';
import {asArray, asIdentifier, asRecord, asText} from '../shared/json.ts';
import {decodeFlightData, readJsonValueAfterKey} from '../shared/nextJs.ts';
import {createEshopImageFromUrl} from './cdn.ts';
import {NINTENDO_HOSTS} from './hosts.ts';
import {type NintendoPlatform, readNintendoPlatform} from './platform.ts';

/**
 * Reader of the title pages of the Nintendo eShop on the web:
 * `ec.nintendo.com/<COUNTRY>/<language>/titles/<nsuid>`.
 *
 * For most countries the address redirects to the store page of the region (Nintendo.com, My
 * Nintendo Store). For others, such as Australia and New Zealand, it is a page of its own, whose
 * data has what the console eShop shows: the hero banner, the screenshots, and the hero banner
 * of each add-on. Australia sells the products of Nintendo of Europe, with the same ids, so its
 * page also gives the eShop art of a European product.
 */

/** Country and language of the web eShop that shows the products of Nintendo of Europe. */
export const EUROPE_ESHOP_COUNTRY = {country: 'AU', language: 'en'} as const;

/** An add-on of a title, as its eShop page lists it. */
export interface EshopAddOn {
	readonly nsuid: string;
	readonly name: string;
	readonly heroBannerUrl: string;
}

/** What an eShop title page shows. */
export interface EshopTitle {
	readonly name?: string;
	/** eShop id of the title in its region (`nsUid`), when the page gives it. */
	readonly nsuid?: string;
	/** Application id of the title (`applications[0].id`), the same in every region. */
	readonly applicationId?: string;
	/** Platform of the title (`labelPlatform`). */
	readonly platform?: NintendoPlatform;
	readonly heroBannerUrl?: string;
	readonly screenshotUrls: readonly string[];
	readonly addOns: readonly EshopAddOn[];
}

/**
 * URL of the eShop page of a title.
 * @param country - Country code in upper case, e.g. `AU`.
 * @param language - Language code, e.g. `en`.
 * @param nsuid - eShop id of the title in that region.
 */
export function eshopTitleUrl(country: string, language: string, nsuid: string): string {
	return `https://${NINTENDO_HOSTS.eshop}/${country.toUpperCase()}/${language.toLowerCase()}/titles/${nsuid}`;
}

/**
 * Reads the title that an eShop page describes, from its React Server Components data
 * (the `serverFragment` object: an `ApplicationItem`, a `BundleItem` or a `DlcItem`).
 * @param html - Full HTML document.
 * @returns The title, or `null` when the page is not an eShop title page.
 */
export function parseEshopTitlePage(html: string): EshopTitle | null {
	const item = asRecord(readJsonValueAfterKey(decodeFlightData(html), 'serverFragment'));
	if (!item) return null;

	const addOns = new Map<string, EshopAddOn>();
	const addAddOn = (value: unknown) => {
		const addOn = asRecord(value);
		const nsuid = asIdentifier(addOn?.nsUid);
		const heroBannerUrl = asText(addOn?.heroBannerUrl);
		if (nsuid && heroBannerUrl && !addOns.has(nsuid)) addOns.set(nsuid, {nsuid, name: asText(addOn?.formalName) ?? nsuid, heroBannerUrl});
	};
	for (const addOn of asArray(asRecord(item.dlcItems)?.items)) addAddOn(addOn);
	for (const upgrade of asArray(item.upgradeInfo)) addAddOn(asRecord(upgrade)?.upgradeDlcItem);

	const name = asText(item.formalName);
	const nsuid = asIdentifier(item.nsUid);
	const heroBannerUrl = asText(item.heroBannerUrl);
	const applicationId = asText(asRecord(asArray(item.applications)[0])?.id);
	const platform = readNintendoPlatform(item.labelPlatform);
	return {
		...(name ? {name} : {}),
		...(nsuid ? {nsuid} : {}),
		...(applicationId ? {applicationId} : {}),
		...(platform ? {platform} : {}),
		...(heroBannerUrl ? {heroBannerUrl} : {}),
		screenshotUrls: asArray(item.screenshotUrls).map(asText).filter((url): url is string => url !== undefined),
		addOns: [...addOns.values()],
	};
}

/**
 * The images of an eShop title: its hero banner (a wide cover), its screenshots and the hero
 * banner of each add-on.
 * @param title - What the page shows.
 * @param addOnPageUrl - Builds the address of the page of an add-on, from its eShop id.
 */
export function eshopTitleImages(title: EshopTitle, addOnPageUrl?: (nsuid: string) => string): DiscoveredImage[] {
	const images = new ImageCollection();
	const add = (image: DiscoveredImage | null) => {
		if (image) images.add(image);
	};
	if (title.heroBannerUrl) add(createEshopImageFromUrl(title.heroBannerUrl, {category: 'cover', variant: 'wide'}));
	for (const url of title.screenshotUrls) add(createEshopImageFromUrl(url, {category: 'screenshot'}));
	for (const {nsuid, name, heroBannerUrl} of title.addOns) {
		const addOn = {id: `dlc:${nsuid}`, name, ...(addOnPageUrl ? {pageUrl: addOnPageUrl(nsuid)} : {})};
		add(createEshopImageFromUrl(heroBannerUrl, {category: 'cover', variant: 'wide'}, {addOn}));
	}
	return images.toArray();
}
