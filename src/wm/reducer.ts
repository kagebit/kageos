// The window manager as a pure reducer: no DOM, no time, no randomness. Every rule about where a window
// may be lives here, so the UI only translates pointer and keyboard input into actions.

export const MENU_H = 32; // menu bar
export const DOCK_ZONE = 96; // space kept for the Dock at the bottom of the work area
export const TITLE_H = 36; // title bar
export const KEEP_VISIBLE = 48; // px of a window that must stay on screen sideways, so it can be grabbed back
export const MIN_W = 320;
export const MIN_H = 200;
export const DEFAULT_W = 720;
export const DEFAULT_H = 480;
export const CASCADE = 32;
export const SNAP_EDGE = 6; // px from a screen edge where a drag snaps

export interface Rect { x: number; y: number; w: number; h: number }
export interface Viewport { w: number; h: number }
export type WinState = 'normal' | 'minimized' | 'maximized' | 'snapped-left' | 'snapped-right';
export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export type Side = 'left' | 'right';

export interface Win extends Rect {
  id: string;
  app: string;
  title: string;
  state: WinState;
  restore?: Rect; // the normal rect to go back to after maximize or snap
  prev?: WinState; // the state to go back to after minimize
}

export interface State {
  vp: Viewport;
  windows: Record<string, Win>;
  order: string[]; // stacking order, last = on top
  focused: string | null;
  seq: number;
}

export type Action =
  | { type: 'open'; app: string; title: string }
  | { type: 'launch'; app: string; title: string }
  | { type: 'focus'; id: string }
  | { type: 'cycle' }
  | { type: 'move'; id: string; x: number; y: number }
  | { type: 'resize'; id: string; edge: Edge; start: Rect; dx: number; dy: number }
  | { type: 'minimize'; id: string }
  | { type: 'maximize'; id: string }
  | { type: 'restore'; id: string }
  | { type: 'close'; id: string }
  | { type: 'snap'; id: string; side: Side }
  | { type: 'viewport'; w: number; h: number }
  | { type: 'hydrate'; data: unknown };

export const initialState = (vp: Viewport): State => ({ vp, windows: {}, order: [], focused: null, seq: 0 });

/** What is saved between visits (localStorage): the layout, not the viewport. */
export const snapshot = (s: State) => ({ windows: s.windows, order: s.order, focused: s.focused, seq: s.seq });

const MAX_WINDOWS = 50;
const STATES: WinState[] =['normal', 'minimized', 'maximized', 'snapped-left', 'snapped-right'];
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, max = 64): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const isRect = (r: unknown): boolean => !!r && typeof r === 'object' && ['x', 'y', 'w', 'h'].every((k) => num((r as Record<string, unknown>)[k]));

/** Reads a saved snapshot defensively (it comes from storage the user can edit): bad windows are dropped. */
function hydrate(s: State, data: unknown): State {
  const d = data as { windows?: unknown; order?: unknown; focused?: unknown; seq?: unknown } | null;
  if (!d || typeof d !== 'object' || !d.windows || typeof d.windows !== 'object' || !Array.isArray(d.order) || !d.order.every((id) => str(id))) return s;
  const saved = d.windows as Record<string, Partial<Win>>;
  const windows: Record<string, Win> = {};
  const order: string[] = [];
  for (const id of d.order as string[]) {
    // ids look like "files-3"; no duplicates, no inherited keys, at most MAX_WINDOWS
    if (!/^[a-z][a-z0-9-]{0,31}-\d{1,6}$/.test(id) || id in windows || order.length >= MAX_WINDOWS || !Object.hasOwn(saved, id)) continue;
    const w = saved[id];
    if (!w || !str(w.app, 32) || !str(w.title) || !isRect(w) || !STATES.includes(w.state as WinState)) continue;
    if (w.restore !== undefined && !isRect(w.restore)) continue;
    if (w.prev !== undefined && (!STATES.includes(w.prev) || w.prev === 'minimized')) continue;
    const r = w.restore;
    windows[id] = { id, app: w.app, title: w.title, x: w.x as number, y: w.y as number, w: w.w as number, h: w.h as number, state: w.state as WinState, restore: r && { x: r.x, y: r.y, w: r.w, h: r.h }, prev: w.prev };
    order.push(id);
  }
  if (!order.length) return s;
  const visibleIds = order.filter((id) => windows[id].state !== 'minimized');
  const focused = str(d.focused) && visibleIds.includes(d.focused) ? d.focused : visibleIds.at(-1) ?? null;
  const highest = Math.max(...order.map((id) => Number(id.split('-').pop()))); // new ids must not collide with saved ones
  const next: State = { vp: s.vp, windows, order, focused, seq: Math.max(s.seq, highest, num(d.seq) ? Math.floor(d.seq) : 0) };
  return reduce(next, { type: 'viewport', ...s.vp }); // pull everything back onto this screen
}

