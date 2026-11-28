/**
 * Builders of small pages and API answers shaped like the real ones of the Nintendo sites
 * (measured in November 2026), for the tests of the Nintendo providers.
 */

/** A SHA-256 name made of one repeated hexadecimal digit, e.g. `hash('a')`. */
export const hash = (digit: string): string => digit.repeat(64);

export const ESHOP_CDN = 'https://img-eshop.cdn.nintendo.net/i';
export const AMERICAS_CDN = 'https://assets.nintendo.com/image/upload';
export const EUROPE_MEDIA = 'https://www.nintendo.com/eu/media/images';

/** `<script id="__NEXT_DATA__">` of a Next.js page. */
function nextDataScript(pageProps: object): string {
	return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({props: {pageProps}, page: '/[locale]/[...page]'})}</script>`;
}

/** A store page of the Americas: Xenoblade Chronicles 3 with one add-on and one cross-sell product. */
export function americasStorePage(): string {
	const product = {
		__typename: 'Product',
		sku: '7100053336',
		nsuid: '70010000053336',
		name: 'Xenoblade Chronicles™ 3',
		urlKey: 'xenoblade-chronicles-3-switch',
		applicationId: '010074f013262000',
		platform: {__typename: 'Platform', label: 'Nintendo Switch', code: 'NINTENDO_SWITCH'},
		productImage: {__typename: 'CloudinaryAsset', publicId: `store/software/switch/70010000053336/${hash('1')}`, resourceType: 'image', type: 'upload'},
		'productImage({"shape":"square"})': {
			__typename: 'CloudinaryAsset',
			url: 'https://assets.nintendo.com/image/fetch/q_auto/f_auto/https://atum-img-lp1.cdn.nintendo.net/i/c/b78e3e69ee654241838f5ba896e6d83f_1024',
		},
		productGallery: [
			{__typename: 'CloudinaryAsset', publicId: `/store/software/switch/70010000053336/Video/${hash('9')}`, resourceType: 'video', type: 'upload'},
			{__typename: 'CloudinaryAsset', publicId: `store/software/switch/70010000053336/${hash('2')}`, resourceType: 'image', type: 'upload'},
			{__typename: 'CloudinaryAsset', publicId: `store/software/switch/70010000053336/${hash('3')}`, resourceType: 'image', type: 'upload'},
		],
		downloadableContents: [{__ref: 'Product:{"sku":"7500035312"}'}],
		crossSellProducts: [{__ref: 'Product:{"sku":"7100088832"}'}],
	};
	const addOn = {
		__typename: 'Product',
		sku: '7500035312',
		nsuid: '70050000035312',
		name: 'DLC Wave 1',
		dlcType: {__typename: 'DlcType', label: 'Individual', code: 'INDIVIDUAL'},
		'url({"relative":true})': '/us/store/products/dlc-wave-1-switch/',
		productImage: {__typename: 'CloudinaryAsset', publicId: `store/software/switch/70050000035312/${hash('4')}`, resourceType: 'image', type: 'upload'},
	};
	const crossSell = {
		__typename: 'Product',
		sku: '7100088832',
		nsuid: '70010000088832',
		name: 'Another game',
		productImage: {__typename: 'CloudinaryAsset', publicId: `store/software/switch/70010000088832/${hash('5')}`, resourceType: 'image', type: 'upload'},
	};
	const pageProps = {
		analytics: {product: {name: 'Xenoblade Chronicles™ 3', sku: '7100053336', nsuid: '70010000053336'}},
		initialApolloState: {
			ROOT_QUERY: {__typename: 'Query'},
			'Product:{"sku":"7100053336"}': product,
			'Product:{"sku":"7500035312"}': addOn,
			'Product:{"sku":"7100088832"}': crossSell,
		},
	};
	return `<html lang="en"><head><meta property="og:title" content="Xenoblade Chronicles 3"/></head><body>${nextDataScript(pageProps)}</body></html>`;
}

/** A game page of Europe, with the kinds of media files that the real pages mention. */
export function europeGamePage(): string {
	const folder = `${EUROPE_MEDIA}/08_content_images/games_6/nintendo_switch_7/nswitch_xenobladechronicles3_1`;
	const screenshots = `${EUROPE_MEDIA}/06_screenshots/games_5/nintendo_switch_6/nswitch_xenobladechronicles3`;
	return `<html lang="es"><head>
	<title>Xenoblade Chronicles 3 | Juegos de Nintendo Switch | Juegos | Nintendo ES</title>
	<link rel="icon" href="${EUROPE_MEDIA}/01_website_elements/icons/favicon.png">
	<meta property="og:image" content="${EUROPE_MEDIA}/10_share_images/games_15/nintendo_switch_4/2x1_NSwitch_XenobladeChronicles3_image1600w.jpg">
	</head><body>
	<img src="${EUROPE_MEDIA}/10_share_images/games_15/nintendo_switch_4/2x1_NSwitch_XenobladeChronicles3.jpg" alt="">
	<img src="${EUROPE_MEDIA}/10_share_images/games_15/nintendo_switch_4/2x1_NSwitch_XenobladeChronicles3_image1280w.jpg" alt="">
	<img data-xs="${screenshots}/NSwitch_XenobladeChronicles3_01.jpg" src="${screenshots}/NSwitch_XenobladeChronicles3_01_TM_Standard.jpg" alt="">
	<img src="${folder}/XenobladeChronicles3_Char_Carousel_Noah.png" alt="">
	<img src="${folder}/XenobladeChronicles3_Intro_BG.jpg" alt="">
	<img src="${folder}/XenobladeChronicles3_Separator_Left_Dark.png" alt="">
	<img src="${folder}/XenobladeChronicles3_ExpansionPass_Wave1_ES_image950w.jpg" alt="">
	<script>var gallery = {"image":"${folder.replaceAll('/', '\\/')}\\/XenobladeChronicles3_FightLive_Agnus_Scr_01.jpg"};</script>
	<img src="${EUROPE_MEDIA}/10_share_images/portals_3/2x1_SuperMarioHub_image500w.jpg" alt="">
	<img src="${folder}/XenobladeChronicles3_Loop.gif" alt="">
	</body></html>`;
}

/** Answer of the search API of Nintendo of Europe with one game document. */
export function europeSearchAnswer(document: object = xenobladeDocument()): string {
	return JSON.stringify({responseHeader: {status: 0}, response: {numFound: 1, start: 0, docs: [document]}});
}

/** The document of Xenoblade Chronicles 3 in the search API. */
export function xenobladeDocument(): object {
	return {
		fs_id: '2168340',
		title: 'Xenoblade Chronicles 3',
		type: 'GAME',
		nsuid_txt: ['70070000014696', '70010000053337'],
		application_id_s: '010074f013262000',
		originally_for_t: 'HAC',
		url: '/es-es/Juegos/Juegos-de-Nintendo-Switch/Xenoblade-Chronicles-3-2168340.html',
		image_url: `${EUROPE_MEDIA}/11_square_images/games_18/nintendo_switch_5/1x1_NSwitch_XenobladeChronicles3_image500w.jpg`,
		image_url_sq_s: `${EUROPE_MEDIA}/11_square_images/games_18/nintendo_switch_5/1x1_NSwitch_XenobladeChronicles3_image500w.jpg`,
		image_url_h2x1_s: `${EUROPE_MEDIA}/10_share_images/games_15/nintendo_switch_4/2x1_NSwitch_XenobladeChronicles3_image500w.jpg`,
		wishlist_email_square_image_url_s: `${EUROPE_MEDIA}/11_square_images/games_18/nintendo_switch_5/1x1_NSwitch_XenobladeChronicles3_square_image_wishlist.jpg`,
	};
}

/** A title page of the web eShop, with its data in a React Server Components payload. */
export function eshopTitlePage(item: object = xenobladeEshopItem()): string {
	const payload = `1:"$Sreact.fragment"\n27:${JSON.stringify(['$', '$L6e', null, {params: {country: 'AU', lang: 'en'}, serverFragment: item}])}\n`;
	return `<html lang="en"><head><title>Xenoblade Chronicles 3 / eShop Download / Nintendo eShop</title></head><body>
	<script>(self.__next_f=self.__next_f||[]).push([0])</script>
	<script>self.__next_f.push([1,${JSON.stringify(payload.slice(0, 40))}])</script>
	<script>self.__next_f.push([1,${JSON.stringify(payload.slice(40))}])</script>
	</body></html>`;
}

/** The eShop data of Xenoblade Chronicles 3 in Australia: a bundle, an add-on and an upgrade. */
export function xenobladeEshopItem(): object {
	return {
		__typename: 'ApplicationItem',
		formalName: 'Xenoblade Chronicles 3',
		labelPlatform: 'HAC',
		nsUid: 70010000053337,
		applications: [{id: '010074f013262000', __typename: 'Application'}],
		includedBundleItems: [{nsUid: 70070000014696, __typename: 'BundleItem', formalName: 'Xenoblade Chronicles 3 + Expansion Pass', heroBannerUrl: `${ESHOP_CDN}/${hash('e')}.jpg`}],
		dlcItems: {items: [{nsUid: 70070000014695, __typename: 'BundleItem', formalName: 'Xenoblade Chronicles 3 Expansion Pass', heroBannerUrl: `${ESHOP_CDN}/${hash('d')}.jpg`}]},
		upgradeInfo: [{
			__typename: 'UpgradeInfo',
			upgradeDlcItem: {__typename: 'DlcItem', nsUid: 70050000074399, formalName: 'Xenoblade Chronicles 3 – Nintendo Switch 2 Edition Upgrade Pack', heroBannerUrl: `${ESHOP_CDN}/${hash('c')}.jpg`},
		}],
		description: 'Text with {braces} and "quotes" inside',
		heroBannerUrl: `${ESHOP_CDN}/${hash('a')}.jpg`,
		screenshotUrls: [`${ESHOP_CDN}/${hash('b')}.jpg`, `${ESHOP_CDN}/${hash('2')}.jpg`],
		movies: [],
	};
}

/** A product page of the European store (Next.js front end of Salesforce Commerce Cloud). */
export function europeStorePage(product: object = xenobladeStoreProduct()): string {
	return `<html lang="es"><head><title>Xenoblade Chronicles 3 - Nintendo Store</title></head><body>${nextDataScript({product, pageType: 'product'})}</body></html>`;
}

/** The product of Xenoblade Chronicles 3 in the European store. */
export function xenobladeStoreProduct(): object {
	return {
		_type: 'product',
		id: '70010000053337',
		name: 'Xenoblade Chronicles 3',
		c_applicationId: '010074f013262000',
		c_productTileImage: 'MNS/NOE/70010000053337/1.1_ProductTile_Switch_XenobladeChronicles3_KeyArt_enNOE',
		c_productImages: JSON.stringify([
			'MNS/NOE/70010000053337/1.1_ProductTile_Switch_XenobladeChronicles3_KeyArt_enNOE',
			`Switch/NCMS/NOE/70010000053337/screenshots/${hash('b')}`,
			'hnfitfa0ru09j4fodasp',
		]),
	};
}

/** The waiting room that the European store sometimes shows instead of the product. */
export const WAITING_ROOM_PAGE = '<html lang="en"><body><script>document.location.href = "https://queue-noe.nintendo.com/";</script></body></html>';

/** A product page of the Japanese store, with the eShop pictures copied to its catalogue. */
export function japanStorePage(): string {
	const catalogue = 'https://store-jp.nintendo.com/on/demandware.static/-/Sites-all-master-catalog/ja_JP';
	return `<html lang="ja"><head>
	<meta property="og:title" content="Xenoblade3 (ゼノブレイド3)"/>
	<meta property="og:image" content="https:\\u002F\\u002Fstore-jp.nintendo.com\\u002Fdw\\u002Fimage\\u002Fv2\\u002FBFGJ_PRD\\u002Fon\\u002Fdemandware.static\\u002F-\\u002FSites-all-master-catalog\\u002Fja_JP\\u002Fdw3f3ba675\\u002Fproducts\\u002FD70010000053335\\u002FheroBanner\\u002F${hash('a')}.jpg"/>
	</head><body>
	<img src="${catalogue}/dw3f3ba675/products/D70010000053335/heroBanner/${hash('a')}.jpg" alt="">
	<img src="${catalogue}/dw769b1153/products/D70010000053335/screenShot/${hash('b')}.jpg" alt="">
	<img src="${catalogue}/dw22522b05/products/D70010000053335/screenShot/${hash('c')}.jpg" alt="">
	<img src="https://store-jp.nintendo.com/on/demandware.static/-/Library-Sites-MNSSharedLibrary/ja_JP/dwd5ebdff8/headerBanner/PC.png" alt="">
	<script>window.__product = {"id":"D70010000053335","c_applicationId":"010074f013262000","c_roms":["010074f013262000"]};</script>
	</body></html>`;
}

/** Answer of the search API of Nintendo Japan: an edition with a similar name, then the game. */
export function japanSearchAnswer(): string {
	return JSON.stringify({
		result: {
			total: 2,
			items: [
				{id: '70010000122695', nsuid: '70010000122695', title: 'Xenoblade3 (ゼノブレイド3) Nintendo Switch 2 Edition', iurl: hash('7'), siurl: hash('8'), sslurl: [hash('9')]},
				{id: '70010000053335', nsuid: '70010000053335', title: 'Xenoblade3 (ゼノブレイド3)', iurl: hash('a'), siurl: hash('f'), sslurl: [hash('b'), hash('d')]},
			],
		},
	});
}
