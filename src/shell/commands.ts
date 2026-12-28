// kagesh: the commands of the kageOS Terminal. Pure: they work on a Vfs (and a snapshot of the system the UI
// passes in) and return lines of text plus requests for the UI (clear, open, close a window, open a URL, copy).
// Output is always plain text.
import { APPS } from '../apps';
import { HOME, MAX_NODES, MAX_TOTAL, Vfs, VfsError, resolvePath } from '../vfs/core';
import { ShellError, parse } from './parse';

/** What the Terminal knows about the running system (windows are kageOS's processes). */
export interface Proc { id: string; app: string; title: string; state: string }
export interface Sys {
  windows: Proc[];
  uptimeMs: number;
  heap?: { used: number; total: number; limit: number }; // Chromium only (performance.memory)
  cores?: number;
  deviceMemoryGB?: number; // rounded by the browser
}

/** piped: this command's output goes into a | (ls then prints one name per line). */
export interface Ctx { fs: Vfs; cwd: string; history: string[]; dojoUrl: string; storage: 'indexeddb' | 'memory'; sys?: Sys; now?: () => number; piped?: boolean }
export type Open = { kind: 'app'; app: string } | { kind: 'path'; path: string } | { kind: 'edit'; path: string };
export interface Result { out: string[]; err?: boolean; cwd?: string; clear?: boolean; open?: Open; url?: string; close?: string; copy?: string }

type Cmd = { help: string; run: (args: string[], ctx: Ctx, input?: string[]) => Result };

export const VERSION = '1.0';
const ok = (out: string[] = []): Result => ({ out });
const fail = (msg: string): Result => ({ out: [msg], err: true });
const flags = (args: string[]) => ({ set: new Set(args.filter((a) => /^-[a-zA-Z]+$/.test(a)).flatMap((a) => [...a.slice(1)])), rest: args.filter((a) => !/^-[a-zA-Z]+$/.test(a)) });
/** Like flags, but an option the command does not know is an error (grep -E would otherwise search for
 *  nothing it was asked for). After --, everything is an argument (grep -- -v file). */
