import { describe, expect, test } from 'vitest';
import { REACH, cast, fall, inSky } from '../src/moon';

const win = { x: 400, y: 300, w: 200, h: 100 }; // centre 500, 350

describe('the moon and the shadows', () => {
  test('a shadow falls away from the light, in every quadrant', () => {
    const signs = [[0, 0], [1000, 0], [1000, 700], [0, 700]].map(([x, y]) => { const s = fall({ x, y }, win, true); return [Math.sign(s.x), Math.sign(s.y)]; });
    expect(signs).toEqual([[1, 1], [-1, 1], [-1, -1], [1, -1]]);
  });
  test('further is longer, never past its layer; a window behind stands lower', () => {
    const len = (x: number, front = true) => { const s = fall({ x, y: 350 }, win, front); return Math.hypot(s.x, s.y); };
    expect(len(0)).toBeGreaterThan(len(300));
    expect(len(-9000)).toBe(REACH);
    expect(len(0, false)).toBeLessThan(len(0));
    expect(fall({ x: 500, y: 350 }, win, true)).toEqual({ x: 0, y: 0 }); // the light right above
  });
  test('the shape is the hull of the window and its shadow: the corner facing the light stays put', () => {
    const points = cast({ x: 30, y: 20 }).slice(8, -1).split(', ');
    expect(points).toHaveLength(6);
    expect(points[0]).toBe('calc(72px + 0px) calc(72px + 0px)');
    expect(points[3]).toBe('calc(100% - 72px + 30px) calc(100% - 72px + 20px)');
    expect(cast({ x: -30, y: 20 })).toContain('polygon(calc(100% - 72px + 0px) calc(72px + 0px)');
  });
  test('it stays in the sky', () => {
    expect(inSky({ x: -1, y: 2 })).toEqual({ x: 0.04, y: 0.6 });
  });
});
