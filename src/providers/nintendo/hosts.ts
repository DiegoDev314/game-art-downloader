/** Host names of the Nintendo sites, APIs and image CDNs. */
export const NINTENDO_HOSTS = {
	/**
	 * Nintendo.com: store pages of the Americas (`/us/store/products/…`) and game pages of Europe
	 * (`/es-es/Juegos/…`). It also serves the media files of Europe (`/eu/media/images/…`).
	 */
	website: 'www.nintendo.com',
	/** Nintendo.com without `www`, which redirects to {@link NINTENDO_HOSTS.website}. */
	websiteApex: 'nintendo.com',
	/** My Nintendo Store of Europe. */
	europeStore: 'store.nintendo.com',
	/** My Nintendo Store of Japan. */
	japanStore: 'store-jp.nintendo.com',
	/** Nintendo eShop on the web, which also redirects each title to the store page of its region. */
	eshop: 'ec.nintendo.com',
	/** Search API of Nintendo of Europe (Apache Solr). */
	europeSearch: 'searching.nintendo-europe.com',
	/** Search API of Nintendo Japan. */
	japanSearch: 'search.nintendo.jp',
	/** Cloudinary CDN of Nintendo of America. */
	americasAssets: 'assets.nintendo.com',
	/** Cloudinary CDN of Nintendo of Europe. */
	europeAssets: 'assets.nintendo.eu',
	/** CDN of the eShop pictures, each one named after the SHA-256 of its file. */
	eshopImages: 'img-eshop.cdn.nintendo.net',
	/** CDN of the title metadata: the icon of each game, as the console shows it. */
	icons: 'atum-img-lp1.cdn.nintendo.net',
} as const;

/** Every image CDN of Nintendo. Nintendo.com is one too, for the media files of Europe. */
export const NINTENDO_ASSET_HOSTS: readonly string[] = [
	NINTENDO_HOSTS.eshopImages,
	NINTENDO_HOSTS.icons,
	NINTENDO_HOSTS.americasAssets,
	NINTENDO_HOSTS.europeAssets,
	NINTENDO_HOSTS.website,
];
