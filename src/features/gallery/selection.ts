import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';

/** Ids of the selected images. */
export type Selection = ReadonlySet<string>;

/** Ways the selection can change. */
export type SelectionAction =
  | { readonly type: 'toggle'; readonly id: string }
  | { readonly type: 'set'; readonly ids: readonly string[]; readonly selected: boolean };

/** Pure transition function of the selection. It never mutates the previous set. */
export function selectionReducer(state: Selection, action: SelectionAction): Selection {
  const next = new Set(state);
  switch (action.type) {
    case 'toggle':
      if (!next.delete(action.id)) next.add(action.id);
      return next;
    case 'set':
      for (const id of action.ids) {
        if (action.selected) next.add(id);
        else next.delete(id);
      }
      return next;
  }
}

/**
 * Images selected when results appear: everything except uncategorised images (more likely
 * to be unrelated to the game), mobile crops (duplicates of the desktop artwork) and the art of
 * the add-ons (a game can have dozens of DLC; the user adds them section by section).
 */
export function defaultSelection(assets: readonly ImageAsset[]): Selection {
  return new Set(
    assets.filter(({ category, variant, addOn }) => category !== 'other' && variant !== 'mobile' && !addOn).map(({ id }) => id),
  );
}

/** What {@link useSelection} exposes. */
export interface SelectionState {
  readonly selected: Selection;
  readonly toggle: (id: string) => void;
  /** Selects or deselects several images at once (e.g. a whole category). */
  readonly setSelected: (ids: readonly string[], selected: boolean) => void;
}

/**
 * Selection state of a result, initialised with {@link defaultSelection}. Images added later
 * (the add-ons, which arrive after the images of the game) get the default selection too;
 * the choices already made by the user are kept.
 */
export function useSelection(assets: readonly ImageAsset[]): SelectionState {
  const [selected, dispatch] = useReducer(selectionReducer, assets, defaultSelection);
  const known = useRef<ReadonlySet<string>>(new Set(assets.map(({ id }) => id)));

  useEffect(() => {
    const added = assets.filter(({ id }) => !known.current.has(id));
    if (added.length === 0) return;
    known.current = new Set(assets.map(({ id }) => id));
    const ids = [...defaultSelection(added)];
    if (ids.length > 0) dispatch({ type: 'set', ids, selected: true });
  }, [assets]);

  const toggle = useCallback((id: string) => dispatch({ type: 'toggle', id }), []);
  const setSelected = useCallback(
    (ids: readonly string[], value: boolean) => dispatch({ type: 'set', ids, selected: value }),
    [],
  );
  return { selected, toggle, setSelected };
}
