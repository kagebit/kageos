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
let timer: ReturnType<typeof setTimeout> | undefined;
const saveSoon = (fs: Vfs) => {
  clearTimeout(timer);
  timer = setTimeout(() => { void backend?.save(fs); }, 250);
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
  backend = await openStorage();
  const fs = await backend.load();
  useVfs.setState({ fs, storage: backend.mode, warning: backend.warning, ready: true, version: useVfs.getState().version + 1 });
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { void backend?.save(useVfs.getState().fs); });
}

/** Where Files should open next (set by the Terminal's open command). */
export const useFilesNav = create<{ path: string; select?: string; seq: number; go: (path: string, select?: string) => void; cut: string | null; setCut: (p: string | null) => void }>((set) => ({
  path: HOME,
  seq: 0,
  go: (path, select) => set((s) => ({ path, select, seq: s.seq + 1 })),
  cut: null,
  setCut: (cut) => set({ cut }),
}));
