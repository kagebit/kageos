import { create } from 'zustand';
import { HOME, Vfs } from './core';
import { openStorage, type Storage } from './persist';

interface VfsStore {
  fs: Vfs;
  version: number; // bumps on every change so views re-read the tree
  storage: Storage['mode'];
  warning?: string;
  ready: boolean;
  /** Run a change on the file system, then refresh the views and save (debounced). */
  mutate: <T>(fn: (fs: Vfs) => T) => T;
}

let backend: Storage | null = null;
const SAVE_FAILED = 'Your files could not be saved in this browser (storage full or blocked): changes are kept in memory only until the page reloads.';
const OPEN_TIMEOUT = 2000; // IndexedDB that never answers must not leave a blank page
const OTHER_TAB = 'kageOS is open in another tab and saved there: your unsaved changes here may overwrite that. Use one tab.';
let timer: ReturnType<typeof setTimeout> | undefined;
// Unsaved changes in this tab. A tab with none must not write on close: it would put an old copy of the disk
// back over what another tab saved in the meantime.
let pending = false;
// Tabs of this site tell each other when they saved (in the browser, no network), so an idle tab reloads.
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('kageos-disk');
const saveNow = (fs: Vfs) => {
  clearTimeout(timer);
  if (!pending || !backend) return;
  pending = false;
  backend.save(fs).then(() => tabs?.postMessage('saved'), () => { pending = true; useVfs.setState({ storage: 'memory', warning: SAVE_FAILED }); }); // full or blocked: say so
};
const saveSoon = (fs: Vfs) => {
  pending = true;
  clearTimeout(timer);
  timer = setTimeout(() => saveNow(fs), 250);
};

export const useVfs = create<VfsStore>((set, get) => ({
  fs: Vfs.seeded(),
  version: 0,
  storage: 'memory',
  ready: false,
  mutate: (fn) => {
    try {
      return fn(get().fs);
    } finally {
      set((s) => ({ version: s.version + 1 }));
      saveSoon(get().fs);
    }
  },
}));

export async function initVfs(): Promise<void> {
  backend = await Promise.race([openStorage(), new Promise<null>((ok) => setTimeout(() => ok(null), OPEN_TIMEOUT))]) ?? await openStorage(undefined);
  const fs = await backend.load();
  useVfs.setState({ fs, storage: backend.mode, warning: backend.warning, ready: true, version: useVfs.getState().version + 1 });
  // Notes writes what is being typed on pagehide as well; a microtask later, this saves the disk if anything changed.
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => queueMicrotask(() => saveNow(useVfs.getState().fs)));
  if (tabs) tabs.onmessage = async () => {
    if (pending || !backend) { useVfs.setState({ warning: OTHER_TAB }); return; }
    try { const fresh = await backend.load(); useVfs.setState((s) => ({ fs: fresh, version: s.version + 1 })); } catch { /* keep what is shown */ }
  };
}

/** Where Files should open next (set by the Terminal's open command). */
export const useFilesNav = create<{ path: string; select?: string; seq: number; go: (path: string, select?: string) => void; cut: string | null; setCut: (p: string | null) => void }>((set) => ({
  path: HOME,
  seq: 0,
  go: (path, select) => set((s) => ({ path, select, seq: s.seq + 1 })),
  cut: null,
  setCut: (cut) => set({ cut }),
}));
