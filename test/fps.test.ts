import { describe, expect, it } from 'vitest';
import { frameMeter } from '../src/fps';

/** Feeds frames every `step` ms from `from` up to `to`; returns the last timestamp. */
function run(m: ReturnType<typeof frameMeter>, step: number, from: number, to: number) {
  let t = from;
  for (; t <= to; t += step) m.frame(t);
  return t - step;
}

describe('frame meter', () => {
  it('reads the real rate from the timestamps', () => {
    for (const hz of [30, 60, 144]) {
      const m = frameMeter();
      const end = run(m, 1000 / hz, 100, 3100);
      expect(m.read(end)).toEqual({ fps: hz, slow: 0 });
    }
  });
  it('a reader that comes late does not inflate the number (the old bug counted frames per timer tick)', () => {
    const m = frameMeter();
    const end = run(m, 1000 / 60, 0, 4000); // four seconds of frames, read once
    expect(m.read(end + 400)?.fps).toBe(60);
  });
  it('is a moving average: only the last second counts', () => {
    const m = frameMeter();
    const mid = run(m, 1000 / 60, 0, 3000);
    const end = run(m, 1000 / 20, mid + 50, mid + 2050);
    expect(m.read(end)?.fps).toBe(20);
  });
  it('counts stutters over 50 ms inside the window', () => {
    const m = frameMeter();
    const end = run(m, 10, 0, 500);
    m.frame(end + 120);
    expect(m.read(end + 120)?.slow).toBe(1);
  });
  it('says nothing when it has nothing real: no frames, one frame, too short, stale, or after a reset', () => {
    const m = frameMeter();
    expect(m.read(0)).toBeNull();
    m.frame(10);
    expect(m.read(10)).toBeNull();
    m.frame(27);
    expect(m.read(27)).toBeNull();
    const end = run(m, 16, 40, 1500);
    expect(m.read(end)).not.toBeNull();
    expect(m.read(end + 1500)).toBeNull();
    m.reset();
    expect(m.read(end)).toBeNull();
  });
});
