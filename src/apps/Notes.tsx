import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { HOME, VfsError } from '../vfs/core';
import { useVfs } from '../vfs/store';

const NOTES = `${HOME}/notes`;
const SAVE_AFTER = 400; // ms of quiet typing before the file is written

/** Which file Notes shows: set by Files (double-click), the Terminal (edit FILE) and the menus. */
export const useEditor = create<{ path: string | null; seq: number; open: (path: string) => void }>((set) => ({
  path: null,
  seq: 0,
  open: (path) => set((s) => ({ path, seq: s.seq + 1 })),
}));

const nameOf = (p: string) => p.split('/').pop() ?? p;

function newName(names: Set<string>) {
  for (let i = 1; ; i++) { const n = i === 1 ? 'untitled.md' : `untitled ${i}.md`; if (!names.has(n)) return n; }
}

/** Notes: a plain text editor over the kageOS disk. Typing saves on its own. */
export function Notes() {
  const version = useVfs((s) => s.version);
  const fs = useVfs((s) => s.fs);
  const mutate = useVfs((s) => s.mutate);
  const want = useEditor((s) => s.path);
  const seq = useEditor((s) => s.seq);
  const notes = fs.stat(NOTES)?.kind === 'dir' ? fs.list(NOTES).filter((e) => e.kind === 'file' && !e.name.startsWith('.')) : [];
  const first = notes[0] ? `${NOTES}/${notes[0].name}` : null;
  const [path, setPath] = useState<string | null>(want ?? first);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const area = useRef<HTMLTextAreaElement>(null);

  const save = (p = path, t = text) => {
    clearTimeout(timer.current);
    if (!p || !dirty.current) return;
    try { mutate(() => fs.write(p, t)); dirty.current = false; setStatus('Saved'); }
    catch (e) { setStatus(e instanceof VfsError ? `Not saved: ${e.message}` : 'Not saved'); }
  };
  const show = (p: string | null) => { save(); setPath(p); };

  // Another app asked for a file.
  useEffect(() => { if (want) show(want); }, [seq]); // eslint-disable-line react-hooks/exhaustive-deps
  // Load the file when the path changes, or when it changed on disk and there is nothing unsaved here.
  useEffect(() => {
    if (!path) { setText(''); return; }
    const n = fs.stat(path);
    if (!n || n.kind !== 'file') { setStatus(n ? 'That is a folder' : 'This file was removed'); if (!n) setPath(first); return; }
    if (!dirty.current) setText(n.content);
  }, [path, version]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => save(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (t: string) => {
    setText(t); dirty.current = true; setStatus('Editing…');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(path, t), SAVE_AFTER);
  };
  const create = () => {
    const name = newName(new Set(notes.map((n) => n.name)));
    const p = `${NOTES}/${name}`;
    try { save(); mutate(() => { if (!fs.exists(NOTES)) fs.mkdir(NOTES, true); fs.write(p, ''); }); setPath(p); setStatus(`Created ${name}`); setTimeout(() => area.current?.focus()); }
    catch (e) { setStatus(e instanceof VfsError ? e.message : 'Could not create the note'); }
  };

  const outside = path && !path.startsWith(`${NOTES}/`);
  const words = text.split(/\s+/).filter(Boolean).length;
  return (
    <div className="notes">
      <aside className="notes-side" aria-label="Notes">
        <button className="notes-new" onClick={create}>New note</button>
        <span className="side-h">~/notes</span>
        {notes.length === 0 && <span className="notes-none">No notes yet.</span>}
        {notes.map((n) => {
          const p = `${NOTES}/${n.name}`;
          return <button key={n.name} className={`side-i${p === path ? ' on' : ''}`} aria-current={p === path || undefined} onClick={() => show(p)}>{n.name}</button>;
        })}
        {outside && <><span className="side-h">Open file</span><button className="side-i on" aria-current>{nameOf(path)}</button></>}
      </aside>
      <section className="notes-main" aria-label={path ? `Editing ${nameOf(path)}` : 'No note open'}>
        {path ? (
          <>
            <div className="notes-bar"><span className="files-path">{path}</span></div>
            <textarea ref={area} className="notes-text" value={text} onChange={(e) => change(e.target.value)} onBlur={() => save()}
              onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } }}
              aria-label={`Text of ${nameOf(path)}`} spellCheck={false} />
            <p className="files-status" role="status">{status || 'Saved automatically as you type'} · {words} words</p>
          </>
        ) : (
          <div className="notes-empty"><p>No note open.</p><button className="notes-new" onClick={create}>New note</button></div>
        )}
      </section>
    </div>
  );
}
