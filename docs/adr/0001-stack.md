# ADR 0001 · Stack and window manager shape

Date: 2026-11-28 · Status: accepted (stack named by the plan and confirmed by the maintainer for v0.1)

## Decision
- **Vite 8 + React 19 + TypeScript**, state in **Zustand 5**, motion with **Motion 14** (`motion/react`). Exact versions pinned in `package.json`. No UI kits, no CDN; fonts are OFL from `@fontsource`, bundled and served from the same origin.
- **The window manager is a pure reducer** (`src/wm/reducer.ts`): every rule (cascade, clamping, minimum size, snapping, focus and stacking, shortcuts) is a function of state and action, tested without a browser. Zustand only stores its state.
- **Dragging and resizing do not go through React while the pointer moves**: the window frame's `transform`, `width` and `height` are written directly on each pointer event using the same pure helpers (`clampRect`, `resizeRect`, `snapTarget`); the reducer receives one action on release. Springs are only used for opening, minimizing and the Dock (`src/motion/springs.ts`, the one set of springs for the whole system).

## Why Motion over the Motion Reel Kit springs
Motion gives spring-driven motion values (`useSpring`, `useTransform`) for the Dock magnification and `AnimatePresence` for closing windows, with `useReducedMotion`. The kit's springs are tuned for video, not for interactive UI. MIT licence.

## Consequences
- Shortcuts: Ctrl/Cmd+W and Ctrl+Tab are kept by browsers in a normal tab, so Alt versions exist (Alt+W, Alt+M, Alt+`, Alt+arrows).
- FPS while dragging is measured with `npm run fps` (see README); the target is ≥ 50 on the maintainer's laptop.
