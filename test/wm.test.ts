import { describe, expect, it } from 'vitest';
import {
  DOCK_ZONE, KEEP_VISIBLE, MENU_H, MIN_H, MIN_W, TITLE_H,
  clampRect, initialState, keyToAction, reduce, resizeRect, snapTarget, workArea,
  type Action, type State,
} from '../src/wm/reducer';

const VP = { w: 1440, h: 900 };
const run = (actions: Action[], s: State = initialState(VP)) => actions.reduce(reduce, s);
const open = (app = 'notes', title = 'Notes'): Action => ({ type: 'open', app, title });
const top = (s: State) => s.order[s.order.length - 1];

describe('open', () => {
  it('opens a window, focuses it and puts it on top', () => {
    const s = run([open()]);
    const id = top(s);
    expect(s.focused).toBe(id);
    expect(s.windows[id]).toMatchObject({ app: 'notes', title: 'Notes', w: 720, h: 480, state: 'normal' });
  });
  it('opens whole on a narrow screen, so the controls on its right edge stay in reach', () => {
    for (const vp of [{ w: 375, h: 812 }, { w: 800, h: 600 }]) {
      const s = run([open(), open(), open(), open()], initialState(vp));
      for (const w of Object.values(s.windows)) { expect(w.x).toBeGreaterThanOrEqual(0); expect(w.x + w.w).toBeLessThanOrEqual(vp.w); }
    }
    expect(run([open()]).windows[top(run([open()]))].x).toBe(120); // on a desktop the cascade starts where it did
  });
  it('cascades new windows by 32 px and keeps them on screen', () => {
    const s = run([open(), open(), open()]);
    const [a, b, c] = s.order.map((id) => s.windows[id]);
    expect(b.x - a.x).toBe(32);
    expect(c.y - b.y).toBe(32);
  });
  it('a window never opens larger than the work area', () => {
    const s = run([open()], initialState({ w: 600, h: 500 }));
    const w = s.windows[top(s)];
    const wa = workArea({ w: 600, h: 500 });
    expect(w.w).toBeLessThanOrEqual(wa.w);
    expect(w.h).toBeLessThanOrEqual(wa.h);
  });
});

describe('launch (Dock)', () => {
  it('opens the app when it has no window', () => {
    const s = run([{ type: 'launch', app: 'files', title: 'Files' }]);
    expect(Object.values(s.windows)).toHaveLength(1);
  });
  it('focuses and restores an existing window instead of opening another', () => {
    let s = run([{ type: 'launch', app: 'files', title: 'Files' }, open()]);
    const files = s.order[0];
    s = run([{ type: 'minimize', id: files }, { type: 'launch', app: 'files', title: 'Files' }], s);
    expect(Object.values(s.windows)).toHaveLength(2);
    expect(s.windows[files].state).toBe('normal');
    expect(top(s)).toBe(files);
    expect(s.focused).toBe(files);
  });
});

describe('focus and stacking', () => {
  it('focus moves a window to the top of the stack', () => {
    const s0 = run([open(), open(), open()]);
    const bottom = s0.order[0];
    const s = reduce(s0, { type: 'focus', id: bottom });
    expect(top(s)).toBe(bottom);
    expect(s.focused).toBe(bottom);
    expect(s.order).toHaveLength(3);
  });
  it('focusing an unknown id changes nothing', () => {
    const s0 = run([open()]);
    expect(reduce(s0, { type: 'focus', id: 'nope' })).toBe(s0);
  });
  it('cycle focuses the window under the top one and keeps every window', () => {
    const s0 = run([open(), open(), open()]);
    const s = reduce(s0, { type: 'cycle' });
    expect(top(s)).toBe(s0.order[0]);
    expect(new Set(s.order)).toEqual(new Set(s0.order));
  });
  it('cycle skips minimized windows', () => {
    let s = run([open(), open(), open()]);
    s = reduce(s, { type: 'minimize', id: s.order[0] });
    s = reduce(s, { type: 'cycle' });
    expect(s.windows[s.focused!].state).not.toBe('minimized');
  });
});

