import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { HOME, MAX_FILE, VfsError, resolvePath, type Entry } from '../vfs/core';
import { useFilesNav, useVfs } from '../vfs/store';
import { useWm } from '../wm/store';
import { useEditor } from './Notes';

const MIME = 'application/x-kageos-path';
const MAX_IMPORT = MAX_FILE; // files from the device: read here, never uploaded
const PLACES = [
  { label: 'Home', path: HOME },
  { label: 'Notes', path: `${HOME}/notes` },
  { label: 'Projects', path: `${HOME}/projects` },
  { label: 'Disk', path: '/' },
];
const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
const parent = (p: string) => resolvePath(p, '..');
// The path being dragged from a Files window in this page. A drop that carries our type but did not start
// here (another site can set any type) is ignored.
let dragging: string | null = null;
const msg = (e: unknown) => (e instanceof VfsError ? e.message : 'something went wrong');

function uniqueName(names: Set<string>, base: string) {
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

export function Files() {
  const version = useVfs((s) => s.version);
  const fs = useVfs((s) => s.fs);
  const mutate = useVfs((s) => s.mutate);
  const nav = useFilesNav();
  const [path, setPath] = useState(nav.path);
  const [selected, setSelected] = useState<string | null>(nav.select ?? null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [over, setOver] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const renameDone = useRef(false);

  // The Terminal's open command points Files somewhere.
  useEffect(() => { setPath(nav.path); setSelected(nav.select ?? null); }, [nav.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  let entries: Entry[] = [];
  try { entries = fs.list(path); } catch { /* the folder vanished (removed from the Terminal): go home */ }
  useEffect(() => { if (!fs.exists(path)) setPath(HOME); }, [version, fs, path]);

  const act = (label: string, fn: () => void) => {
    try { mutate(fn); setStatus(label); } catch (e) { setStatus(msg(e)); }
  };
  // Keep the keyboard in Files after the list changes (the focused item may have gone), so Ctrl+V still works.
  const go = (p: string) => { setPath(p); setSelected(null); setRenaming(null); setConfirming(null); setStatus(''); root.current?.focus(); };
  const dispatch = useWm((s) => s.dispatch);
  const openEntry = (e: Entry) => {
    if (e.kind === 'dir') { go(join(path, e.name)); return; }
    setSelected(e.name);
    useEditor.getState().open(join(path, e.name)); // a file opens in Notes, to read and edit
    dispatch({ type: 'launch', app: 'notes', title: 'Notes' });
  };

  const newItem = (kind: 'dir' | 'file') => {
    const name = uniqueName(new Set(entries.map((e) => e.name)), kind === 'dir' ? 'New folder' : 'untitled.txt');
    act(`Created ${name}`, () => (kind === 'dir' ? fs.mkdir(join(path, name)) : fs.write(join(path, name), '')));
    setSelected(name);
    setRenaming(name);
  };
  const move = (src: string, destDir: string) => {
    if (parent(src) === destDir) return;
    act(`Moved ${src.split('/').pop()} to ${destDir}`, () => fs.move(src, destDir));
  };
  const importFiles = async (list: FileList | File[], destDir: string) => {
    const notes: string[] = [];
    for (const f of Array.from(list)) {
      if (f.size > MAX_IMPORT) { notes.push(`${f.name}: too large (max ${MAX_IMPORT / 1024} KB)`); continue; }
      if (fs.exists(join(destDir, f.name))) { notes.push(`${f.name}: already exists, not replaced`); continue; }
      let text: string;
      try { text = await f.text(); } catch { notes.push(`${f.name}: could not be read (a folder?)`); continue; } // read in this browser only: no request is made
      if (text.includes('\u0000')) { notes.push(`${f.name}: not a text file`); continue; }
      try { mutate(() => fs.write(join(destDir, f.name), text)); notes.push(`Imported ${f.name}`); } catch (e) { notes.push(msg(e)); }
    }
    setStatus(notes.join(' · '));
  };

  // ---------- drag and drop ----------
  const dragStart = (e: DragEvent, name: string) => { dragging = join(path, name); e.dataTransfer.setData(MIME, dragging); e.dataTransfer.effectAllowed = 'move'; };
  const dragOver = (e: DragEvent, target: string) => {
    if (e.dataTransfer.types.includes(MIME) || e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(target); }
  };
  const drop = (e: DragEvent, destDir: string) => {
    e.preventDefault(); e.stopPropagation(); setOver(null);
    const src = e.dataTransfer.getData(MIME);
    if (src) { if (src === dragging) move(src, destDir); dragging = null; }
    else if (e.dataTransfer.files.length) void importFiles(e.dataTransfer.files, destDir);
  };

  // ---------- keyboard: the same actions without a mouse ----------
  const onKey = (e: KeyboardEvent) => {
    if (renaming || confirming) return;
    const sel = selected ? join(path, selected) : null;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Backspace' && path !== '/') { e.preventDefault(); go(parent(path)); }
    else if (e.key === 'F2' && selected) { e.preventDefault(); setRenaming(selected); }
    else if (e.key === 'Delete' && selected) { e.preventDefault(); setConfirming(join(path, selected)); }
    else if (mod && e.key.toLowerCase() === 'x' && sel) { e.preventDefault(); nav.setCut(sel); setStatus(`Cut ${selected}: open a folder and press Ctrl+V`); }
    else if (mod && e.key.toLowerCase() === 'v' && nav.cut) { e.preventDefault(); move(nav.cut, path); nav.setCut(null); }
  };

  const closeConfirm = () => { setConfirming(null); root.current?.focus(); };
  const sel = entries.find((x) => x.name === selected);
  return (
    <div className="files" onKeyDown={onKey} ref={root} tabIndex={-1}>
      <aside className="files-side" aria-label="Places">
        <span className="side-h">Places</span>
        {PLACES.map((p) => (
          <button key={p.path} className={`side-i${path === p.path ? ' on' : ''}${over === p.path ? ' over' : ''}`} onClick={() => go(p.path)}
            onDragOver={(e) => dragOver(e, p.path)} onDragLeave={() => setOver(null)} onDrop={(e) => drop(e, p.path)}>{p.label}</button>
        ))}
      </aside>
      <section className="files-main" aria-label={`Folder ${path}`}
        onDragOver={(e) => dragOver(e, path)} onDragLeave={() => setOver(null)} onDrop={(e) => drop(e, path)}>
        <div className="files-bar">
          <button onClick={() => go(parent(path))} disabled={path === '/'} aria-label="Up one folder"
            onDragOver={(e) => dragOver(e, parent(path))} onDrop={(e) => drop(e, parent(path))}>↑</button>
          <span className="files-path">{path}</span>
          <button onClick={() => sel && openEntry(sel)} disabled={!sel}>Open</button>
          <button onClick={() => newItem('dir')}>New folder</button>
          <button onClick={() => newItem('file')}>New file</button>
          <button onClick={() => selected && setRenaming(selected)} disabled={!selected}>Rename</button>
          <button onClick={() => selected && setConfirming(join(path, selected))} disabled={!selected}>Delete</button>
          <button onClick={() => { if (selected) { nav.setCut(join(path, selected)); setStatus(`Cut ${selected}: open a folder and Paste`); } }} disabled={!selected}>Cut</button>
          <button onClick={() => { if (nav.cut) { move(nav.cut, path); nav.setCut(null); } }} disabled={!nav.cut}>Paste</button>
          <button onClick={() => fileInput.current?.click()}>Import…</button>
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => { if (e.target.files) void importFiles(e.target.files, path); e.target.value = ''; }} />
        </div>
        <ul className={`files-grid${over === path ? ' over' : ''}`} aria-label="Files and folders">
          {entries.length === 0 && <li className="files-empty">Empty folder. Drop files here from your computer, or use New.</li>}
          {entries.map((e) => (
            <li key={e.name}>
              {renaming === e.name ? (
                <form className="item editing" onSubmit={(ev) => {
                  ev.preventDefault();
                  if (renameDone.current) return; // Enter, then the blur of the removed input: rename once
                  const next = String(new FormData(ev.currentTarget).get('name') ?? '');
                  if (next && next !== e.name) {
                    try { mutate(() => fs.rename(join(path, e.name), next)); setStatus(`Renamed to ${next}`); } catch (err) { setStatus(msg(err)); return; } // keep editing
                  }
                  renameDone.current = true;
                  setRenaming(null); setSelected(next || e.name);
                }}>
                  <span className={`glyph ${e.kind}`} aria-hidden="true" />
                  <input name="name" defaultValue={e.name} autoFocus aria-label={`New name for ${e.name}`}
                    onFocus={(f) => { renameDone.current = false; f.currentTarget.select(); }}
                    onKeyDown={(k) => { if (k.key === 'Escape') { k.stopPropagation(); renameDone.current = true; setRenaming(null); root.current?.focus(); } }}
                    onBlur={(b) => { if (!renameDone.current) b.currentTarget.form?.requestSubmit(); }} />
                </form>
              ) : (
                <button
                  className={`item${selected === e.name ? ' sel' : ''}${over === join(path, e.name) ? ' over' : ''}`}
                  aria-pressed={selected === e.name}
                  aria-label={`${e.kind === 'dir' ? 'Folder' : 'File'} ${e.name}`}
                  draggable
                  onDragStart={(d) => dragStart(d, e.name)}
                  onDragEnd={() => { dragging = null; }}
                  onDragOver={e.kind === 'dir' ? (d) => dragOver(d, join(path, e.name)) : undefined}
                  onDrop={e.kind === 'dir' ? (d) => drop(d, join(path, e.name)) : undefined}
                  onClick={() => setSelected(e.name)}
                  onDoubleClick={() => openEntry(e)}
                  onKeyDown={(k) => { if (k.key === 'Enter') { k.preventDefault(); openEntry(e); } }}
                >
                  <span className={`glyph ${e.kind}`} aria-hidden="true" />
                  <span className="name">{e.name}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
        {sel?.kind === 'file' && (
          <div className="files-preview" aria-label={`Preview of ${sel.name}`}>
            <div className="files-preview-h">{sel.name} · {sel.size} characters</div>
            <pre>{fs.read(join(path, sel.name))}</pre>
          </div>
        )}
        <p className="files-status" role="status">{status}</p>
        {confirming && (
          <div className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-t"
            onKeyDown={(k) => { if (k.key === 'Escape') { k.stopPropagation(); closeConfirm(); } }}>
            <div className="confirm-box">
              <p id="confirm-t">Delete <strong>{confirming.split('/').pop()}</strong>{fs.stat(confirming)?.kind === 'dir' ? ' and everything inside it' : ''}? This cannot be undone.</p>
              <div className="confirm-actions">
                <button autoFocus onClick={closeConfirm}>Cancel</button>
                <button className="danger" onClick={() => {
                  const target = confirming; // the full path chosen when the dialog opened
                  act(`Deleted ${target.split('/').pop()}`, () => fs.remove(target, true));
                  setSelected(null); closeConfirm();
                }}>Delete</button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
