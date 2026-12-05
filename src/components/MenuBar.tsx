import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { appInfo } from '../apps';
import { copyText, insertText, readText, selectAll, selectedText } from '../clipboard';
import { newName, useEditor } from '../apps/Notes';
import { useVfs } from '../vfs/store';
import { HOME } from '../vfs/core';
import type { State } from '../wm/reducer';
import { useUi, type Panel } from '../ui';
import { useWm } from '../wm/store';
import { Icon } from './Icons';
import { MenuList, SEP, type MenuItem } from './ContextMenu';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// The element that had the keyboard before the menu bar took it: Edit acts on it.
let lastFocus: Element | null = null;
const MENUS = ['File', 'Edit', 'View', 'Window', 'Help'] as const;
type Menu = (typeof MENUS)[number];

const launch = (app: string) => useWm.getState().dispatch({ type: 'launch', app, title: appInfo(app).title });
const fresh = (app: string) => useWm.getState().dispatch({ type: 'open', app, title: appInfo(app).title });
const toggleFullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

export function newNote() {
  const { fs, mutate } = useVfs.getState();
  const dir = `${HOME}/notes`;
  const names = new Set(fs.stat(dir)?.kind === 'dir' ? fs.list(dir).map((e) => e.name) : []);
  const p = `${dir}/${newName(names)}`;
  mutate(() => { if (!fs.exists(dir)) fs.mkdir(dir, true); fs.write(p, ''); });
  useEditor.getState().open(p);
  launch('notes');
}

function items(menu: Menu, s: State, say: (t: string) => void): MenuItem[] {
  const dispatch = useWm.getState().dispatch;
  if (lastFocus && !lastFocus.isConnected) lastFocus = null; // its window was closed
  const id = s.focused;
  const win = id ? s.windows[id] : null;
  const body = () => (id ? document.querySelector(`[data-win="${id}"] .win-body`) : null);
  switch (menu) {
    case 'File': return [
      { label: 'New Terminal', action: () => fresh('terminal') },
      { label: 'New Files window', action: () => fresh('files') },
      { label: 'New note', action: () => { try { newNote(); } catch { say('Could not create the note'); } } },
      SEP,
      { label: 'Close window', hint: 'Alt+W', disabled: !win, action: () => id && dispatch({ type: 'close', id }) },
    ];
    case 'Edit': return [
      { label: 'Copy', hint: 'Ctrl+C', action: () => { const t = selectedText(lastFocus); if (!t) say('Nothing selected'); else void copyText(t).then((ok) => say(ok ? 'Copied' : 'The browser blocked the clipboard: use Ctrl+C')); } },
      { label: 'Paste', hint: 'Ctrl+V', action: () => void readText().then((t) => { if (t === null) say('The browser blocked the clipboard: use Ctrl+V'); else if (!insertText(lastFocus, t)) say('Click where the text should go, then paste'); }) },
      { label: 'Select all', hint: 'Ctrl+A', disabled: !win, action: () => { const f = lastFocus; if ((f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement) && body()?.contains(f)) selectAll(f); else selectAll(body()?.querySelector('[role="log"], pre, textarea') ?? body()); } },
    ];
    case 'View': return [
      { label: win?.state === 'maximized' ? 'Restore size' : 'Maximize', hint: 'Alt+↑', disabled: !win, action: () => id && dispatch({ type: 'maximize', id }) },
      { label: 'Left half', hint: 'Alt+←', disabled: !win, action: () => id && dispatch({ type: 'snap', id, side: 'left' }) },
      { label: 'Right half', hint: 'Alt+→', disabled: !win, action: () => id && dispatch({ type: 'snap', id, side: 'right' }) },
      SEP,
      { label: document.fullscreenElement ? 'Exit full screen' : 'Full screen', hint: 'F11', action: () => void toggleFullscreen() },
    ];
    case 'Window': return [
      { label: 'Minimize', hint: 'Alt+M', disabled: !win, action: () => id && dispatch({ type: 'minimize', id }) },
      { label: 'Next window', hint: 'Alt+`', disabled: s.order.length < 2, action: () => dispatch({ type: 'cycle' }) },
      ...(s.order.length ? [SEP] : []),
      ...s.order.map((w) => ({ label: `${s.windows[w].title}${s.windows[w].state === 'minimized' ? ' (minimized)' : ''}`, checked: w === id, action: () => dispatch({ type: 'focus', id: w }) })),
      SEP,
      { label: 'Activity Monitor', action: () => launch('monitor') },
    ];
    case 'Help': return [
      { label: 'About kageOS', action: () => launch('about') },
      { label: 'Keyboard shortcuts', action: () => { launch('about'); setTimeout(() => document.getElementById('shortcuts')?.focus(), 50); } },
      { label: 'Terminal commands', action: () => launch('terminal') },
      SEP,
      { label: 'Kage Guard', action: () => launch('guard') },
    ];
  }
}

