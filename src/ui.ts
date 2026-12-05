// The two full-screen tools over the desktop, Search and the Overview: only one at a time.
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { useWm } from './wm/store';

export type Panel = 'search' | 'overview';

interface Ui {
  panel: Panel | null;
  back: HTMLElement | null; // what had the keyboard before the first panel opened
  selected: string | null; // the window the Overview has selected
  open: (panel: Panel) => void;
  toggle: (panel: Panel) => void;
  /** restore: give the keyboard back to where it was (Escape); false when the caller sends it elsewhere. */
  close: (restore?: boolean) => void;
  select: (id: string | null) => void;
}

export const useUi = create<Ui>((set, get) => ({
  panel: null,
  back: null,
  selected: null,
  open: (panel) => set({
    panel,
    back: get().panel ? get().back : (document.activeElement as HTMLElement | null),
    selected: useWm.getState().state.focused,
  }),
  toggle: (panel) => (get().panel === panel ? get().close() : get().open(panel)),
  close: (restore = true) => {
    const { panel, back } = get();
    if (!panel) return;
    flushSync(() => set({ panel: null, back: null })); // nothing is inert any more when focus moves
    if (restore && back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
  },
  select: (selected) => set({ selected }),
}));

export interface ShortcutKey { key: string; code: string; ctrl: boolean; meta: boolean; alt: boolean; shift: boolean }

/** Ctrl+K or Ctrl+Space: Search. Alt+O: the Overview. (Ctrl+Alt is AltGr on many keyboards: left alone.) */
export function panelShortcut(k: ShortcutKey): Panel | null {
  if (k.shift) return null;
  if (!k.alt && (k.ctrl || k.meta) && k.key.toLowerCase() === 'k') return 'search';
  if (!k.alt && !k.meta && k.ctrl && k.code === 'Space') return 'search';
  if (k.alt && !k.ctrl && !k.meta && (k.code === 'KeyO' || k.key.toLowerCase() === 'o')) return 'overview';
  return null;
}