function opts(name: string, args: string[], known: string): { set: Set<string>; rest: string[] } | Result {
  const set = new Set<string>(), rest: string[] = [];
  let done = false;
  for (const a of args) {
    if (done || !/^-[a-zA-Z]+$/.test(a)) { if (!done && a === '--') { done = true; continue; } rest.push(a); continue; }
    for (const f of a.slice(1)) { if (!known.includes(f)) return fail(`${name}: unknown option -${f} (man ${name})`); set.add(f); }
  }
  return { set, rest };
}
const lines = (text: string) => (text === '' ? [] : text.replace(/\r?\n$/, '').split(/\r?\n/));
const MAX_ARGS = 100; // files one command reads
const MAX_LINES = 100_000; // lines one command reads: enough for the whole disk, not for `cat f f f … | sort`
const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
const kb = (chars: number) => (chars < 1024 ? `${chars} B` : chars < 1024 * 1024 ? `${(chars / 1024).toFixed(1)} KB` : `${(chars / 1024 / 1024).toFixed(1)} MB`);
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(0)} MB`;
const pct = (a: number, b: number) => `${b ? Math.round((a / b) * 100) : 0}%`;
const duration = (ms: number) => { const m = Math.floor(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

/** The text a command reads: the files named, or what came through the pipe. */
function input(name: string, files: string[], c: Ctx, piped?: string[]): string[] | Result {
  if (files.length > MAX_ARGS) return fail(`${name}: too many files (max ${MAX_ARGS})`);
  if (files.length) {
    const out: string[] = [];
    for (const f of files) {
      out.push(...lines(c.fs.read(resolvePath(c.cwd, f))));
      if (out.length > MAX_LINES) return fail(`${name}: too much text (max ${MAX_LINES} lines)`);
    }
    return out;
  }
  if (piped) return piped;
  return fail(`${name}: give it a file, or pipe text into it (cat file | ${name})`);
}

/** -n 5, -n5 or -5: how many lines head and tail print. */
function count(args: string[], fallback = 10): { n: number; rest: string[] } | null {
  const rest: string[] = [];
  let n = fallback;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const m = /^-n?(\d+)$/.exec(a);
    if (m) n = Number(m[1]);
    else if (a === '-n') { const v = Number(args[++i]); if (!Number.isInteger(v) || v < 0) return null; n = v; }
    else rest.push(a);
  }
  return { n, rest };
}

/** Every path under dir, depth first, in name order. */
function walk(fs: Vfs, dir: string, fn: (path: string, kind: 'file' | 'dir') => void) {
  for (const e of fs.list(dir)) {
    const p = join(dir, e.name);
    fn(p, e.kind);
    if (e.kind === 'dir') walk(fs, p, fn);
  }
}

/** * and ? matching in linear time (no RegExp, so a pattern like *a*a*a*b cannot freeze the tab). */
export function globMatch(pattern: string, name: string): boolean {
  let p = 0, n = 0, star = -1, mark = 0;
  while (n < name.length) {
    if (p < pattern.length && (pattern[p] === '?' || pattern[p] === name[n])) { p++; n++; }
    else if (p < pattern.length && pattern[p] === '*') { star = p++; mark = n; }
    else if (star >= 0) { p = star + 1; n = ++mark; }
    else return false;
  }
  while (pattern[p] === '*') p++;
  return p === pattern.length;
}

// Kage in ASCII: kagebit's own drawing (_hq/brand/kage-ascii.txt).
const KAGE = ["       .", "     ,' \\", "   ,'    \\", '  /  0  0 \\', ' (        )==~~', "  `-.__.-'"];

const ps = (c: Ctx) => {
  const w = c.sys?.windows ?? [];
  return ['  PID  APP        STATE        TITLE', ...w.map((p) => `${p.id.split('-').pop()!.padStart(5)}  ${p.app.padEnd(9)}  ${p.state.padEnd(11)}  ${p.title}`)];
};
const free = (c: Ctx) => {
  const h = c.sys?.heap;
  const out = h
    ? ['           used      total     limit', `JS heap    ${mb(h.used).padEnd(8)}  ${mb(h.total).padEnd(8)}  ${mb(h.limit)}`]
    : ['JS heap    not reported by this browser (only Chromium shares it)'];
  if (c.sys?.deviceMemoryGB) out.push(`Device     about ${c.sys.deviceMemoryGB} GB (rounded by the browser)`);
  return out;
};
const df = (c: Ctx) => [
  'Disk            used       size       use%',
  `kageOS disk     ${kb(c.fs.size()).padEnd(9)}  ${kb(MAX_TOTAL).padEnd(9)}  ${pct(c.fs.size(), MAX_TOTAL)}`,
  `entries         ${String(c.fs.count()).padEnd(9)}  ${String(MAX_NODES).padEnd(9)}  ${pct(c.fs.count(), MAX_NODES)}`,
  `stored in       ${c.storage === 'indexeddb' ? 'IndexedDB (this browser)' : 'memory only (not saved)'}`,
];

const EDIT: Cmd = {
  help: 'edit a text file in Notes (creates it if missing)',
  run: ([file], c) => {
    if (!file) return { out: [], open: { kind: 'app', app: 'notes' } };
    const path = resolvePath(c.cwd, file);
    const n = c.fs.stat(path);
    if (n?.kind === 'dir') return fail(`edit: ${path}: is a folder`);
    if (!n) c.fs.write(path, '');
    return { out: [], open: { kind: 'edit', path } };
  },
};
const CAT: Cmd = {
  help: 'print files (or what comes through a pipe)',
  run: (args, c, piped) => { const r = input('cat', args, c, piped); return Array.isArray(r) ? ok(r) : r; },
};

