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

export function newName(names: Set<string>) {
  for (let i = 1; ; i++) { const n = i === 1 ? 'untitled.md' : `untitled ${i}.md`; if (!names.has(n)) return n; }
}

/** Notes: a plain text editor over the kageOS disk. Typing saves on its own. */
export function Notes() {
  const version = useVfs((s) => s.version);
  const fs = useVfs((s) => s.fs);
  const want = useEditor((s) => s.path);
  const seq = useEditor((s) => s.seq);
  const notes = fs.stat(NOTES)?.kind === 'dir' ? fs.list(NOTES).filter((e) => e.kind === 'file' && !e.name.startsWith('.')) : [];
  const first = notes[0] ? `${NOTES}/${notes[0].name}` : null;
  const [path, setPath] = useState<string | null>(want ?? first);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  // Live values for saves that run later (timer, blur, unmount, page close): never a stale render's.
  const live = useRef({ path, text, dirty: false });
  live.current.path = path;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const area = useRef<HTMLTextAreaElement>(null);

  /** Writes the text to its file on the current disk. False when it could not (too large, disk full). */
  const save = (): boolean => {
    clearTimeout(timer.current);
    const { path: p, text: t, dirty } = live.current;
    if (!p || !dirty) return true;
    try {
      const { fs: disk, mutate } = useVfs.getState(); // the disk now, also after Settings restored or reset it
      mutate(() => disk.write(p, t));
      live.current.dirty = false;
      setStatus(useVfs.getState().storage === 'memory' ? 'Kept in memory only: not saved in this browser' : 'Saved');
      return true;
    } catch (e) {
      setStatus(e instanceof VfsError ? `Not saved: ${e.message}` : 'Not saved');
      return false;
    }
  };
  /** Another file: only once this one is safe, so its text can never land in the other. */
  const show = (p: string | null) => {
    if (p === live.current.path) return;
    if (!save()) return;
    setPath(p);
  };

  // Another app asked for a file.
  useEffect(() => { if (want) show(want); }, [seq]); // eslint-disable-line react-hooks/exhaustive-deps
  // Load the file when the path changes; when it changes on disk, only if nothing here is unsaved.
  const loaded = useRef<string | null>(null);
  const disk = useRef(fs);
  useEffect(() => {
    // A new disk (Settings restored or reset it): what was typed belonged to the old one, never write it into this one.
    if (disk.current !== fs) { disk.current = fs; clearTimeout(timer.current); live.current.dirty = false; loaded.current = null; }
    if (!path) { setText(''); live.current.text = ''; loaded.current = null; return; }
    const n = fs.stat(path);
    if (!n) {
      // Removed while open: unsaved text stays and the next save writes it back; otherwise go to another note.
      if (live.current.dirty) { setStatus('This file was removed: keep typing or Ctrl+S to write it again'); return; }
      setStatus('This file was removed'); setPath(first); return;
    }
    if (n.kind !== 'file') { setStatus('That is a folder'); return; }
    if (loaded.current !== path || !live.current.dirty) { setText(n.content); live.current.text = n.content; live.current.dirty = false; loaded.current = path; }
  }, [path, version, fs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const flush = () => { save(); };
    window.addEventListener('pagehide', flush); // the text being typed must reach the disk before the page goes
    return () => { window.removeEventListener('pagehide', flush); save(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (t: string) => {
    setText(t); live.current.text = t; live.current.dirty = true; setStatus('Editing…');
    clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_AFTER);
  };
  const create = () => {
    if (!save()) return;
    const name = newName(new Set(notes.map((n) => n.name)));
    const p = `${NOTES}/${name}`;
    try {
      const { fs: disk, mutate } = useVfs.getState();
      mutate(() => { if (!disk.exists(NOTES)) disk.mkdir(NOTES, true); disk.write(p, ''); });
      setPath(p); setStatus(`Created ${name}`); setTimeout(() => area.current?.focus());
    } catch (e) { setStatus(e instanceof VfsError ? e.message : 'Could not create the note'); }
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