describe('move', () => {
  it('moves to an absolute position', () => {
    const s0 = run([open()]);
    const id = top(s0);
    const s = reduce(s0, { type: 'move', id, x: 300, y: 200 });
    expect(s.windows[id]).toMatchObject({ x: 300, y: 200 });
  });
  it('a window dragged off screen keeps its title bar reachable', () => {
    const s0 = run([open()]);
    const id = top(s0);
    const far = reduce(s0, { type: 'move', id, x: 5000, y: 5000 }).windows[id];
    expect(far.x).toBe(VP.w - KEEP_VISIBLE);
    expect(far.y).toBe(VP.h - TITLE_H);
    const neg = reduce(s0, { type: 'move', id, x: -5000, y: -5000 }).windows[id];
    expect(neg.x).toBe(KEEP_VISIBLE - neg.w);
    expect(neg.y).toBe(MENU_H); // never under the menu bar
  });
  it('dragging a maximized window gives it back its normal size', () => {
    let s = run([open()]);
    const id = top(s);
    s = reduce(s, { type: 'maximize', id });
    s = reduce(s, { type: 'move', id, x: 400, y: 300 });
    expect(s.windows[id]).toMatchObject({ state: 'normal', w: 720, h: 480, x: 400, y: 300 });
  });
});

describe('resize by edges', () => {
  const start = { x: 200, y: 200, w: 720, h: 480 };
  it('east and south grow from the right and bottom edges', () => {
    expect(resizeRect(start, 'se', 100, 50, VP)).toEqual({ x: 200, y: 200, w: 820, h: 530 });
  });
  it('west and north move the origin and keep the opposite edge', () => {
    expect(resizeRect(start, 'nw', -50, -40, VP)).toEqual({ x: 150, y: 160, w: 770, h: 520 });
  });
  it('never smaller than the minimum size, anchored on the opposite edge', () => {
    const r = resizeRect(start, 'nw', 2000, 2000, VP);
    expect(r).toEqual({ x: 200 + 720 - MIN_W, y: 200 + 480 - MIN_H, w: MIN_W, h: MIN_H });
    expect(resizeRect(start, 'e', -2000, 0, VP).w).toBe(MIN_W);
  });
  it('the top edge cannot go under the menu bar', () => {
    const r = resizeRect(start, 'n', 0, -2000, VP);
    expect(r.y).toBe(MENU_H);
    expect(r.y + r.h).toBe(start.y + start.h);
  });
  it('the resize action stores the result', () => {
    const s0 = run([open()]);
    const id = top(s0);
    const w = s0.windows[id];
    const s = reduce(s0, { type: 'resize', id, edge: 'e', start: w, dx: 40, dy: 0 });
    expect(s.windows[id].w).toBe(w.w + 40);
  });
});

describe('minimize, maximize, restore', () => {
  it('minimize hides it and focuses the next visible window', () => {
    const s0 = run([open(), open()]);
    const [a, b] = s0.order;
    const s = reduce(s0, { type: 'minimize', id: b });
    expect(s.windows[b].state).toBe('minimized');
    expect(s.focused).toBe(a);
  });
  it('minimizing the last visible window leaves nothing focused', () => {
    const s0 = run([open()]);
    expect(reduce(s0, { type: 'minimize', id: top(s0) }).focused).toBeNull();
  });
  it('maximize fills the work area and toggles back to the same rect', () => {
    const s0 = run([open()]);
    const id = top(s0);
    const before = s0.windows[id];
    const max = reduce(s0, { type: 'maximize', id }).windows[id];
    expect(max).toMatchObject({ state: 'maximized', ...workArea(VP) });
    const back = reduce(reduce(s0, { type: 'maximize', id }), { type: 'maximize', id }).windows[id];
    expect(back).toMatchObject({ state: 'normal', x: before.x, y: before.y, w: before.w, h: before.h });
  });
  it('restore brings a minimized maximized window back maximized', () => {
    let s = run([open()]);
    const id = top(s);
    s = run([{ type: 'maximize', id }, { type: 'minimize', id }, { type: 'restore', id }], s);
    expect(s.windows[id].state).toBe('maximized');
    expect(s.focused).toBe(id);
  });
});

describe('close', () => {
  it('closing the focused window focuses the next one on top', () => {
    const s0 = run([open(), open(), open()]);
    const [a, b, c] = s0.order;
    const s = reduce(s0, { type: 'close', id: c });
    expect(s.windows[c]).toBeUndefined();
    expect(s.order).toEqual([a, b]);
    expect(s.focused).toBe(b);
  });
  it('closing a window that is not focused keeps the focus', () => {
    const s0 = run([open(), open()]);
    const [a, b] = s0.order;
    expect(reduce(s0, { type: 'close', id: a }).focused).toBe(b);
  });
  it('closing the last window leaves nothing focused', () => {
    const s0 = run([open()]);
    const s = reduce(s0, { type: 'close', id: top(s0) });
    expect(s.order).toEqual([]);
    expect(s.focused).toBeNull();
  });
  it('closing an unknown id changes nothing', () => {
    const s0 = run([open()]);
    expect(reduce(s0, { type: 'close', id: 'nope' })).toBe(s0);
  });
});

