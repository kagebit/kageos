// Where every window goes in the Overview. Pure: no DOM. Open windows form a grid in the order they were
// opened; minimized ones sit apart in a tray below. Past 8 the grid gets denser; when rows would get too
// small it shows one screenful of rows at a time, following the selection.
import type { Rect, State, Viewport, Win } from '../wm/reducer';
import { MENU_H } from '../wm/reducer';

export const SIDE = 48;
export const GAP = 24;
export const LABEL_H = 52; // the label under each thumbnail
export const MIN_ROW = 190; // a row (thumbnail and label) is never smaller than this
export const MAX_SCALE = 0.6; // one ceiling, so small windows still look small
const TOP = MENU_H + 72; // below the heading
const KEYS_H = 64; // the key help at the bottom
export const TRAY_H = 140;
const TRAY_LEAD = 142; // the word "Minimized"
const TRAY_THUMB = { w: 160, h: 96 };
const TRAY_MIN_PITCH = 130;
const TRAY_MAX_PITCH = 340;

export interface Card {
  id: string;
  min: boolean;
  shown: boolean; // false: on a row or a tray page that is not on screen now
  cell: Rect; // the room it has
  thumb: Rect; // the window, scaled, inside that room
  scale: number;
  beside: boolean; // tray: the label fits beside the thumbnail
}
export interface Layout {
  cards: Card[]; // open windows first, then minimized, each in opening order: the numbers 1, 2, 3…
  open: number;
  cols: number;
  rows: number;
  visibleRows: number;
  top: number; // first row on screen
  tray: number | null; // y of the tray
}

const opened = (id: string) => Number(id.slice(id.lastIndexOf('-') + 1));

export function openingOrder(s: State): Win[] {
  const all = Object.values(s.windows).sort((a, b) => opened(a.id) - opened(b.id));
  return [...all.filter((w) => w.state !== 'minimized'), ...all.filter((w) => w.state === 'minimized')];
}

export function columns(n: number): number {
  return n <= 3 ? Math.max(1, n) : n === 4 ? 2 : n <= 6 ? 3 : n <= 12 ? 4 : 5;
}

const fit = (w: Win, room: { w: number; h: number }) => Math.min(room.w / w.w, room.h / w.h, MAX_SCALE);

export function overviewLayout(s: State, vp: Viewport, selected: string | null): Layout {
  const wins = openingOrder(s);
  const grid = wins.filter((w) => w.state !== 'minimized');
  const mins = wins.slice(grid.length);
  const tray = mins.length ? vp.h - KEYS_H - TRAY_H : null;
  const areaW = Math.max(200, vp.w - 2 * SIDE);
  const areaH = Math.max(MIN_ROW, (tray ?? vp.h - KEYS_H) - TOP);

  const n = grid.length;
  const cols = Math.max(1, Math.min(columns(n), Math.floor(areaW / 240)));
  const rows = Math.ceil(n / cols);
  const visibleRows = Math.max(1, Math.min(rows, Math.floor(areaH / MIN_ROW)));
  const at = grid.findIndex((w) => w.id === selected);
  const top = at < 0 ? 0 : Math.min(Math.floor(Math.floor(at / cols) / visibleRows) * visibleRows, Math.max(0, rows - visibleRows));
  const cellW = (areaW - (cols - 1) * GAP) / cols;
  const cellH = (areaH / Math.max(1, visibleRows)) - LABEL_H;
  // Rows are as tall as their tallest thumbnail, and the whole stack is centred.
  const rowH = Array.from({ length: rows }, (_, r) => Math.max(...grid.slice(r * cols, (r + 1) * cols).map((w) => w.h * fit(w, { w: cellW, h: cellH }))));
  const used = rowH.slice(top, top + visibleRows).reduce((sum, h) => sum + h + LABEL_H, 0);
  const start = TOP + Math.max(0, (areaH - used) / 2);

  const cards: Card[] = grid.map((w, i) => {
    const r = Math.floor(i / cols);
    const shown = r >= top && r < top + visibleRows;
    const y = start + rowH.slice(top, Math.max(top, r)).reduce((sum, h) => sum + h + LABEL_H, 0);
    const cell = { x: SIDE + (i % cols) * (cellW + GAP), y, w: cellW, h: rowH[r] };
    const scale = fit(w, { w: cellW, h: cellH });
    const tw = w.w * scale, th = w.h * scale;
    return { id: w.id, min: false, shown, cell, thumb: { x: cell.x + (cellW - tw) / 2, y: y + cell.h - th, w: tw, h: th }, scale, beside: false };
  });

  if (tray !== null) {
    const room = Math.max(TRAY_MIN_PITCH, areaW - TRAY_LEAD);
    const perPage = Math.max(1, Math.floor(room / TRAY_MIN_PITCH));
    const pitch = Math.min(TRAY_MAX_PITCH, room / Math.min(mins.length, perPage));
    const sel = Math.max(0, mins.findIndex((w) => w.id === selected));
    const first = Math.floor(sel / perPage) * perPage;
    const beside = pitch >= 300;
    mins.forEach((w, i) => {
      const cell = { x: SIDE + TRAY_LEAD + (i - first) * pitch, y: tray + 20, w: Math.min(TRAY_THUMB.w, pitch - 20), h: TRAY_THUMB.h };
      const scale = fit(w, cell);
      const tw = w.w * scale, th = w.h * scale;
      cards.push({ id: w.id, min: true, shown: i >= first && i < first + perPage, cell, thumb: { x: cell.x + (cell.w - tw) / 2, y: cell.y + (cell.h - th) / 2, w: tw, h: th }, scale, beside });
    });
  }
  return { cards, open: n, cols, rows, visibleRows, top, tray };
}

export type Arrow = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

/** The card an arrow goes to from card i. */
export function overviewMove(l: Layout, i: number, key: Arrow): number {
  const last = l.cards.length - 1;
  if (last < 0) return 0;
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  if (key === 'ArrowLeft') return Math.max(0, i - 1);
  if (key === 'ArrowRight') return Math.min(last, i + 1);
  const centre = (j: number) => l.cards[j].cell.x + l.cards[j].cell.w / 2;
  const nearest = (from: number, to: number) => {
    let best = i;
    for (let j = from; j <= to; j++) if (l.cards[j].shown && (best === i || Math.abs(centre(j) - centre(i)) < Math.abs(centre(best) - centre(i)))) best = j;
    return best;
  };
  const down = key === 'ArrowDown';
  if (i >= l.open) { // in the tray: up goes to the last row on screen
    if (down || !l.open) return i;
    const row = Math.min(l.rows, l.top + l.visibleRows) - 1;
    return nearest(row * l.cols, Math.min(l.open, (row + 1) * l.cols) - 1);
  }
  const next = i + (down ? l.cols : -l.cols);
  if (next >= 0 && next < l.open) return next;
  if (!down) return i;
  if (Math.floor(i / l.cols) < l.rows - 1) return l.open - 1; // a shorter last row
  return l.open <= last ? nearest(l.open, last) : i;
}
