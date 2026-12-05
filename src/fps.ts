// Frame rate from requestAnimationFrame timestamps, as a moving average over the last second.
// frames per second = intervals between the frames in the window / the time they span, so a late reader
// (a delayed timer) cannot inflate it. Too little data or no recent frame is null, never a made-up number.

export const WINDOW_MS = 1000;
const MIN_SPAN_MS = 250;
const SLOW_MS = 50; // a frame that took longer than this: the page stuttered

export interface Reading { fps: number; slow: number }

export function frameMeter(windowMs = WINDOW_MS) {
  const at: number[] = [];
  return {
    frame(t: number) {
      at.push(t);
      // keep the frames of the window, plus the one just before it so the first interval is whole
      while (at.length > 2 && at[1] <= t - windowMs) at.shift();
    },
    reset() { at.length = 0; },
    read(now: number): Reading | null {
      if (at.length < 2) return null;
      const last = at[at.length - 1];
      const span = last - at[0];
      if (span < MIN_SPAN_MS || now - last > windowMs) return null;
      let slow = 0;
      for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > SLOW_MS) slow++;
      return { fps: Math.round(((at.length - 1) * 1000) / span), slow };
    },
  };
}
