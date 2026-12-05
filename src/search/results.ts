// What Search lists: apps, files of the virtual disk (name, path and text) and actions. Pure: no DOM.
import { APPS, appInfo } from '../apps';
import { HOME, validateName, type DirNode, type Node, type Vfs } from '../vfs/core';
import type { State } from '../wm/reducer';

export type ActionId = 'note' | 'terminal' | 'overview' | 'files' | 'close' | 'layout' | 'next' | 'reset-disk' | 'replay';
export type Item = { key: string; label: string; sub?: string; icon: string; hint?: string; danger?: boolean } & (
  | { type: 'app'; app: string }
  | { type: 'file' | 'dir'; path: string }
  | { type: 'action'; action: ActionId }
  | { type: 'create'; path: string }
  | { type: 'grep'; command: string }
);
export interface Group { title: string; items: Item[] }
export type Mode = 'all' | 'actions' | 'files';
export interface Found { mode: Mode; q: string; groups: Group[]; items: Item[]; count: number; more: boolean; none: boolean }

export const MAX_FILES = 20;
const RECENT = 3;

export const tilde = (p: string) => (p === HOME ? '~' : p.startsWith(`${HOME}/`) ? `~${p.slice(HOME.length)}` : p);
export const parentOf = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/';
export const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

interface Found1 { path: string; name: string; node: Node }
function walk(dir: DirNode, at: string, out: Found1[] = []): Found1[] {
  for (const [name, node] of Object.entries(dir.children)) {
    const path = `${at === '/' ? '' : at}/${name}`;
    out.push({ path, name, node });
    if (node.kind === 'dir') walk(node, path, out);
  }
  return out;
}
const disk = (fs: Vfs) => walk(fs.stat('/') as DirNode, '/');

function fileItem({ path, name, node }: Found1, sub?: string): Item {
  const dir = node.kind === 'dir';
  const where = tilde(parentOf(path));
  return { key: `file:${path}`, type: dir ? 'dir' : 'file', path, label: dir ? `${name}/` : name, sub: sub ?? (dir ? `folder in ${where}` : where), icon: dir ? 'i-files' : 'i-doc' };
}

/** A piece of a file's text around the first hit. */
function snippet(text: string, at: number, length: number): string {
  const from = Math.max(0, at - 12);
  const to = at + length + 18;
  const piece = text.slice(from, to).replace(/\s+/g, ' ').trim();
  return `text: “${from > 0 ? '…' : ''}${piece}${to < text.length ? '…' : ''}”`;
}

/** Name hits first, then path hits, then hits in the text. */
function matchFiles(fs: Vfs, q: string): Item[] {
  const ranked: { rank: number; item: Item }[] = [];
  for (const f of disk(fs)) {
    if (f.path === HOME || HOME.startsWith(`${f.path}/`)) continue; // the way to home is not a result
    let rank = -1, sub: string | undefined;
    if (f.name.toLowerCase().includes(q)) rank = 0;
    else if (tilde(f.path).replace(/^~/, '').toLowerCase().includes(q)) rank = 1;
    else if (f.node.kind === 'file') {
      const at = f.node.content.toLowerCase().indexOf(q);
      if (at >= 0) { rank = 2; sub = snippet(f.node.content, at, q.length); }
    }
    if (rank >= 0) ranked.push({ rank, item: fileItem(f, sub) });
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.item.key.localeCompare(b.item.key)).map((r) => r.item);
}

const appItem = (id: string): Item => ({ key: `app:${id}`, type: 'app', app: id, label: appInfo(id).title, sub: 'App', icon: appInfo(id).icon });

export function actions(state: State): Item[] {
  const win = state.focused ? state.windows[state.focused] : null;
  const shown = state.order.filter((id) => state.windows[id].state !== 'minimized').length;
  const a = (action: ActionId, label: string, icon: string, more: { sub?: string; hint?: string; danger?: boolean } = {}): Item => ({ key: `action:${action}`, type: 'action', action, label, icon, ...more });
  return [
    a('note', 'New note', 'i-notes', { sub: 'in ~/notes' }),
    a('terminal', 'New Terminal', 'i-term'),
    a('overview', 'Overview: all windows', 'i-overview', { hint: 'Alt O' }),
    a('files', 'New Files window', 'i-files'),
    ...(win ? [a('close', 'Close window', appInfo(win.app).icon, { sub: win.title, hint: 'Alt W' })] : []),
    a('layout', 'Back to the start layout', 'i-settings', { sub: 'resets the windows' }),
    ...(shown > 1 ? [a('next', 'Next window', 'i-overview', { hint: 'Alt `' })] : []),
    a('reset-disk', 'Reset the disk…', 'i-settings', { sub: 'asks first, in Settings', danger: true }),
    a('replay', 'Replay the intro', 'i-guard', { sub: 'the startup animation' }),
  ];
}

