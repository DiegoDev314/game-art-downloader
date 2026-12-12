/**
 * Last part of a page title that names the site or a platform rather than the game: `PS5 Games`,
 * `Nintendo Store`, `Juegos de Nintendo Switch`, `Nintendo Official Site`…
 */
const SITE_SUFFIX = /\b(?:PS[345]|PS ?VR2?|PlayStation|Nintendo|Switch|Steam|eShop|games?|juegos|jeux|spiele|giochi|jogos|store)\b|игры|ゲーム|游戏|遊戲/i;

/**
 * Removes the site suffix that page titles usually carry: everything after the first ` | `, then
 * each last ` - ` part that names the site or a platform. A dash inside the name of the game stays.
 * Only used as a fallback, when no structured title is available.
 * @example stripTitleSuffix('God of War Ragnarök - PS5 Games | PlayStation (UK)') // 'God of War Ragnarök'
 * @example stripTitleSuffix('Batman - The Telltale Series - PS4 Games') // 'Batman - The Telltale Series'
 * @param title - Raw `<title>` or `og:title` value.
 */
export function stripTitleSuffix(title: string | null): string | null {
	if (!title) return null;
	const [beforeBar = ''] = title.split(' | ');
	const parts = beforeBar.split(' - ');
	while (parts.length > 1 && SITE_SUFFIX.test(parts.at(-1) ?? '')) parts.pop();
	return parts.join(' - ').trim() || title.trim() || null;
}
