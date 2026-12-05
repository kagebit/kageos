/** Puts the keyboard inside a window: the Terminal's prompt, the Notes text, Files, else the window itself. */
export function focusWindow(id: string | null) {
  const win = id ? document.querySelector<HTMLElement>(`[data-win="${id}"] .win`) : null;
  if (!win || win.contains(document.activeElement)) return; // an autofocus inside already has it
  const el = win.querySelector<HTMLElement>('.term-input input, textarea.notes-text, .files') ?? win;
  if (el === win) win.tabIndex = -1;
  el.focus({ preventScroll: true });
}
