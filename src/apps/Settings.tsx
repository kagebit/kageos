import { useRef, useState } from 'react';
import { useBoot } from '../boot/store';
import { MAX_TOTAL, Vfs, VfsError } from '../vfs/core';
import { useVfs } from '../vfs/store';
import { useWm } from '../wm/store';

const MAX_BACKUP = 2 * MAX_TOTAL; // a backup file larger than this cannot be a kageOS disk

/** The start layout: Files and Terminal (Settings stays, if it is open). */
export function resetLayout() {
  const { state, dispatch } = useWm.getState();
  for (const id of [...state.order]) if (state.windows[id].app !== 'settings') dispatch({ type: 'close', id });
  dispatch({ type: 'launch', app: 'files', title: 'Files' });
  dispatch({ type: 'launch', app: 'terminal', title: 'Terminal' });
}

/** Settings: the disk (back up, restore, reset) and the windows. Everything stays in this browser. */
export function Settings() {
  const storage = useVfs((s) => s.storage);
  const warning = useVfs((s) => s.warning);
  const fs = useVfs((s) => s.fs);
  const [status, setStatus] = useState('');
  const [confirm, setConfirm] = useState<'disk' | 'restore' | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const replace = (next: Vfs, label: string) => {
    useVfs.setState({ fs: next });
    useVfs.getState().mutate(() => {}); // refresh the views and save the new disk
    setStatus(label);
  };
  const backup = () => {
    const blob = new Blob([JSON.stringify(fs.toJSON())], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); // made in the page: nothing is uploaded
    a.download = `kageos-disk-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setStatus(`Saved ${a.download} to your Downloads`);
  };
  /** Reads and checks the backup (shape, names, limits: see Vfs.fromJSON), then asks before replacing the disk. */
  const restore = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BACKUP) { setStatus('That file is too large to be a kageOS disk'); return; }
    try {
      const next = Vfs.fromJSON(JSON.parse(await file.text()));
      setIncoming({ fs: next, name: file.name });
      setConfirm('restore');
    } catch (e) { setStatus(`${file.name} is not a kageOS disk backup${e instanceof VfsError ? ` (${e.message})` : ''}`); }
  };
  const [incoming, setIncoming] = useState<{ fs: Vfs; name: string } | null>(null);
  const resetWindows = () => { resetLayout(); setStatus('Windows back to the start layout'); };

  return (
    <div className="settings">
      <section aria-labelledby="set-disk">
        <h2 id="set-disk">Disk</h2>
        <p>{storage === 'indexeddb' ? 'Your files are kept in this browser (IndexedDB). Clearing the site data in your browser deletes them.' : warning ?? 'Memory only: your files go when the page closes.'}</p>
        <div className="set-row">
          <button onClick={backup}>Download a backup</button>
          <button onClick={() => picker.current?.click()}>Restore a backup…</button>
          <input ref={picker} type="file" accept="application/json,.json" hidden onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ''; }} />
          <button className="danger" data-reset-disk onClick={() => setConfirm('disk')}>Reset the disk…</button>
        </div>
        {confirm === 'disk' && (
          <div className="set-confirm" role="alertdialog" aria-labelledby="set-c" onKeyDown={(k) => { if (k.key === 'Escape') setConfirm(null); }}>
            <p id="set-c">Erase every file and start again with the welcome files? Download a backup first if you want to keep them.</p>
            <button autoFocus onClick={() => setConfirm(null)}>Cancel</button>
            <button className="danger" onClick={() => { setConfirm(null); replace(Vfs.seeded(), 'The disk is back to the welcome files'); }}>Erase and reset</button>
          </div>
        )}
        {confirm === 'restore' && incoming && (
          <div className="set-confirm" role="alertdialog" aria-labelledby="set-r" onKeyDown={(k) => { if (k.key === 'Escape') { setConfirm(null); setIncoming(null); } }}>
            <p id="set-r">Replace every file with the {incoming.fs.count() - 1} entries of {incoming.name}? What is on the disk now is lost unless you download a backup first.</p>
            <button autoFocus onClick={() => { setConfirm(null); setIncoming(null); }}>Cancel</button>
            <button className="danger" onClick={() => { setConfirm(null); replace(incoming.fs, `Restored the disk from ${incoming.name}`); setIncoming(null); }}>Replace the disk</button>
          </div>
        )}
      </section>
      <section aria-labelledby="set-win">
        <h2 id="set-win">Windows</h2>
        <p>The layout of your windows is remembered between visits.</p>
        <div className="set-row"><button onClick={resetWindows}>Back to the start layout</button></div>
      </section>
      <section aria-labelledby="set-start">
        <h2 id="set-start">Startup</h2>
        <p>Kage wakes up on your first visit only.</p>
        <div className="set-row"><button onClick={() => useBoot.getState().play()}>Replay the intro</button></div>
      </section>
      <section aria-labelledby="set-priv">
        <h2 id="set-priv">Privacy</h2>
        <p>No account, no cookies, no analytics, no network requests. Copy and paste use your browser's clipboard only when you ask.</p>
      </section>
      <p className="files-status" role="status">{status}</p>
    </div>
  );
}
