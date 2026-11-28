import { create } from 'zustand';
import { initialState, reduce, type Action, type State } from './reducer';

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