export const workArea = (vp: Viewport): Rect => ({ x: 0, y: MENU_H, w: vp.w, h: Math.max(0, vp.h - MENU_H - DOCK_ZONE) });

const half = (vp: Viewport, side: Side): Rect => {
  const wa = workArea(vp);
  return { x: side === 'left' ? 0 : wa.w / 2, y: wa.y, w: wa.w / 2, h: wa.h };
};

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Keeps a normal window usable: not bigger than the work area, title bar never under the menu bar
 *  and always reachable (KEEP_VISIBLE px sideways, the whole title bar vertically). */
export function clampRect(r: Rect, vp: Viewport): Rect {
  const wa = workArea(vp);
  const w = Math.min(Math.max(r.w, MIN_W), wa.w);
  const h = Math.min(Math.max(r.h, MIN_H), wa.h);
  return {
    w, h,
    x: clamp(r.x, KEEP_VISIBLE - w, vp.w - KEEP_VISIBLE),
    y: clamp(r.y, MENU_H, Math.max(MENU_H, vp.h - TITLE_H)),
  };
}

/** New rect after dragging an edge by (dx, dy); the opposite edge stays put and the minimum size holds. */
export function resizeRect(start: Rect, edge: Edge, dx: number, dy: number, _vp: Viewport): Rect {
  let { x, y, w, h } = start;
  const right = x + w;
  const bottom = y + h;
  if (edge.includes('e')) w = Math.max(MIN_W, w + dx);
  if (edge.includes('w')) { x = Math.min(x + dx, right - MIN_W); w = right - x; }
  if (edge.includes('s')) h = Math.max(MIN_H, h + dy);
  if (edge.includes('n')) { y = Math.max(MENU_H, Math.min(y + dy, bottom - MIN_H)); h = bottom - y; }
  return { x, y, w, h };
}

/** Where a window dragged with the pointer at p would snap, if released there. */
export function snapTarget(p: { x: number; y: number }, vp: Viewport): Side | 'max' | null {
  if (p.x <= SNAP_EDGE) return 'left';
  if (p.x >= vp.w - SNAP_EDGE) return 'right';
  if (p.y <= MENU_H + SNAP_EDGE) return 'max';
  return null;
}

const rectOf = (w: Win): Rect => ({ x: w.x, y: w.y, w: w.w, h: w.h });
const visible = (s: State) => s.order.filter((id) => s.windows[id].state !== 'minimized');
const topVisible = (s: State) => visible(s).at(-1) ?? null;
const withWin = (s: State, win: Win): State => ({ ...s, windows: { ...s.windows, [win.id]: win } });
const raise = (s: State, id: string): State => ({ ...s, order: [...s.order.filter((o) => o !== id), id], focused: id });

function unminimize(s: State, id: string): State {
  const w = s.windows[id];
  return w.state === 'minimized' ? withWin(s, { ...w, state: w.prev ?? 'normal', prev: undefined }) : s;
}

function open(s: State, app: string, title: string): State {
  const wa = workArea(s.vp);
  const k = s.order.length % 8;
  const id = `${app}-${s.seq + 1}`;
  const w = Math.min(DEFAULT_W, wa.w);
  // A new window opens whole on screen when it fits: the controls sit on its right edge, and on a narrow screen the
  // cascade would push them out of reach (dragging can still leave a window partly off screen, as before).
  const x = Math.max(0, Math.min(120 + CASCADE * k, s.vp.w - w));
  const rect = clampRect({ x, y: wa.y + 48 + CASCADE * k, w, h: Math.min(DEFAULT_H, wa.h) }, s.vp);
  const win: Win = { id, app, title, state: 'normal', ...rect };
  return raise({ ...withWin(s, win), seq: s.seq + 1 }, id);
}

