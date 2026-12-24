// The light of the desktop. Every window throws one flat shadow, away from the moon, and the moon can be moved.
import { create } from 'zustand';

export interface Point { x: number; y: number }
interface Box extends Point { w: number; h: number }

export const MOON_KEY = 'kageos:moon';
const START: Point = { x: 0.82, y: 0.2 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Fractions of the sky. It never goes under the hills, so it can always be picked up again. */
export const inSky = (p: Point): Point => ({ x: clamp(p.x, 0.04, 0.96), y: clamp(p.y, 0.08, 0.6) });

/** The most a shadow sticks out, px: the shadow layer is this much larger than its window (app.css). */
export const REACH = 72;
/** How far a box's shadow falls: away from the light, longer the further it is; a window in front stands higher. */
export function fall(moon: Point, r: Box, front: boolean): Point {
  const dx = r.x + r.w / 2 - moon.x, dy = r.y + r.h / 2 - moon.y;
  const d = Math.hypot(dx, dy) || 1;
  const len = clamp(d * 0.09, 18, REACH) * (front ? 1 : 0.55);
  return { x: Math.round((dx / d) * len), y: Math.round((dy / d) * len) };
}
/** The solid shape between a box and its shadow, as a clip-path of a layer REACH px larger on each side. */
export function cast({ x, y }: Point): string {
  const at = (right: boolean, low: boolean, moved: boolean) =>
    `calc(${right ? `100% - ${REACH}px` : `${REACH}px`} + ${moved ? x : 0}px) calc(${low ? `100% - ${REACH}px` : `${REACH}px`} + ${moved ? y : 0}px)`;
  // clockwise from the top left; the corner facing the light stays, the opposite one moves, the other two do both
  const corners: [boolean, boolean][] = [[false, false], [true, false], [true, true], [false, true]];
  const facing = corners.findIndex(([r, l]) => r === x < 0 && l === y < 0);
  const from = [0, 1, 2, 3].map((i) => corners[(facing + i) % 4]);
  return `polygon(${[at(...from[0], false), at(...from[1], false), at(...from[1], true), at(...from[2], true), at(...from[3], true), at(...from[3], false)].join(', ')})`;
}

function saved(): (Point & { moved: boolean }) | null {
  try {
    const p = JSON.parse(localStorage.getItem(MOON_KEY) ?? 'null');
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { ...inSky(p), moved: true } : null;
  } catch { return null; }
}

interface Moon extends Point { moved: boolean; to: (p: Point) => void; keep: () => void }
export const useMoon = create<Moon>((set, get) => ({
  ...START, moved: false, ...saved(),
  to: (p) => set({ ...inSky(p), moved: true }),
  keep: () => { try { localStorage.setItem(MOON_KEY, JSON.stringify({ x: get().x, y: get().y })); } catch { /* storage blocked: it lasts this visit */ } },
}));
