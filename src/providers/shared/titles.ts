/**
 * Removes the site suffix that page titles usually carry.
 * Only used as a fallback, when no structured title is available.
 * @example stripTitleSuffix('God of War Ragnarök - PS5 Games | PlayStation (UK)') // 'God of War Ragnarök'
 * @param title - Raw `<title>` or `og:title` value.
 */
export function stripTitleSuffix(title: string | null): string | null {
  if (!title) return null;
  const [beforeBar = ''] = title.split(' | ');
  const [beforeDash = ''] = beforeBar.split(' - ');
  return beforeDash.trim() || title.trim() || null;
}