export function reduce(s: State, a: Action): State {
  if ('id' in a && !s.windows[a.id]) return s; // unknown window: nothing to do
  switch (a.type) {
    case 'hydrate':
      return hydrate(s, a.data);
    case 'open':
      return s.order.length >= MAX_WINDOWS ? s : open(s, a.app, a.title); // the same cap as a saved layout
    case 'launch': {
      const existing = [...s.order].reverse().find((id) => s.windows[id].app === a.app);
      return existing ? raise(unminimize(s, existing), existing) : s.order.length >= MAX_WINDOWS ? s : open(s, a.app, a.title);
    }
    case 'focus':
      return raise(unminimize(s, a.id), a.id);
    case 'cycle': {
      const v = visible(s);
      return v.length ? raise(s, v[0]) : s; // the bottom-most visible window comes to the top
    }
    case 'move': {
      const w = s.windows[a.id];
      const size = w.state === 'normal' || !w.restore ? { w: w.w, h: w.h } : { w: w.restore.w, h: w.restore.h };
      const rect = clampRect({ x: a.x, y: a.y, ...size }, s.vp);
      return withWin(s, { ...w, ...rect, state: 'normal', restore: undefined });
    }
    case 'resize': {
      const w = s.windows[a.id];
      const rect = clampRect(resizeRect(a.start, a.edge, a.dx, a.dy, s.vp), s.vp);
      return withWin(s, { ...w, ...rect, state: 'normal', restore: undefined });
    }
    case 'minimize': {
      const w = s.windows[a.id];
      if (w.state === 'minimized') return s;
      const next = withWin(s, { ...w, state: 'minimized', prev: w.state });
      return s.focused === a.id ? { ...next, focused: topVisible(next) } : next;
    }
    case 'maximize': {
      const w = s.windows[a.id];
      if (w.state === 'maximized') return raise(withWin(s, { ...w, ...(w.restore ?? rectOf(w)), state: 'normal', restore: undefined }), a.id);
      const restore = w.state === 'normal' ? rectOf(w) : w.restore;
      return raise(withWin(s, { ...w, ...workArea(s.vp), state: 'maximized', restore }), a.id);
    }
    case 'restore': {
      const w = s.windows[a.id];
      if (w.state === 'minimized') return raise(unminimize(s, a.id), a.id);
      if (w.state === 'normal') return raise(s, a.id);
      return raise(withWin(s, { ...w, ...(w.restore ?? rectOf(w)), state: 'normal', restore: undefined }), a.id);
    }
    case 'close': {
      const { [a.id]: _gone, ...windows } = s.windows;
      const next: State = { ...s, windows, order: s.order.filter((id) => id !== a.id) };
      return s.focused === a.id ? { ...next, focused: topVisible(next) } : next;
    }
    case 'snap': {
      const w = s.windows[a.id];
      const restore = w.state === 'normal' ? rectOf(w) : w.restore;
      return raise(withWin(s, { ...w, ...half(s.vp, a.side), state: a.side === 'left' ? 'snapped-left' : 'snapped-right', restore }), a.id);
    }
    case 'viewport': {
      const vp = { w: a.w, h: a.h };
      const windows: Record<string, Win> = {};
      for (const [id, w] of Object.entries(s.windows)) {
        const shown = w.state === 'minimized' ? w.prev ?? 'normal' : w.state;
        const rect = shown === 'maximized' ? workArea(vp)
          : shown === 'snapped-left' ? half(vp, 'left')
          : shown === 'snapped-right' ? half(vp, 'right')
          : clampRect(rectOf(w), vp);
        windows[id] = { ...w, ...rect, restore: w.restore && clampRect(w.restore, vp) };
      }
      return { ...s, vp, windows };
    }
  }
}

export interface KeyInput { key: string; ctrl: boolean; meta: boolean; alt: boolean; shift: boolean }

/** Shortcuts. Ctrl/Cmd+W, Ctrl/Cmd+M and Ctrl+Tab are the spec's; a normal browser tab keeps Ctrl+W and
 *  Ctrl+Tab for itself, so Alt+W, Alt+M and Alt+` do the same, and Alt+arrows snap or maximize. */
export function keyToAction(s: State, k: KeyInput): Action | null {
  const key = k.key.length === 1 ? k.key.toLowerCase() : k.key;
  const id = s.focused;
  if ((k.ctrl && key === 'Tab') || (k.alt && key === '`')) return { type: 'cycle' };
  if (!id) return null;
  const mod = k.ctrl || k.meta || k.alt;
  if (mod && key === 'w') return { type: 'close', id };
  if (mod && key === 'm') return { type: 'minimize', id };
  if (k.alt && key === 'ArrowLeft') return { type: 'snap', id, side: 'left' };
  if (k.alt && key === 'ArrowRight') return { type: 'snap', id, side: 'right' };
  if (k.alt && key === 'ArrowUp') return { type: 'maximize', id };
  if (k.alt && key === 'ArrowDown') return { type: 'restore', id };
  return null;
}
