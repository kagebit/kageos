import { useEffect, useLayoutEffect, useRef, type PointerEvent as RPointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { appInfo } from '../apps';
import type { Card } from '../overview/layout';
import { MINIMIZE, STILL, WINDOW } from '../motion/springs';
import { clampRect, resizeRect, snapTarget, type Edge, type Rect, type Win } from '../wm/reducer';
import { useWm } from '../wm/store';
import { cast, fall, useMoon } from '../moon';
import { Icon } from './Icons';
import { Files } from '../apps/Files';
import { Terminal } from '../apps/Terminal';
import { About } from '../apps/About';
import { Notes } from '../apps/Notes';
import { Monitor } from '../apps/Monitor';
import { Browser } from '../apps/Browser';
import { Settings } from '../apps/Settings';
import { Music } from '../apps/Music';
import { City, Guard } from '../apps/Guard';

const VIEWS: Record<string, () => React.JSX.Element> = { terminal: Terminal, files: Files, about: About, notes: Notes, monitor: Monitor, browser: Browser, settings: Settings, music: Music, guard: Guard, city: City };

const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
type Snap = ReturnType<typeof snapTarget>;

interface Gesture { kind: 'move' | 'resize'; edge?: Edge; pointer: number; px: number; py: number; start: Rect; last: Rect; snap: Snap; moved: boolean }
const THRESHOLD = 4; // px before a press on the title bar becomes a drag (a click or double-click is not one)

/** Drag and resize follow the pointer 1:1 by writing the frame's transform directly (no React render,
 *  no spring); the reducer gets one action when the pointer is released. */
export function WindowView({ win, z, focused, card, onSnapPreview }: { win: Win; z: number; focused: boolean; card?: Card; onSnapPreview: (s: Snap) => void }) {
  const dispatch = useWm((s) => s.dispatch);
  const vp = useWm((s) => s.state.vp);
  const frame = useRef<HTMLDivElement>(null);
  const g = useRef<Gesture | null>(null);
  const reduced = useReducedMotion() ?? false;
  const minimized = win.state === 'minimized';
  // Closed in the middle of a drag (Alt+W): do not leave the snap silhouette behind.
  useEffect(() => () => { if (g.current) onSnapPreview(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The shadow is written by hand too: it follows the window and the moon without a React render.
  const shade = useRef<HTMLDivElement>(null);
  const light = (r: Rect) => {
    const m = useMoon.getState();
    shade.current!.style.clipPath = cast(fall({ x: m.x * vp.w, y: m.y * vp.h }, r, focused), win.state === 'normal' ? undefined : 0);
  };
  useLayoutEffect(() => {
    light(win);
    return useMoon.subscribe(() => light(g.current?.last ?? win));
  }, [win, focused, vp]); // eslint-disable-line react-hooks/exhaustive-deps

  const paint = (r: Rect) => {
    light(r);
    const el = frame.current!;
    el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
    el.style.width = `${r.w}px`;
    el.style.height = `${r.h}px`;
  };

  const begin = (e: RPointerEvent, kind: Gesture['kind'], edge?: Edge) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (!focused) dispatch({ type: 'focus', id: win.id });
    const start: Rect = { x: win.x, y: win.y, w: win.w, h: win.h };
    g.current = { kind, edge, pointer: e.pointerId, px: e.clientX, py: e.clientY, start, last: start, snap: null, moved: false };
  };

  const track = (e: RPointerEvent) => {
    const s = g.current;
    if (!s || e.pointerId !== s.pointer) return; // a second finger or pen does not take over
    let dx = e.clientX - s.px;
    let dy = e.clientY - s.py;
    if (!s.moved) {
      if (Math.hypot(dx, dy) < THRESHOLD) return;
      s.moved = true;
      if (s.kind === 'move' && win.state !== 'normal' && win.restore) {
        // Dragging a maximized or snapped window: it gets its normal size back under the pointer.
        s.start = clampRect({ ...win.restore, x: e.clientX - win.restore.w / 2, y: e.clientY - 18 }, vp);
        s.px = e.clientX; s.py = e.clientY; dx = 0; dy = 0;
      }
    }
    s.last = s.kind === 'move'
      ? clampRect({ ...s.start, x: s.start.x + dx, y: s.start.y + dy }, vp)
      : clampRect(resizeRect(s.start, s.edge!, dx, dy, vp), vp);
    paint(s.last);
    if (s.kind === 'move') {
      const snap = snapTarget({ x: e.clientX, y: e.clientY }, vp);
      if (snap !== s.snap) { s.snap = snap; onSnapPreview(snap); }
    }
  };

  const end = (e: RPointerEvent) => {
    const s = g.current;
    if (!s || e.pointerId !== s.pointer) return;
    g.current = null;
    onSnapPreview(null);
    if (!s.moved) return; // a click: nothing to do (double-click maximizes on its own)
    if (e.type === 'pointercancel') { paint(win); return; } // the system took the pointer: put it back
    if ((s.snap === 'max' && win.state === 'maximized') || (s.snap && win.state === `snapped-${s.snap}`)) { paint(win); return; } // already there
    if (s.kind === 'resize') dispatch({ type: 'resize', id: win.id, edge: s.edge!, start: s.start, ...resizeDelta(s) });
    else if (s.snap === 'left' || s.snap === 'right') dispatch({ type: 'snap', id: win.id, side: s.snap });
    else if (s.snap === 'max') dispatch({ type: 'maximize', id: win.id });
    else dispatch({ type: 'move', id: win.id, x: s.last.x, y: s.last.y });
  };

  const title = appInfo(win.app).title;
  const tx = vp.w / 2 - (win.x + win.w / 2); // towards the Dock, for minimize
  const ty = vp.h - 40 - (win.y + win.h / 2);
  // In the Overview the window itself shrinks into its card (the section's origin is its bottom centre).
  const thumb = card && { x: card.thumb.x + card.thumb.w / 2 - (win.x + win.w / 2), y: card.thumb.y + card.thumb.h - (win.y + win.h), scale: card.scale };
  const away = minimized || !!card; // out of reach of the keyboard and screen readers

  return (
    <div
      ref={frame}
      className="win-frame"
      data-win={win.id}
      style={{ transform: `translate3d(${win.x}px, ${win.y}px, 0)`, width: win.w, height: win.h, zIndex: z, pointerEvents: minimized ? 'none' : undefined }}
      onPointerDown={() => { if (!focused && !minimized) dispatch({ type: 'focus', id: win.id }); }}
    >
      <motion.div ref={shade} className="win-shade" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: away ? 0 : 1 }} exit={{ opacity: 0 }} transition={away || reduced ? STILL : { duration: 0.2, delay: 0.12 }} />
      <motion.section
        className={`win${focused ? ' focused' : ''}${win.state === 'maximized' ? ' maximized' : ''}${win.state.startsWith('snapped') ? ' snapped' : ''}`}
        aria-label={title}
        aria-hidden={away || undefined}
        inert={away}
        initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 40 }}
        animate={thumb
          ? { ...thumb, opacity: card.shown ? (reduced ? [0, 1] : 1) : 0 }
          : minimized
            ? (reduced ? { opacity: 0 } : { opacity: 0, scale: 0.12, x: tx, y: ty })
            : { opacity: 1, scale: 1, x: 0, y: 0 }}
        exit={reduced || thumb ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
        transition={reduced ? STILL : minimized && !thumb ? MINIMIZE : WINDOW}
      >
        <div className="titlebar" onPointerDown={(e) => begin(e, 'move')} onPointerMove={track} onPointerUp={end} onPointerCancel={end}
          onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) dispatch({ type: 'maximize', id: win.id }); }}>
          {/* Three square bits on the left: close (red), minimize (amber), maximize/restore (green).
              Symbols reveal on hover/focus (always visible on touch); accessible names and shortcuts unchanged. */}
          <div className="controls">
            <button className="ctl close" aria-label={`Close ${title}`} onClick={() => dispatch({ type: 'close', id: win.id })}>
              <span className="ctl-dot">
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3L3 9" /></svg>
              </span>
            </button>
            <button className="ctl min" aria-label={`Minimize ${title}`} onClick={() => dispatch({ type: 'minimize', id: win.id })}>
              <span className="ctl-dot">
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6h7" /></svg>
              </span>
            </button>
            <button className="ctl max" aria-label={win.state === 'maximized' ? `Restore ${title}` : `Maximize ${title}`} onClick={() => dispatch({ type: 'maximize', id: win.id })}>
              <span className="ctl-dot">
                <svg viewBox="0 0 12 12" aria-hidden="true">{win.state === 'maximized'
                  ? <path d="M2.5 9.5L5.5 6.5M5.5 6.5H3.2M5.5 6.5V8.8M9.5 2.5L6.5 5.5M6.5 5.5H8.8M6.5 5.5V3.2" />
                  : <path d="M3 9L9 3M5.8 3H9V6.2M6.2 9H3V5.8" />}</svg>
              </span>
            </button>
          </div>
          <span className="title">{win.title}</span>
        </div>
        <div className="win-body">
          {(() => { const View = Object.hasOwn(VIEWS, win.app) ? VIEWS[win.app] : null; return View ? <View /> : (
            <div className="placeholder">
              <Icon name={appInfo(win.app).icon} />
              <strong>{title}</strong>
              <span>This app is not on this version of kageOS.</span>
            </div>
          ); })()}
        </div>
      </motion.section>
      {win.state === 'normal' && !card && EDGES.map((edge) => (
        <div key={edge} className={`edge ${edge}`} aria-hidden="true" onPointerDown={(e) => begin(e, 'resize', edge)} onPointerMove={track} onPointerUp={end} onPointerCancel={end} />
      ))}
    </div>
  );
}

/** The pointer delta that produced the final rect, so the reducer recomputes the same rect from start. */
function resizeDelta(s: Gesture): { dx: number; dy: number } {
  const e = s.edge!;
  const dx = e.includes('w') ? s.last.x - s.start.x : e.includes('e') ? s.last.w - s.start.w : 0;
  const dy = e.includes('n') ? s.last.y - s.start.y : e.includes('s') ? s.last.h - s.start.h : 0;
  return { dx, dy };
}
