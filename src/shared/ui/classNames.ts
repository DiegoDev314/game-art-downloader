/**
 * Joins class names, skipping falsy values.
 * @example classNames('a', isActive && 'b', undefined) // 'a b' when isActive
 */
export function classNames(...names: ReadonlyArray<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ');
}