export const COMMANDS: Record<string, Cmd> = {
  help: { help: 'list the commands (man NAME for one)', run: () => ok(Object.entries(COMMANDS).map(([n, c]) => `${n.padEnd(9)} ${c.help}`)) },
  man: { help: 'what a command does', run: ([name]) => (name && Object.hasOwn(COMMANDS, name) ? ok([`${name}: ${COMMANDS[name].help}`]) : fail(`man: no entry for ${name ?? '(nothing)'}`)) },
  which: { help: 'is it a command?', run: ([name]) => (name && Object.hasOwn(COMMANDS, name) ? ok([`${name}: kagesh built-in`]) : fail(`which: ${name ?? ''} not found`)) },
  pwd: { help: 'print the current folder', run: (_a, c) => ok([c.cwd]) },
  cd: {
    help: 'change folder (cd alone goes home)',
    run: ([dir], c) => {
      const path = resolvePath(c.cwd, dir ?? HOME);
      const n = c.fs.stat(path);
      if (!n) return fail(`cd: ${path}: no such file or directory`);
      if (n.kind !== 'dir') return fail(`cd: ${path}: not a directory`);
      return { out: [], cwd: path };
    },
  },
  ls: {
    help: 'list a folder (-a hidden files, -l details)',
    run: (args, c) => {
      const o = opts('ls', args, 'al'); if (!('set' in o)) return o;
      const { set, rest } = o;
      const targets = rest.length ? rest : ['.'];
      const out: string[] = [];
      for (const t of targets) {
        const path = resolvePath(c.cwd, t);
        const n = c.fs.stat(path);
        if (!n) { out.push(`ls: ${path}: no such file or directory`); continue; }
        if (n.kind === 'file') { out.push(t); continue; }
        if (targets.length > 1) out.push(`${t}:`);
        const entries = c.fs.list(path).filter((e) => set.has('a') || !e.name.startsWith('.'));
        if (set.has('l')) {
          for (const e of entries) out.push(`${e.kind === 'dir' ? 'd' : '-'}  ${String(e.kind === 'dir' ? '-' : e.size).padStart(7)}  ${new Date(e.mtime).toISOString().slice(0, 16).replace('T', ' ')}  ${e.kind === 'dir' ? `${e.name}/` : e.name}`);
        } else {
          const names = entries.map((e) => (e.kind === 'dir' ? `${e.name}/` : e.name));
          if (c.piped) out.push(...names); // ls | wc -l counts entries
          else if (names.length) out.push(names.join('  '));
        }
      }
      return ok(out);
    },
  },
  tree: {
    help: 'folders and files as a tree',
    run: ([dir], c) => {
      const root = resolvePath(c.cwd, dir ?? '.');
      if (c.fs.stat(root)?.kind !== 'dir') return fail(`tree: ${root}: not a folder`);
      const out = [dir ?? '.'];
      let dirs = 0, files = 0;
      const draw = (d: string, prefix: string) => {
        const list = c.fs.list(d).filter((e) => !e.name.startsWith('.'));
        list.forEach((e, i) => {
          const last = i === list.length - 1;
          out.push(`${prefix}${last ? '└── ' : '├── '}${e.name}${e.kind === 'dir' ? '/' : ''}`);
          if (e.kind === 'dir') { dirs++; draw(join(d, e.name), prefix + (last ? '    ' : '│   ')); } else files++;
        });
      };
      draw(root, '');
      return ok([...out, '', `${dirs} folders, ${files} files`]);
    },
  },
  cat: CAT,
  less: { ...CAT, help: 'same as cat (the window scrolls)' },
  head: {
    help: 'first lines of a file (-n N, default 10)',
    run: (args, c, piped) => {
      const p = count(args); if (!p) return fail('head: usage: head [-n N] [FILE]');
      const r = input('head', p.rest, c, piped); return Array.isArray(r) ? ok(r.slice(0, p.n)) : r;
    },
  },
  tail: {
    help: 'last lines of a file (-n N, default 10)',
    run: (args, c, piped) => {
      const p = count(args); if (!p) return fail('tail: usage: tail [-n N] [FILE]');
      const r = input('tail', p.rest, c, piped); return Array.isArray(r) ? ok(p.n === 0 ? [] : r.slice(-p.n)) : r;
    },
  },
  grep: {
    help: 'lines that contain a text (-i any case, -n numbers, -v the others, -c count, -r whole folders)',
    run: (args, c, piped) => {
      const o = opts('grep', args, 'invcr'); if (!('set' in o)) return o;
      const { set, rest: [pattern, ...given] } = o;
      if (pattern === undefined) return fail('grep: usage: grep [-i] [-n] [-v] [-c] [-r] TEXT [FILE...]');
      if (given.length > MAX_ARGS) return fail(`grep: too many files (max ${MAX_ARGS})`);
      // -r: a folder stands for every file under it (the current folder when none is given)
      const files = !set.has('r') ? given : (given.length ? given : ['.']).flatMap((f) => {
        const at = resolvePath(c.cwd, f);
        if (c.fs.stat(at)?.kind !== 'dir') return [f];
        const found: string[] = [];
        walk(c.fs, at, (path, kind) => { if (kind === 'file') found.push(path); });
        return found;
      });
      const needle = set.has('i') ? pattern.toLowerCase() : pattern;
      const hit = (l: string) => (set.has('i') ? l.toLowerCase() : l).includes(needle) !== set.has('v');
      const sources: [string, string[]][] = files.length ? files.map((f) => [f, lines(c.fs.read(resolvePath(c.cwd, f)))]) : piped ? [['', piped]] : [];
      if (!sources.length) return set.has('r') ? ok() : fail('grep: give it a file, or pipe text into it (cat file | grep TEXT)');
      const out: string[] = [];
      for (const [name, ls] of sources) {
        const tag = files.length > 1 || set.has('r') ? `${name}:` : '';
        const found = ls.map((l, i) => [l, i + 1] as const).filter(([l]) => hit(l));
        if (set.has('c')) out.push(`${tag}${found.length}`);
        else for (const [l, n] of found) out.push(`${tag}${set.has('n') ? `${n}:` : ''}${l}`);
      }
      return ok(out);
    },
  },
  wc: {
    help: 'count lines, words and characters (-l lines only)',
    run: (args, c, piped) => {
      const o = opts('wc', args, 'l'); if (!('set' in o)) return o;
      const { set, rest } = o;
      const r = input('wc', rest, c, piped); if (!Array.isArray(r)) return r;
      const words = r.reduce((n, l) => n + l.split(/\s+/).filter(Boolean).length, 0);
      const chars = r.reduce((n, l) => n + l.length + 1, 0);
      return ok([set.has('l') ? String(r.length) : `${r.length} lines  ${words} words  ${chars} characters`]);
    },
  },
  sort: {
    help: 'sort lines (-r reverse, -n by number)',
    run: (args, c, piped) => {
      const o = opts('sort', args, 'rn'); if (!('set' in o)) return o;
      const { set, rest } = o;
      const r = input('sort', rest, c, piped); if (!Array.isArray(r)) return r;
      const s = [...r].sort(set.has('n') ? (a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0) : (a, b) => a.localeCompare(b));
      return ok(set.has('r') ? s.reverse() : s);
    },
  },
  uniq: {
    help: 'drop repeated lines next to each other (-c count them)',
    run: (args, c, piped) => {
      const o = opts('uniq', args, 'c'); if (!('set' in o)) return o;
      const { set, rest } = o;
      const r = input('uniq', rest, c, piped); if (!Array.isArray(r)) return r;
      const out: [string, number][] = [];
      for (const l of r) { const last = out[out.length - 1]; if (last && last[0] === l) last[1]++; else out.push([l, 1]); }
      return ok(out.map(([l, n]) => (set.has('c') ? `${String(n).padStart(4)} ${l}` : l)));
    },
  },
  find: {
    help: 'find by name: find [FOLDER] [-name "*.md"] [-type f|d]',
    run: (args, c) => {
      let dir = '.', name: string | null = null, type: string | null = null;
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-name') { const p = args[++i]; if (p === undefined) return fail('find: -name needs a pattern'); name = p; }
        else if (args[i] === '-type') { type = args[++i] ?? null; if (type !== 'f' && type !== 'd') return fail('find: -type is f or d'); }
        else dir = args[i];
      }
      const root = resolvePath(c.cwd, dir);
      if (c.fs.stat(root)?.kind !== 'dir') return fail(`find: ${root}: not a folder`);
      const out: string[] = [];
      const typed = dir.length > 1 ? dir.replace(/\/+$/, '') : dir;
      const show = (p: string) => (root === '/' ? (typed === '/' ? p : `${typed}${p}`) : `${typed}${p.slice(root.length)}`); // as typed, like find does
      walk(c.fs, root, (p, kind) => {
        if (type && (type === 'f') !== (kind === 'file')) return;
        if (name !== null && !globMatch(name, p.split('/').pop()!)) return;
        out.push(show(p));
      });
      return ok(out);
    },
  },
  stat: {
    help: 'size and date of a file or folder',
    run: ([file], c) => {
      if (!file) return fail('stat: usage: stat PATH');
      const path = resolvePath(c.cwd, file);
      const n = c.fs.stat(path);
      if (!n) return fail(`stat: ${path}: no such file or directory`);
      const size = n.kind === 'file' ? `${n.content.length} characters` : `${Object.keys(n.children).length} entries`;
      return ok([`  path   ${path}`, `  kind   ${n.kind === 'file' ? 'file' : 'folder'}`, `  size   ${size}`, `  date   ${new Date(n.mtime).toISOString().slice(0, 19).replace('T', ' ')} UTC`]);
    },
  },
  du: {
    help: 'how much a folder holds',
    run: ([dir], c) => {
      const root = resolvePath(c.cwd, dir ?? '.');
      const n = c.fs.stat(root);
      if (!n) return fail(`du: ${root}: no such file or directory`);
      if (n.kind === 'file') return ok([`${kb(n.content.length).padEnd(9)} ${dir}`]);
      let total = 0;
      walk(c.fs, root, (p, kind) => { if (kind === 'file') total += c.fs.read(p).length; });
      return ok([`${kb(total).padEnd(9)} ${dir ?? '.'}`]);
    },
  },
  echo: { help: 'print text (echo text > file writes it)', run: (args) => ok([args.join(' ')]) },
  edit: EDIT,
  nano: { ...EDIT, help: 'same as edit' },
  mkdir: { help: 'create folders (-p: with parents)', run: (args, c) => { const { set, rest } = flags(args); rest.forEach((a) => c.fs.mkdir(resolvePath(c.cwd, a), set.has('p'))); return ok(); } },
  touch: { help: 'create empty files', run: (args, c) => { args.forEach((a) => c.fs.touch(resolvePath(c.cwd, a))); return ok(); } },
  rm: { help: 'remove files (-r: folders too)', run: (args, c) => { const { set, rest } = flags(args); rest.forEach((a) => c.fs.remove(resolvePath(c.cwd, a), set.has('r'))); return ok(); } },
  rmdir: {
    help: 'remove empty folders',
    run: (args, c) => {
      for (const a of args) {
        const path = resolvePath(c.cwd, a);
        if (c.fs.stat(path)?.kind !== 'dir') return fail(`rmdir: ${path}: not a folder`);
        if (c.fs.list(path).length) return fail(`rmdir: ${path}: not empty (rm -r removes it with everything inside)`);
        c.fs.remove(path, true);
      }
      return ok();
    },
  },
  mv: { help: 'move or rename', run: ([src, dst], c) => (src && dst ? (c.fs.move(resolvePath(c.cwd, src), resolvePath(c.cwd, dst)), ok()) : fail('mv: usage: mv SOURCE DEST')) },
  cp: {
    help: 'copy (-r: folders too)',
    run: (args, c) => {
      const { set, rest: [src, dst] } = flags(args);
      if (!src || !dst) return fail('cp: usage: cp [-r] SOURCE DEST');
      c.fs.copy(resolvePath(c.cwd, src), resolvePath(c.cwd, dst), set.has('r'));
      return ok();
    },
  },
  copy: {
    help: 'copy a file or piped text to your clipboard (cat file | copy)',
    run: (args, c, piped) => { const r = input('copy', args, c, piped); return Array.isArray(r) ? { out: [`Copied ${r.length} lines to the clipboard`], copy: r.join('\n') } : r; },
  },
  clear: { help: 'clear the screen (Ctrl+L)', run: () => ({ out: [], clear: true }) },
  history: { help: 'commands typed in this Terminal', run: (_a, c) => ok(c.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`)) },
  open: {
    help: 'open an app (open files), a folder in Files or a file in Notes',
    run: ([target], c) => {
      if (!target) return fail('open: usage: open APP|PATH');
      // A file or folder with that name wins over an app with the same name (open notes in ~ opens the folder).
      const path = resolvePath(c.cwd, target);
      if (c.fs.exists(path)) return { out: [], open: { kind: 'path', path } };
      const app = APPS.find((a) => a.id === target.toLowerCase() || a.title.toLowerCase() === target.toLowerCase());
      return app ? { out: [], open: { kind: 'app', app: app.id } } : fail(`open: ${path}: no such file, folder or app`);
    },
  },
  ps: { help: 'the open windows (kageOS processes)', run: (_a, c) => ok(ps(c)) },
  top: {
    help: 'a snapshot of windows, memory and disk (System Monitor is live)',
    run: (_a, c) => ok([`kageOS ${VERSION} · up ${duration(c.sys?.uptimeMs ?? 0)} · ${c.sys?.windows.length ?? 0} windows · ${c.sys?.cores ?? '?'} CPU threads`, '', ...free(c), '', ...df(c), '', ...ps(c)]),
  },
  kill: {
    help: 'close a window by its PID (see ps)',
    run: (args, c) => {
      const pid = args.find((a) => !a.startsWith('-')); // kill -9 3: the signal does not matter here
      const w = c.sys?.windows.find((p) => p.id.split('-').pop() === pid);
      return w ? { out: [`Closed ${w.title} (${pid})`], close: w.id } : fail(`kill: ${pid ?? ''}: no such window (ps lists them)`);
    },
  },
  free: { help: 'memory the page uses', run: (_a, c) => ok(free(c)) },
  df: { help: 'space on the kageOS disk', run: (_a, c) => ok(df(c)) },
  uptime: { help: 'how long this page has been open', run: (_a, c) => ok([`up ${duration(c.sys?.uptimeMs ?? 0)}, ${c.sys?.windows.length ?? 0} windows open`]) },
  date: { help: 'the date and time', run: (_a, c) => ok([new Date(c.now?.() ?? Date.now()).toString()]) },
  whoami: { help: 'who you are here', run: () => ok(['you']) },
  hostname: { help: 'this machine', run: () => ok(['kageos']) },
  uname: { help: 'the system (-a all)', run: (args) => ok([flags(args).set.has('a') ? `kageOS kageos ${VERSION} browser kagesh` : 'kageOS']) },
  neofetch: {
    help: 'about this system, with Kage',
    run: (_a, c) => {
      const info = [
        'you@kageos', '----------',
        `OS       kageOS ${VERSION}`,
        'Shell    kagesh',
        `Files    ${c.storage === 'indexeddb' ? 'IndexedDB (this browser)' : 'memory only (not saved)'}`,
        `Apps     ${APPS.length}`,
        `CPU      ${c.sys?.cores ? `${c.sys.cores} threads` : 'not reported'}`,
        'Guard    Kage is watching',
      ];
      return ok(Array.from({ length: Math.max(KAGE.length, info.length) }, (_, i) => `${(KAGE[i] ?? '').padEnd(20)}${info[i] ?? ''}`.trimEnd()));
    },
  },
  dojo: { help: 'open shell-dojo in a new tab', run: (_a, c) => (c.dojoUrl ? { out: [`Opening shell-dojo: ${c.dojoUrl}`], url: c.dojoUrl } : { out: ['shell-dojo is not online yet.'] }) },
};

const failure = (name: string, e: unknown) => (e instanceof VfsError
  ? fail(`${name}: ${e.message}`)
  : fail(`kagesh: internal error: ${e instanceof Error ? e.message : String(e)}`)); // never break the Terminal

export function run(line: string, ctx: Ctx): Result {
  let parsed;
  try { parsed = parse(line); } catch (e) { return fail(`kagesh: ${(e as ShellError).message}`); }
  const stages = [parsed.argv, ...(parsed.pipe ?? [])];
  if (!stages[0].length) return ok();
  let r: Result = ok();
  let piped: string[] | undefined;
  let name = '';
  for (const [i, [cmdName, ...args]] of stages.entries()) {
    name = cmdName;
    const here = i < stages.length - 1 ? { ...ctx, piped: true } : ctx;
    const cmd = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
    if (!cmd) return fail(`kagesh: command not found: ${name}`);
    try { r = cmd.run(args, here, piped); } catch (e) { return failure(name, e); }
    if (r.err) return r;
    piped = r.out;
  }
  if (parsed.redirect) {
    try {
      ctx.fs.write(resolvePath(ctx.cwd, parsed.redirect.path), r.out.length ? r.out.join('\n') + '\n' : '', parsed.redirect.append);
    } catch (e) { return failure(name, e); }
    return { ...r, out: [] };
  }
  return r;
}

/** A completed name has to parse back as one word: spaces, quotes and the like get a backslash. */
const escape = (name: string) => name.replace(/[\s'"\\<>~|]/g, (c) => '\\' + c);

/** Tab: completes the last word, a command name first (also after a |) and a path after it. */
export function complete(line: string, ctx: Ctx): { line: string; options: string[] } {
  const m = /(\S*)$/.exec(line)!;
  const word = m[1];
  const head = line.slice(0, line.length - word.length);
  const first = head.trim() === '' || head.trimEnd().endsWith('|');
  let options: string[];
  let base = '';
  if (first) {
    options = Object.keys(COMMANDS).filter((n) => n.startsWith(word));
  } else {
    const slash = word.lastIndexOf('/');
    base = slash >= 0 ? word.slice(0, slash + 1) : '';
    const prefix = word.slice(slash + 1);
    const dir = resolvePath(ctx.cwd, base || '.');
    const n = ctx.fs.stat(dir);
    options = n?.kind === 'dir'
      ? ctx.fs.list(dir).filter((e) => e.name.startsWith(prefix) && (prefix.startsWith('.') || !e.name.startsWith('.'))).map((e) => (e.kind === 'dir' ? `${e.name}/` : e.name))
      : [];
  }
  if (options.length === 0) return { line, options: [] };
  if (options.length === 1) {
    const o = options[0];
    return { line: head + base + escape(o) + (o.endsWith('/') ? '' : ' '), options: [] };
  }
  let common = options[0];
  for (const o of options) while (!o.startsWith(common)) common = common.slice(0, -1);
  return { line: head + base + escape(common), options };
}