function matchActions(state: State, q: string): Item[] {
  const rank = (i: Item) => (i.label.toLowerCase().includes(q) ? 0 : i.sub?.toLowerCase().includes(q) ? 1 : -1);
  return actions(state).filter((i) => rank(i) >= 0).sort((x, y) => rank(x) - rank(y));
}

/** Recently used things, from keys: "app:terminal" or "file:/home/kage/notes/welcome.md". */
function recentItems(fs: Vfs, keys: string[]): Item[] {
  const out: Item[] = [];
  for (const key of new Set(keys)) {
    const colon = key.indexOf(':');
    const kind = key.slice(0, colon), value = key.slice(colon + 1);
    if (kind === 'app' && APPS.some((a) => a.id === value)) out.push(appItem(value));
    if (kind === 'file') { const node = fs.stat(value); if (node) out.push(fileItem({ path: value, name: baseOf(value), node })); }
    if (out.length === RECENT) break;
  }
  return out;
}

/** A word the shell reads back unchanged. */
const quote = (s: string) => `"${s.replace(/[\\"]/g, '\\$&')}"`;

/** Nothing on the disk matches: never a dead end. */
function nextSteps(fs: Vfs, text: string): Item[] {
  const steps: Item[] = [];
  const clean = text.replace(/[\\/\u0000-\u001f\u007f]/g, '-');
  const name = /\.[a-z0-9]{1,8}$/i.test(clean) ? clean : `${clean}.md`;
  try {
    validateName(name);
    const path = `${HOME}/notes/${name}`;
    if (!fs.exists(path)) steps.push({ key: 'create', type: 'create', path, label: `Create ${tilde(path)}`, icon: 'i-notes' });
  } catch { /* not a name a file can have: only the Terminal is offered */ }
  steps.push({ key: 'grep', type: 'grep', command: `grep -r -i -n -- ${quote(text)} ~`, label: 'Search it in Terminal', sub: 'types the grep command', icon: 'i-term' });
  return steps;
}

/** The input as typed: ">" lists only actions, "~" only files. */
export function search(input: string, ctx: { fs: Vfs; state: State; recent: string[] }): Found {
  const mode: Mode = input.startsWith('>') ? 'actions' : input.startsWith('~') ? 'files' : 'all';
  const text = (mode === 'all' ? input : input.slice(1)).trim();
  const q = text.toLowerCase();
  const groups: Group[] = [];
  const add = (title: string, items: Item[]) => { if (items.length) groups.push({ title, items }); };
  let more = false, none = false;
  const files = (list: Item[]) => { more = list.length > MAX_FILES; add('Files on this disk', list.slice(0, MAX_FILES)); };

  if (mode === 'actions') add('Actions', q ? matchActions(ctx.state, q) : actions(ctx.state));
  else if (mode === 'files') {
    files(q ? matchFiles(ctx.fs, q) : disk(ctx.fs).filter((f) => f.node.kind === 'file').sort((a, b) => b.node.mtime - a.node.mtime).map((f) => fileItem(f)));
  } else if (!q) {
    add('Recent', recentItems(ctx.fs, ctx.recent));
    const all = actions(ctx.state);
    add('Suggested', (['terminal', 'overview', 'note'] as const).map((id) => all.find((i) => i.key === `action:${id}`)!));
  } else {
    add('Apps', APPS.filter((a) => a.title.toLowerCase().includes(q)).map((a) => appItem(a.id)));
    files(matchFiles(ctx.fs, q));
    add('Actions', matchActions(ctx.state, q));
  }
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  if (!count && q) {
    none = true;
    if (mode !== 'actions') add('Next steps', nextSteps(ctx.fs, text));
  }
  return { mode, q, groups, items: groups.flatMap((g) => g.items), count, more, none };
}

/** Tab: the first row of the next group (or of the previous one), around the end. */
export function jumpGroup(groups: Group[], index: number, step: 1 | -1): number {
  if (!groups.length) return 0;
  const starts: number[] = [];
  groups.reduce((n, g) => { starts.push(n); return n + g.items.length; }, 0);
  const current = starts.filter((s) => s <= index).length - 1;
  return starts[(current + step + starts.length) % starts.length];
}
