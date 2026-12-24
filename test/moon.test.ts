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
  test('the shape is the window swept to its shadow: the side facing the light stays, the other moves', () => {
    const square = cast({ x: 30, y: 20 }, 0).slice(8, -1).split(', ');
    expect(square).toContain('calc(0% + 72.0px) calc(0% + 72.0px)'); // top left, lit
    expect(square).toContain('calc(100% + -42.0px) calc(100% + -52.0px)'); // bottom right, moved
    expect(cast({ x: -30, y: 20 }, 0)).toContain('calc(100% + -72.0px) calc(0% + 72.0px)'); // light on the other side
  });
  test('its corners are round like the window: no point reaches the corner of the box', () => {
    const points = cast({ x: 0, y: 0 }).slice(8, -1).split(', ');
    expect(points).not.toContain('calc(0% + 72.0px) calc(0% + 72.0px)');
    expect(points).toContain('calc(0% + 72.0px) calc(0% + 90.0px)'); // where the curve starts
  });
  test('it stays in the sky', () => {
    expect(inSky({ x: -1, y: 2 })).toEqual({ x: 0.04, y: 0.6 });
  });
});
