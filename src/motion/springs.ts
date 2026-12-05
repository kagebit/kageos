// The only springs in kageOS (direction: one set for the whole system, never improvised per component).
import type { Transition } from 'motion/react';

/** Windows opening, restoring, snapping: fast, almost no bounce (~280 ms). */
export const WINDOW: Transition = { type: 'spring', stiffness: 520, damping: 40, mass: 1 };
/** Minimize: the window travels to the Dock (~320 ms). */
export const MINIMIZE: Transition = { type: 'spring', stiffness: 420, damping: 42, mass: 1 };
/** Dock magnification follows the pointer with a soft spring. */
export const DOCK = { stiffness: 420, damping: 32, mass: 0.6 };
/** Reduced motion: everything is a 120 ms fade. */
export const FADE: Transition = { duration: 0.12, ease: 'linear' };
/** Reduced motion for a window: nothing travels or grows, only opacity fades. */
export const STILL: Transition = { ...FADE, x: { duration: 0 }, y: { duration: 0 }, scale: { duration: 0 } };
