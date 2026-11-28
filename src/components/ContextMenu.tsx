import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { create } from 'zustand';

export interface MenuItem { label: string; hint?: string; action?: () => void; disabled?: boolean; checked?: boolean; sep?: boolean }

/** One context menu for the whole desktop: whoever right-clicks fills it. */
export const useContextMenu = create<{ at: { x: number; y: number } | null; items: MenuItem[]; back: HTMLElement | null; show: (x: number, y: number, items: MenuItem[]) => void; hide: () => void }>((set) => ({
  at: null,
  items: [],
  back: null,
  show: (x, y, items) => set({ at: { x, y }, items, back: document.activeElement as HTMLElement | null }),
  hide: () => set({ at: null }),
}));

export const SEP: MenuItem = { label: '', sep: true };

/** The list of a menu: shared by the context menu and the menu bar's menus. Arrows move, Enter runs, Escape closes. */
export function MenuList({ items, onDone, label, className = 'menu', style, autoFocus = true, onKey }: {
  items: MenuItem[]; onDone: (ran: boolean) => void; label: string; className?: string; style?: React.CSSProperties; autoFocus?: boolean; onKey?: (e: KeyboardEvent) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const buttons = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
  useEffect(() => { if (autoFocus) buttons()[0]?.focus(); }, [autoFocus]);
  const key = (e: KeyboardEvent) => {
    const list = buttons();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); list[list.length - 1]?.focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onDone(false); }
    else onKey?.(e);
  };
  return (
    <div ref={ref} role="menu" aria-label={label} className={className} style={style} onKeyDown={key}>
      {items.map((it, i) => it.sep
        ? <div key={i} role="separator" className="menu-sep" />
        : (
          <button key={i} role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={it.checked} disabled={it.disabled} tabIndex={-1}
            className="menu-i" onMouseDown={(e) => e.preventDefault()} onClick={() => { onDone(true); it.action?.(); }}>
            <span className="menu-check" aria-hidden="true">{it.checked ? '✓' : ''}</span>
            <span className="menu-l">{it.label}</span>
            {it.hint && <span className="menu-hint">{it.hint}</span>}
          </button>
        ))}
    </div>
  );
}

export function ContextMenu() {
  const { at, items, back, hide } = useContextMenu();
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Keep it on screen: measure, then move it left or up if it would overflow.
  useLayoutEffect(() => {
    if (!at) { setPos(null); return; }
    const el = box.current?.firstElementChild as HTMLElement | undefined;
    const w = el?.offsetWidth ?? 200, h = el?.offsetHeight ?? 200;
    setPos({ x: Math.max(4, Math.min(at.x, window.innerWidth - w - 4)), y: Math.max(4, Math.min(at.y, window.innerHeight - h - 4)) });
  }, [at]);
  useEffect(() => {
    if (!at) return;
    const close = (e: Event) => { if (!box.current?.contains(e.target as Node)) hide(); };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('blur', hide);
    window.addEventListener('resize', hide);
    return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('blur', hide); window.removeEventListener('resize', hide); };
  }, [at, hide]);
  if (!at) return null;
  const p = pos ?? at;
  return (
    <div ref={box} className="ctx-layer" onContextMenu={(e) => e.preventDefault()}>
      <MenuList items={items} label="Context menu" className="menu ctx" style={{ left: p.x, top: p.y, visibility: pos ? 'visible' : 'hidden' }}
        onDone={() => { hide(); if (back?.isConnected) back.focus(); /* the action runs next and may move focus itself */ }} />
    </div>
  );
}
