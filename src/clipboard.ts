// Copy and paste between kageOS and the computer, like a remote desktop would. The async Clipboard API needs a
// secure context (https or localhost) and, for reading, the browser's permission; when it says no, the
// keyboard (Ctrl+C / Ctrl+V) still works and the caller says so.

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export async function readText(): Promise<string | null> {
  try { return await navigator.clipboard.readText(); } catch { return null; }
}

/** The text selected on the page, or inside the focused input or textarea. */
export function selectedText(el: Element | null = document.activeElement): string {
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.isConnected) {
    const { selectionStart: a, selectionEnd: b, value } = el;
    if (a !== null && b !== null && a !== b) return value.slice(a, b);
  }
  return window.getSelection()?.toString() ?? '';
}

/** Types text into an input or textarea at the caret, the way a paste would (React sees the change). */
const TEXT_INPUTS = new Set(['text', 'search', 'url', 'email', 'tel', '']);

export function insertText(el: Element | null, text: string): boolean {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !el.isConnected || el.readOnly || el.disabled) return false;
  if (el instanceof HTMLInputElement && !TEXT_INPUTS.has(el.type)) return false; // never into a slider, a checkbox or a file picker
  el.focus();
  const single = el instanceof HTMLInputElement ? text.replace(/\r?\n/g, ' ') : text;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  // The native setter, then an input event: what React listens to for controlled fields.
  const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, el.value.slice(0, start) + single + el.value.slice(end));
  el.setSelectionRange(start + single.length, start + single.length);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/** Select everything in a field, or in an element's text. */
export function selectAll(el: Element | null) {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) { el.select(); return; }
  if (!el) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}
