import { describe, expect, it } from 'vitest';
import { MAX_SCALE, MIN_ROW, columns, openingOrder, overviewLayout, overviewMove } from '../src/overview/layout';
import { initialState, reduce, type Action, type State } from '../src/wm/reducer';

const VP = { w: 1440, h: 900 };
const open = (n: number, vp = VP): State => Array.from({ length: n }, () => ({ type: 'open', app: 'files', title: 'Files' }) as Action).reduce(reduce, initialState(vp));
const ids = (s: State) => openingOrder(s).map((w) => w.id);
const inside = (a: { x: number; y: number; w: number; h: number }, vp = VP) => a.x >= 0 && a.y >= 32 && a.x + a.w <= vp.w + 0.5 && a.y + a.h <= vp.h + 0.5;
const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('overview layout', () => {
  it('numbers windows in opening order (not stacking order), minimized ones last', () => {
    let s = open(4);
    s = reduce(s, { type: 'focus', id: 'files-1' }); // raised: its number does not change
    s = reduce(s, { type: 'minimize', id: 'files-2' });
    expect(ids(s)).toEqual(['files-1', 'files-3', 'files-4', 'files-2']);
    const l = overviewLayout(s, VP, s.focused);
    expect([l.open, l.cards.at(-1)!.min, l.tray !== null]).toEqual([3, true, true]);
  });
  it('none: no cards and no tray', () => {
    expect(overviewLayout(initialState(VP), VP, null)).toMatchObject({ cards: [], open: 0, rows: 0, tray: null });
  });
  for (const n of [1, 3, 6, 8, 9, 14, 30, 50]) {
    for (const vp of [VP, { w: 1024, h: 640 }]) {
      it(`${n} windows on ${vp.w}x${vp.h}: thumbnails on screen, apart, never above the scale ceiling`, () => {
        const s = open(n, vp);
        for (const selected of [ids(s)[0], ids(s).at(-1)!]) {
          const l = overviewLayout(s, vp, selected);
          const shown = l.cards.filter((c) => c.shown);
          expect(shown.map((c) => c.id)).toContain(selected); // the selection is always on screen
          for (const c of shown) {
            expect(c.scale).toBeLessThanOrEqual(MAX_SCALE);
            expect(inside(c.thumb, vp), `${c.id} ${JSON.stringify(c.thumb)}`).toBe(true);
          }
          shown.forEach((a, i) => shown.slice(i + 1).forEach((b) => expect(overlap(a.thumb, b.thumb)).toBe(false)));
          if (n <= 8 && vp === VP) expect(shown).toHaveLength(n);
        }
      });
    }
  }
  it('past 8 the grid gets denser, then shows one screenful of rows at a time', () => {
    expect([columns(6), columns(8), columns(12), columns(13)]).toEqual([3, 4, 4, 5]);
    const s = open(30);
    const first = overviewLayout(s, VP, 'files-1');
    expect(first.rows).toBeGreaterThan(first.visibleRows);
    expect(first.cards[0].cell.h).toBeGreaterThan(0);
    expect(overviewLayout(s, VP, 'files-30').top).toBeGreaterThan(0);
    expect((VP.h - 168) / first.visibleRows).toBeGreaterThanOrEqual(MIN_ROW);
  });
  it('many minimized windows page along the tray', () => {
    let s = open(20);
    for (const id of ids(s)) s = reduce(s, { type: 'minimize', id });
    const l = overviewLayout(s, VP, 'files-20');
    expect(l.cards.find((c) => c.id === 'files-20')!.shown).toBe(true);
    for (const c of l.cards.filter((c) => c.shown)) expect(inside(c.thumb)).toBe(true);
  });
});

describe('overview arrows', () => {
  let s = open(8);
  for (const id of ['files-7', 'files-8']) s = reduce(s, { type: 'minimize', id });
  const l = overviewLayout(s, VP, 'files-1'); // 6 in a 3x2 grid, 2 in the tray
  it('left and right walk the numbers and stop at the ends', () => {
    expect([overviewMove(l, 0, 'ArrowLeft'), overviewMove(l, 0, 'ArrowRight'), overviewMove(l, 7, 'ArrowRight')]).toEqual([0, 1, 7]);
    expect([overviewMove(l, 4, 'Home'), overviewMove(l, 4, 'End')]).toEqual([0, 7]);
  });
  it('up and down move by rows, and into and out of the tray', () => {
    expect(overviewMove(l, 1, 'ArrowDown')).toBe(4);
    expect(overviewMove(l, 4, 'ArrowUp')).toBe(1);
    expect(overviewMove(l, 1, 'ArrowUp')).toBe(1);
    expect(overviewMove(l, 3, 'ArrowDown')).toBe(6);
    expect(overviewMove(l, 6, 'ArrowUp')).toBe(3);
    expect(overviewMove(l, 6, 'ArrowDown')).toBe(6);
  });
  it('a shorter last row catches the columns above its end', () => {
    const five = overviewLayout(open(5), VP, 'files-1');
    expect(overviewMove(five, 2, 'ArrowDown')).toBe(4);
  });
});
