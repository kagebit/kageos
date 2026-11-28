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
let timer: ReturnType<typeof setTimeout> | undefined;
const saveSoon = (fs: Vfs) => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    backend?.save(fs).catch(() => useVfs.setState({ storage: 'memory', warning: SAVE_FAILED })); // full or blocked: say so
  }, 250);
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
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { backend?.save(useVfs.getState().fs).catch(() => {}); });
}

/** Where Files should open next (set by the Terminal's open command). */
export const useFilesNav = create<{ path: string; select?: string; seq: number; go: (path: string, select?: string) => void; cut: string | null; setCut: (p: string | null) => void }>((set) => ({
  path: HOME,
  seq: 0,
  go: (path, select) => set((s) => ({ path, select, seq: s.seq + 1 })),
  cut: null,
  setCut: (cut) => set({ cut }),
}));
