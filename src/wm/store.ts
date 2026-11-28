import { create } from 'zustand';
import { initialState, reduce, snapshot, type Action, type State } from './reducer';

interface WmStore { state: State; dispatch: (a: Action) => void }

const vp = typeof window === 'undefined' ? { w: 1440, h: 900 } : { w: window.innerWidth, h: window.innerHeight };

/** Zustand only holds the reducer's state; every change goes through reduce(). */
export const useWm = create<WmStore>((set) => ({
  state: initialState(vp),
  dispatch: (a) => set((s) => {
    const next = reduce(s.state, a);
    return next === s.state ? s : { state: next };
  }),
}));

const LAYOUT_KEY = 'kageos:layout';

/** Restores the saved window layout (localStorage) and keeps saving it. Returns whether anything was restored.
 *  Storage can be blocked or full: never throws. */
export function startLayoutPersistence(storage: Storage | undefined = globalThis.localStorage): boolean {
  try {
    const raw = storage?.getItem(LAYOUT_KEY);
    if (raw) useWm.getState().dispatch({ type: 'hydrate', data: JSON.parse(raw) });
  } catch { /* unreadable: start fresh */ }
  let timer: ReturnType<typeof setTimeout> | undefined;
  useWm.subscribe((s) => {
    clearTimeout(timer);
    timer = setTimeout(() => { try { storage?.setItem(LAYOUT_KEY, JSON.stringify(snapshot(s.state))); } catch { /* full or blocked */ } }, 300);
  });
  return useWm.getState().state.order.length > 0;
}
