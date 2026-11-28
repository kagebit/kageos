// Keeps the VFS in IndexedDB (one JSON snapshot). Without IndexedDB (private mode, blocked storage, tests)
// it falls back to memory and says so: the session works, nothing survives a reload.
import { Vfs } from './core';

const DB = 'kageos';
const STORE = 'vfs';
const KEY = 'root';

export interface Storage {
  mode: 'indexeddb' | 'memory';
  warning?: string;
  load(): Promise<Vfs>;
  save(fs: Vfs): Promise<void>;
}

const MEMORY_WARNING = 'Storage is not available in this browser: your files live in memory only and are lost when the page reloads.';

const memory = (): Storage => ({ mode: 'memory', warning: MEMORY_WARNING, load: async () => Vfs.seeded(), save: async () => {} });

const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

export async function openStorage(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<Storage> {
  if (!factory) return memory();
  let db: IDBDatabase;
  try {
    const open = factory.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    db = await req(open);
  } catch {
    return memory();
  }
  const tx = (mode: IDBTransactionMode) => db.transaction(STORE, mode).objectStore(STORE);
  return {
    mode: 'indexeddb',
    async load() {
      let data: unknown;
      try { data = await req(tx('readonly').get(KEY)); } catch { return Vfs.seeded(); }
      if (!data) return Vfs.seeded();
      try {
        return Vfs.fromJSON(data);
      } catch {
        // A damaged snapshot: keep a copy aside (never overwritten by the next save), then start from the seed.
        try { await req(tx('readwrite').put(data, `${KEY}.damaged`)); } catch { /* best effort */ }
        return Vfs.seeded();
      }
    },
    async save(fs) { await req(tx('readwrite').put(fs.toJSON(), KEY)); },
  };
}
