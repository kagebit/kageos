import { describe, expect, it } from 'vitest';
import { KEEP_VISIBLE, initialState, reduce, snapshot } from '../src/wm/reducer';

const VP = { w: 1440, h: 900 };

describe('window layout persistence', () => {
  const s = [
    { type: 'launch', app: 'files', title: 'Files' },
    { type: 'launch', app: 'terminal', title: 'Terminal' },
  ].reduce((st, a) => reduce(st, a as never), initialState(VP));
  const moved = reduce(s, { type: 'move', id: s.order[1], x: 400, y: 300 });

  it('a snapshot restores windows, order, focus and the id counter', () => {
    const back = reduce(initialState(VP), { type: 'hydrate', data: JSON.parse(JSON.stringify(snapshot(moved))) });
    expect(back.order).toEqual(moved.order);
    expect(back.focused).toBe(moved.focused);
    expect(back.windows[moved.order[1]]).toMatchObject({ x: 400, y: 300 });
    expect(back.seq).toBe(moved.seq);
  });
  it('garbage changes nothing', () => {
    const empty = initialState(VP);
    for (const data of [null, 42, 'x', { windows: 'no' }, { order: [1], windows: {} }]) expect(reduce(empty, { type: 'hydrate', data })).toBe(empty);
  });
  it('broken windows are dropped, the rest kept', () => {
    const data = JSON.parse(JSON.stringify(snapshot(moved)));
    data.windows[data.order[0]].w = 'wide';
    const back = reduce(initialState(VP), { type: 'hydrate', data });
    expect(back.order).toEqual([moved.order[1]]);
  });
  it('a layout saved on a bigger screen is pulled back on screen', () => {
    const data = JSON.parse(JSON.stringify(snapshot(reduce(s, { type: 'move', id: s.order[1], x: 1380, y: 850 }))));
    const small = reduce(initialState({ w: 1024, h: 640 }), { type: 'hydrate', data });
    const w = small.windows[s.order[1]];
    expect(w.x).toBeLessThanOrEqual(1024 - KEEP_VISIBLE);
    expect(w.y).toBeLessThanOrEqual(640 - 36);
  });
});
