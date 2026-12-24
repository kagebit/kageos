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
/** The corner of a window, px (--radius-win in tokens.css). */
export const ROUND = 18;
/** The solid shape a box sweeps on its way to its shadow, as a clip-path of a layer REACH px larger on each side.
    Walked clockwise around the round corners: the side that looks away from the light is the one that moves. */
export function cast(v: Point, r = ROUND): string {
  const points: string[] = [];
  const at = (far: boolean, n: number, move: number) => `calc(${far ? 100 : 0}% + ${((far ? -1 : 1) * (REACH + r) + n * r + move).toFixed(1)}px)`;
  for (let q = 0; q < 4; q++) for (let k = 0; k <= 6; k++) {
    const a = ((q * 90 + k * 15) * Math.PI) / 180, x = Math.cos(a), y = Math.sin(a);
    const moves = x * v.x + y * v.y > 1e-9;
    points.push(`${at(q === 0 || q === 3, x, moves ? v.x : 0)} ${at(q < 2, y, moves ? v.y : 0)}`);
  }
  return `polygon(${points.join(', ')})`;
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