export function MenuBar() {
  const state = useWm((s) => s.state);
  const focused = state.focused ? state.windows[state.focused] : null;
  const now = useClock();
  const storage = useVfs((s) => s.storage);
  const warning = useVfs((s) => s.warning);
  const [open, setOpen] = useState<Menu | null>(null);
  const [byKeys, setByKeys] = useState(false);
  const [note, setNote] = useState('');
  const panel = useUi((s) => s.panel);
  useEffect(() => { if (panel) setOpen(null); }, [panel]);
  const bar = useRef<HTMLElement>(null);
  const tops = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const track = (e: FocusEvent) => { if (!bar.current?.contains(e.target as Node) && !(e.target as Element).closest?.('.ctx-layer')) lastFocus = e.target as Element; };
    document.addEventListener('focusin', track);
    return () => document.removeEventListener('focusin', track);
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!bar.current?.contains(e.target as Node)) setOpen(null); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    const blur = () => setOpen(null);
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', esc);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('keydown', esc); window.removeEventListener('blur', blur); };
  }, [open]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 2500); return () => clearTimeout(t); }, [note]);

  /** Left and right: to the next menu, opened only if one was open already. */
  const move = (from: Menu, step: number) => {
    const next = MENUS[(MENUS.indexOf(from) + step + MENUS.length) % MENUS.length];
    if (open) { setByKeys(true); setOpen(next); }
    tops.current[next]?.focus();
  };
  const topKey = (e: KeyboardEvent, m: Menu) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setByKeys(true); setOpen(m); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); move(m, 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); move(m, -1); }
  };
  const date = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return (
    <header className="menubar" ref={bar}>
      <div className="mb-left">
        <Icon name="kage" className="mb-kage" />
        <strong className="mb-brand">kageOS</strong>
        <span className="mb-app">{focused ? appInfo(focused.app).title : 'Desktop'}</span>
        <div role="menubar" aria-label="Menu bar" className="mb-menus">
          {MENUS.map((m) => (
            <div key={m} className="mb-menu">
              <button ref={(el) => { tops.current[m] = el; }} role="menuitem" aria-haspopup="menu" aria-expanded={open === m}
                className={`mb-item${open === m ? ' on' : ''}`}
                onMouseDown={(e) => e.preventDefault()} // keep the keyboard where it was, so Edit acts on it
                onClick={() => { setByKeys(false); setOpen(open === m ? null : m); }}
                onMouseEnter={() => { if (open && open !== m) { setByKeys(false); setOpen(m); } }}
                onKeyDown={(e) => topKey(e, m)}>{m}</button>
              {open === m && (
                <MenuList items={items(m, state, setNote)} label={m} className="menu mb-drop" autoFocus={byKeys}
                  onKey={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); move(m, 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); move(m, -1); } }}
                  onDone={(ran) => {
                    setOpen(null);
                    if (!byKeys) return; // with the mouse the keyboard never left the app
                    if (!ran) tops.current[m]?.focus();
                    else if (lastFocus?.isConnected) (lastFocus as HTMLElement).focus?.(); // back where the user was
                  }} />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mb-right">
        {note && <span className="mb-note" role="status">{note}</span>}
        {storage === 'memory'
          ? <span className="mb-warn" title={warning} role="status">Not saved: memory only</span>
          : warning && <span className="mb-warn" title={warning} role="status">Open in another tab</span>}
        {([['search', 'Search', 'Ctrl+K'], ['overview', 'Overview', 'Alt+O']] satisfies [Panel, string, string][]).map(([id, label, keys]) => (
          <button key={id} className="mb-btn" aria-label={label} title={`${label} (${keys})`} aria-haspopup="dialog" aria-expanded={panel === id}
            onMouseDown={(e) => e.preventDefault()} onClick={() => useUi.getState().toggle(id)}>
            <Icon name={`i-${id}`} />
          </button>
        ))}
        <span className="mb-item">EN</span>
        <time className="clock" dateTime={now.toISOString()}><span className="date">{date}</span>{time}</time>
      </div>
    </header>
  );
}
