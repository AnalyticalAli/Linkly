import { createContext, type RefObject, useContext, useLayoutEffect, useSyncExternalStore } from 'react';
import type { Link } from '../data/types';

export type Sheet =
  | { type: 'add'; urls?: string[]; source?: Link['source']; folderId?: string }
  | { type: 'actions'; linkId: string; expanded?: boolean }
  | { type: 'edit'; linkId: string }
  | { type: 'move'; linkId: string }
  | { type: 'remind'; linkId: string }
  | { type: 'folder'; folderId?: string }
  | { type: 'account' };

// The last sheet stays in place while it slides away.
let state: { open: boolean; sheet: Sheet | null; key: number } = { open: false, sheet: null, key: 0 };
const listeners = new Set<() => void>();

function set(next: typeof state) {
  state = next;
  for (const listener of listeners) listener();
}

export const SaveContext = createContext<RefObject<(() => void) | null> | null>(null);

/** What the sheet's pinned Save button does. */
export function useSheetSave(save: () => void) {
  const ref = useContext(SaveContext);
  useLayoutEffect(() => {
    if (ref) ref.current = save;
  });
}

export const openSheet = (sheet: Sheet) => set({ open: true, sheet, key: state.key + 1 });
export const closeSheet = () => set({ ...state, open: false });

export const useSheet = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => state,
    () => state,
  );
