import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useEditor } from '../apps/Notes';
import { Icon } from '../components/Icons';
import { useUi } from '../ui';
import { VfsError } from '../vfs/core';
import { useVfs } from '../vfs/store';
import { useWm } from '../wm/store';
import { jumpGroup, parentOf, search, tilde, type Found, type Item } from './results';
import { picked, runItem } from './run';

const PREVIEW = 1500; // characters of a file shown beside the list

function Mark({ text, q }: { text: string; q: string }) {
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  return at < 0 ? <>{text}</> : <>{text.slice(0, at)}<mark>{text.slice(at, at + q.length)}</mark>{text.slice(at + q.length)}</>;
}

const Key = ({ k, children }: { k: string; children: ReactNode }) => <span><kbd>{k}</kbd> {children}</span>;

function Foot({ found, wide }: { found: Found; wide: boolean }) {
  const { mode, q, count, none, more } = found;
  const total = `${count}${more ? '+' : ''} ${mode === 'actions' ? 'action' : 'result'}${count === 1 ? '' : 's'}`;
  const idle = mode === 'all' && !q;
  return (
    <div className="find-foot">
      <Key k="↑ ↓">move</Key>
      <Key k="↵">{none ? 'create' : mode === 'actions' ? 'run' : 'open'}</Key>
      {none ? <Key k="Esc">close</Key>
        : mode === 'actions' ? <Key k="Backspace">leave actions</Key>
        : idle ? <><Key k=">">actions</Key><Key k="~">files</Key></>
        : <>{wide && <Key k="Ctrl ↵">show in Files</Key>}<Key k="Tab">next group</Key><Key k=">">actions only</Key></>}
      <span className="find-count" role="status">{idle ? 'opens with Ctrl K' : total}</span>
    </div>
  );
}

function Preview({ item, run }: { item: Item | undefined; run: (item: Item, reveal?: boolean) => void }) {
  const fs = useVfs((s) => s.fs);
  if (!item) return null;
  if (item.type !== 'file' && item.type !== 'dir') {
    return <aside className="find-prev" aria-label="Preview"><h2>{item.label}</h2>{item.sub && <p className="meta">{item.sub}</p>}</aside>;
  }
  const node = fs.stat(item.path);
  if (!node) return null;
  const inside = node.kind === 'dir' ? Object.keys(node.children).length : 0;
  return (
    <aside className="find-prev" aria-label="Preview">
      <h2>{item.label}</h2>
      <p className="path">{item.path}</p>
      {node.kind === 'file' && node.content && <pre>{node.content.slice(0, PREVIEW)}</pre>}
      <p className="meta">{node.kind === 'file' ? `Text file · ${node.content.length} characters` : `Folder · ${inside} item${inside === 1 ? '' : 's'}`}</p>
      <div className="find-acts">
        <button className="main" tabIndex={-1} onClick={() => run(item)}>{node.kind === 'file' ? 'Open in Notes' : 'Open in Files'} <kbd>↵</kbd></button>
        <button tabIndex={-1} onClick={() => run(item, true)}>{node.kind === 'file' ? 'Show in Files' : `Show in ${tilde(parentOf(item.path))}`} <kbd>Ctrl ↵</kbd></button>
      </div>
    </aside>
  );
}

/** Search: apps, files and actions. The keyboard stays in the field; the list follows it. */
export function Search() {
  const close = useUi((s) => s.close);
  const fs = useVfs((s) => s.fs);
  const version = useVfs((s) => s.version);
  const state = useWm((s) => s.state);
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const [error, setError] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const found = useMemo(() => {
    const editing = useEditor.getState().path;
    const windows = [...state.order].reverse().map((id) => `app:${state.windows[id].app}`);
    return search(text, { fs, state, recent: [...picked, ...(editing ? [`file:${editing}`] : []), ...windows] });
  }, [text, fs, version, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const index = Math.min(at, Math.max(0, found.items.length - 1));
  const current = found.items[index];
  const wide = found.items.some((i) => i.type === 'file' || i.type === 'dir');

  useEffect(() => { field.current?.focus(); }, []);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [index, text]);

  const run = (item: Item, reveal = false) => {
    try { runItem(item, reveal); } catch (e) { setError(e instanceof VfsError ? e.message : 'That did not work'); }
  };
  const move = (to: number) => setAt((to + found.items.length) % Math.max(1, found.items.length));
  const onKey = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return; // an input method is composing: its keys are not ours
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') move(index + 1);
    else if (e.key === 'ArrowUp') move(index - 1);
    else if (e.key === 'Tab') setAt(jumpGroup(found.groups, index, e.shiftKey ? -1 : 1));
    else if (e.key === 'Enter') { if (current && !e.repeat) run(current, e.ctrlKey || e.metaKey); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  let n = 0; // the rows are numbered across the groups
  return (
    // The scrim covers the menu bar too (without dimming it), so a click anywhere outside closes.
    <div className="find-scrim" onMouseDown={(e) => { e.preventDefault(); if (e.target === e.currentTarget) close(); }}>
      <div className={`find${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label="Search" onKeyDown={onKey}>
        <div className="find-field">
          <Icon name="i-search" />
          <input ref={field} value={text} onChange={(e) => { setText(e.target.value); setAt(0); setError(''); }}
            onMouseDown={(e) => e.stopPropagation()} // the caret can still be placed with the mouse
            role="combobox" aria-label="Search apps, files and actions" placeholder="Search apps, files and actions"
            aria-expanded={found.items.length > 0} aria-controls={found.items.length ? 'find-list' : undefined} aria-autocomplete="list"
            aria-activedescendant={current ? `find-${index}` : undefined} spellCheck={false} autoComplete="off" autoCapitalize="off" />
          <kbd>Esc</kbd>
        </div>
        <div className="find-body">
          <div className="find-scroll" ref={list} tabIndex={-1}>
            {found.none && (
              <p className="find-none">
                <strong>{found.mode === 'actions' ? `No action matches “${found.q}”.` : `Nothing on this disk matches “${found.q}”.`}</strong>
                {found.mode !== 'actions' && <span>Names and text of your files were searched.</span>}
              </p>
            )}
            {error && <p className="find-none" role="alert"><strong>{error}</strong></p>}
            {found.items.length > 0 && (
              <div id="find-list" role="listbox" aria-label="Results">
                {found.groups.map((g) => (
                  <div key={g.title} role="group" aria-label={g.title}>
                    {!found.none && <div className="find-group" aria-hidden="true">{g.title}</div>}
                    {g.items.map((item) => {
                      const i = n++;
                      return (
                        <div key={item.key} id={`find-${i}`} role="option" aria-selected={i === index} className={`find-row${item.danger ? ' danger' : ''}`}
                          onMouseMove={() => { if (i !== index) setAt(i); }} onClick={(e) => run(item, e.ctrlKey || e.metaKey)}>
                          <span className="tile"><Icon name={item.icon} /></span>
                          <span className="n"><Mark text={item.label} q={found.q} /></span>
                          <span className="s">{item.sub && <Mark text={item.sub} q={found.q} />}</span>
                          {item.hint ? <kbd>{item.hint}</kbd> : i === index ? <kbd aria-hidden="true">↵</kbd> : null}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
          {wide && <Preview item={current} run={run} />}
        </div>
        <Foot found={found} wide={wide} />
      </div>
    </div>
  );
}
