// The Overview: every window at once. The windows themselves shrink into place (Window.tsx), so what is
// shown is the live app; this layer holds the buttons, the labels and the keys.
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { appInfo } from '../apps';
import { Icon } from '../components/Icons';
import { focusWindow } from '../focus';
import { useUi } from '../ui';
import { useWm } from '../wm/store';
import { overviewMove, type Arrow, type Layout } from './layout';

const ARROWS: Arrow[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
const NUMBERED = 9;

/** What a window is showing (its folder, its prompt or its note), read from the window itself. */
const showing = (id: string) => document.querySelector(`[data-win="${id}"] :is(.files-path, .term-where)`)?.textContent ?? '';

export function Overview({ layout }: { layout: Layout }) {
  const { selected, select, close } = useUi();
  const windows = useWm((s) => s.state.windows);
  const dispatch = useWm((s) => s.dispatch);
  const root = useRef<HTMLDivElement>(null);
  const { cards, open } = layout;
  const found = cards.findIndex((c) => c.id === selected);
  const index = found < 0 ? 0 : found;
  const current = cards[index]?.id ?? null;
  const minimized = cards.length - open;

  // The keyboard follows the selection (and lands on the dialog itself when there is no window).
  useEffect(() => {
    if (current !== selected) select(current);
    const card = root.current?.querySelector<HTMLElement>('.ov-card[aria-current="true"]');
    (card ?? root.current)?.focus({ preventScroll: true });
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (id: string) => {
    close(false);
    flushSync(() => dispatch({ type: 'focus', id })); // brings a minimized one back too
    focusWindow(id);
  };
  const shut = (id: string) => {
    const i = cards.findIndex((c) => c.id === id);
    if (id === current) select((cards[i + 1] ?? cards[i - 1])?.id ?? null);
    dispatch({ type: 'close', id });
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') close();
    else if (ARROWS.includes(e.key as Arrow)) { const next = cards[overviewMove(layout, index, e.key as Arrow)]; if (next) select(next.id); }
    else if (e.key === 'Delete') { if (current && !e.repeat) shut(current); }
    else if (/^[1-9]$/.test(e.key)) { const c = cards[Number(e.key) - 1]; if (c) show(c.id); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const wheel = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    if (layout.rows <= layout.visibleRows || Date.now() - wheel.current < 250) return;
    wheel.current = Date.now();
    const row = layout.top + (e.deltaY > 0 ? layout.visibleRows : -layout.visibleRows);
    const next = cards[Math.max(0, Math.min(row, layout.rows - 1)) * layout.cols];
    if (next) select(next.id);
  };
  const count = `${cards.length} window${cards.length === 1 ? '' : 's'}${minimized ? ` · ${minimized} minimized` : ''}`;
  const scrolls = layout.rows > layout.visibleRows;

  return (
    // A click on the background goes back, as Escape does.
    <div ref={root} className="ov" role="dialog" aria-modal="true" aria-label="Overview" tabIndex={-1} onKeyDown={onKey} onWheel={onWheel}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      <div className="ov-head">
        <h1>Overview</h1>
        <span role="status">{cards.length ? count : ''}{scrolls ? ` · rows ${layout.top + 1}–${layout.top + layout.visibleRows} of ${layout.rows}` : ''}</span>
      </div>
      {!cards.length && <div className="ov-empty"><strong>No open windows</strong><span>Press Esc to go back, or Ctrl K to search.</span></div>}
      {layout.tray !== null && <div className="ov-tray" style={{ top: layout.tray }} aria-hidden="true"><span>Minimized</span></div>}
      {cards.map((c, i) => {
        const win = windows[c.id];
        if (!win || !c.shown) return null;
        const app = appInfo(win.app);
        const number = i < NUMBERED ? i + 1 : null;
        const on = c.id === current;
        const box = c.min ? c.cell : c.thumb;
        const label = c.min && c.beside
          ? { left: c.cell.x + c.cell.w + 14, top: c.cell.y + c.cell.h / 2 - 12, width: 170 }
          : { left: c.cell.x, top: c.cell.y + c.cell.h + (c.min ? 4 : 14), width: c.cell.w };
        return (
          <div key={c.id}>
            <button className={`ov-card${c.min ? ' min' : ''}`} style={{ left: box.x, top: box.y, width: box.w, height: box.h }} aria-current={on || undefined}
              aria-label={`${app.title}${number ? `, window ${number}` : ''}${c.min ? ', minimized' : ''}`}
              onFocus={() => select(c.id)} onMouseEnter={() => select(c.id)} onClick={() => show(c.id)} />
            {on && <button className="ov-close" style={{ left: box.x + box.w - 11, top: box.y - 17 }} aria-label={`Close ${app.title}`} onClick={() => shut(c.id)}>×</button>}
            <div className={`ov-label${on ? ' on' : ''}${c.min && c.beside ? ' beside' : ''}`} style={label} aria-hidden="true">
              {number && <kbd>{number}</kbd>}<Icon name={app.icon} /><b>{app.title}</b>{!c.min && <span>{showing(c.id)}</span>}
            </div>
          </div>
        );
      })}
      <div className="ov-keys">
        {cards.length > 0 && <><span><kbd>← → ↑ ↓</kbd> move</span><span><kbd>↵</kbd> show window</span><span><kbd>{cards.length > 1 ? `1–${Math.min(NUMBERED, cards.length)}` : '1'}</kbd> jump</span><span><kbd>Del</kbd> close</span></>}
        <span><kbd>Ctrl K</kbd> search</span><span><kbd>Esc</kbd> back</span>
      </div>
    </div>
  );
}