describe('snap to halves', () => {
  it('snapTarget: pointer at the left or right edge, or the top for maximize', () => {
    expect(snapTarget({ x: 2, y: 400 }, VP)).toBe('left');
    expect(snapTarget({ x: VP.w - 2, y: 400 }, VP)).toBe('right');
    expect(snapTarget({ x: 700, y: MENU_H + 1 }, VP)).toBe('max');
    expect(snapTarget({ x: 700, y: 400 }, VP)).toBeNull();
  });
  it('snap fills a half of the work area and remembers the previous rect', () => {
    const s0 = run([open()]);
    const id = top(s0);
    const before = s0.windows[id];
    const wa = workArea(VP);
    const left = reduce(s0, { type: 'snap', id, side: 'left' }).windows[id];
    expect(left).toMatchObject({ state: 'snapped-left', x: 0, y: wa.y, w: wa.w / 2, h: wa.h });
    const right = reduce(s0, { type: 'snap', id, side: 'right' }).windows[id];
    expect(right).toMatchObject({ state: 'snapped-right', x: wa.w / 2, w: wa.w / 2 });
    const back = reduce(reduce(s0, { type: 'snap', id, side: 'left' }), { type: 'restore', id }).windows[id];
    expect(back).toMatchObject({ state: 'normal', x: before.x, y: before.y, w: before.w, h: before.h });
  });
});

describe('viewport', () => {
  it('a smaller viewport pulls windows back on screen and refits maximized ones', () => {
    let s = run([open(), open()]);
    const [a, b] = s.order;
    s = reduce(s, { type: 'move', id: a, x: 1300, y: 700 });
    s = reduce(s, { type: 'maximize', id: b });
    const vp = { w: 1024, h: 640 };
    s = reduce(s, { type: 'viewport', ...vp });
    expect(s.windows[a].x).toBeLessThanOrEqual(vp.w - KEEP_VISIBLE);
    expect(s.windows[a].y).toBeLessThanOrEqual(vp.h - TITLE_H);
    expect(s.windows[b]).toMatchObject(workArea(vp));
  });
  it('clampRect also shrinks a window bigger than the work area', () => {
    const wa = workArea({ w: 800, h: 600 });
    const r = clampRect({ x: 0, y: 0, w: 2000, h: 2000 }, { w: 800, h: 600 });
    expect(r.w).toBe(wa.w);
    expect(r.h).toBe(wa.h);
    expect(wa.h).toBe(600 - MENU_H - DOCK_ZONE);
  });
});

describe('keyboard shortcuts', () => {
  const s = run([open(), open()]);
  const id = top(s);
  const key = (k: string, mods: Partial<{ ctrl: boolean; meta: boolean; alt: boolean; shift: boolean }> = {}) =>
    keyToAction(s, { key: k, ctrl: false, meta: false, alt: false, shift: false, ...mods });
  it('Ctrl or Cmd + W closes, + M minimizes, Ctrl + Tab cycles', () => {
    expect(key('w', { ctrl: true })).toEqual({ type: 'close', id });
    expect(key('w', { meta: true })).toEqual({ type: 'close', id });
    expect(key('m', { ctrl: true })).toEqual({ type: 'minimize', id });
    expect(key('Tab', { ctrl: true })).toEqual({ type: 'cycle' });
  });
  it('Alt versions work where the browser keeps Ctrl+W and Ctrl+Tab for itself', () => {
    expect(key('w', { alt: true })).toEqual({ type: 'close', id });
    expect(key('m', { alt: true })).toEqual({ type: 'minimize', id });
    expect(key('`', { alt: true })).toEqual({ type: 'cycle' });
    expect(key('ArrowLeft', { alt: true })).toEqual({ type: 'snap', id, side: 'left' });
    expect(key('ArrowUp', { alt: true })).toEqual({ type: 'maximize', id });
  });
  it('plain keys and no focused window give no action', () => {
    expect(key('w')).toBeNull();
    const empty = initialState(VP);
    expect(keyToAction(empty, { key: 'w', ctrl: true, meta: false, alt: false, shift: false })).toBeNull();
  });
});

describe('purity', () => {
  it('never mutates the previous state', () => {
    const s0 = run([open(), open()]);
    const frozen = JSON.stringify(s0);
    reduce(s0, { type: 'close', id: top(s0) });
    reduce(s0, { type: 'maximize', id: s0.order[0] });
    reduce(s0, { type: 'move', id: s0.order[0], x: 1, y: 1 });
    expect(JSON.stringify(s0)).toBe(frozen);
  });
});
