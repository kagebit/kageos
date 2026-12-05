// The startup ("hills"): it plays on the first visit only, can always be skipped, and can be replayed.
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { focusWindow } from '../focus';
import { useWm } from '../wm/store';

export const BOOT_KEY = 'kageos:boot';
export const BOOT_MS = 2400;
export const STILL_MS = 600 + 120; // reduced motion: a still frame, then a 120 ms fade

/** True once per browser. When storage is blocked the visit cannot be remembered, so nothing plays
 *  rather than playing on every visit. */
export function takeFirstVisit(storage?: Pick<globalThis.Storage, 'getItem' | 'setItem'>): boolean {
  try {
    const s = storage ?? globalThis.localStorage;
    if (s.getItem(BOOT_KEY) !== null) return false;
    s.setItem(BOOT_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

const KEEPS_PLAYING = new Set(['Tab', 'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'Fn']);
/** Any key skips, except Tab (it reaches the Skip button) and the modifiers on their own. */
export const skips = (key: string) => !KEEPS_PLAYING.has(key);

interface Boot { playing: boolean; back: HTMLElement | null; play: () => void; end: () => void }

export const useBoot = create<Boot>((set, get) => ({
  playing: false,
  back: null,
  play: () => set({ playing: true, back: typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null) }),
  end: () => {
    const { playing, back } = get();
    if (!playing) return;
    flushSync(() => set({ playing: false, back: null })); // the desktop stops being inert before focus moves
    // Later, so the key or click that skipped can never act on what receives the focus.
    setTimeout(() => {
      if (back?.isConnected && back !== document.body) back.focus();
      else focusWindow(useWm.getState().state.focused);
    });
  },
}));

export const bootOnFirstVisit = () => { if (takeFirstVisit()) useBoot.getState().play(); };
