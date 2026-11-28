// kagesh: the commands of the kageOS Terminal. Pure: they work on a Vfs and return lines of text plus
// requests for the UI (clear, open an app or a path, open a URL). Output is always plain text.
import { APPS } from '../apps';
import { HOME, Vfs, VfsError, resolvePath } from '../vfs/core';
import { ShellError, parse } from './parse';

export interface Ctx { fs: Vfs; cwd: string; history: string[]; dojoUrl: string; storage: 'indexeddb' | 'memory' }
export type Open = { kind: 'app'; app: string } | { kind: 'path'; path: string };
export interface Result { out: string[]; err?: boolean; cwd?: string; clear?: boolean; open?: Open; url?: string }

type Cmd = { help: string; run: (args: string[], ctx: Ctx) => Result };

const ok = (out: string[] = []): Result => ({ out });
const fail = (msg: string): Result => ({ out: [msg], err: true });
const flags = (args: string[]) => ({ set: new Set(args.filter((a) => /^-[a-zA-Z]+$/.test(a)).flatMap((a) => [...a.slice(1)])), rest: args.filter((a) => !/^-[a-zA-Z]+$/.test(a)) });
const lines = (text: string) => (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n');

// Kage in ASCII: kagebit's own drawing (_hq/brand/kage-ascii.txt).
const KAGE = ["       .", "     ,' \\", "   ,'    \\", '  /  0  0 \\', ' (        )==~~', "  `-.__.-'"];

export const COMMANDS: Record<string, Cmd> = {
  help: { help: 'list the commands', run: () => ok(Object.entries(COMMANDS).map(([n, c]) => `${n.padEnd(9)} ${c.help}`)) },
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
    help: 'list a folder (-a shows hidden files)',
    run: (args, c) => {
      const { set, rest } = flags(args);
      const targets = rest.length ? rest : ['.'];
      const out: string[] = [];
      for (const t of targets) {
        const path = resolvePath(c.cwd, t);
        const n = c.fs.stat(path);
        if (!n) { out.push(`ls: ${path}: no such file or directory`); continue; }
        if (n.kind === 'file') { out.push(t); continue; }
        if (targets.length > 1) out.push(`${t}:`);
        const names = c.fs.list(path).filter((e) => set.has('a') || !e.name.startsWith('.')).map((e) => (e.kind === 'dir' ? `${e.name}/` : e.name));
        if (names.length) out.push(names.join('  '));
      }
      return ok(out);
    },
  },
  cat: { help: 'print files', run: (args, c) => ok(args.flatMap((a) => lines(c.fs.read(resolvePath(c.cwd, a))))) },
  echo: { help: 'print text (echo text > file writes it)', run: (args) => ok([args.join(' ')]) },
  mkdir: { help: 'create folders (-p: with parents)', run: (args, c) => { const { set, rest } = flags(args); rest.forEach((a) => c.fs.mkdir(resolvePath(c.cwd, a), set.has('p'))); return ok(); } },
  touch: { help: 'create empty files', run: (args, c) => { args.forEach((a) => c.fs.touch(resolvePath(c.cwd, a))); return ok(); } },
  rm: { help: 'remove files (-r: folders too)', run: (args, c) => { const { set, rest } = flags(args); rest.forEach((a) => c.fs.remove(resolvePath(c.cwd, a), set.has('r'))); return ok(); } },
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
  clear: { help: 'clear the screen', run: () => ({ out: [], clear: true }) },
  history: { help: 'commands typed in this Terminal', run: (_a, c) => ok(c.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`)) },
  open: {
    help: 'open an app (open files) or a file or folder',
    run: ([target], c) => {
      if (!target) return fail('open: usage: open APP|PATH');
      // A file or folder with that name wins over an app with the same name (open notes in ~ opens the folder).
      const path = resolvePath(c.cwd, target);
      if (c.fs.exists(path)) return { out: [], open: { kind: 'path', path } };
      const app = APPS.find((a) => a.id === target.toLowerCase() || a.title.toLowerCase() === target.toLowerCase());
      return app ? { out: [], open: { kind: 'app', app: app.id } } : fail(`open: ${path}: no such file, folder or app`);
    },
  },
  neofetch: {
    help: 'about this system, with Kage',
    run: (_a, c) => {
      const info = [
        'you@kageos', '----------',
        'OS       kageOS 0.1',
        'Shell    kagesh',
        `Files    ${c.storage === 'indexeddb' ? 'IndexedDB (this browser)' : 'memory only (not saved)'}`,
        `Apps     ${APPS.length}`,
        'Guard    Kage is watching',
      ];
      return ok(Array.from({ length: Math.max(KAGE.length, info.length) }, (_, i) => `${(KAGE[i] ?? '').padEnd(20)}${info[i] ?? ''}`.trimEnd()));
    },
  },
  dojo: { help: 'open shell-dojo in a new tab', run: (_a, c) => ({ out: [`Opening shell-dojo: ${c.dojoUrl}`], url: c.dojoUrl }) },
};

export function run(line: string, ctx: Ctx): Result {
  let parsed;
  try { parsed = parse(line); } catch (e) { return fail(`kagesh: ${(e as ShellError).message}`); }
  const [name, ...args] = parsed.argv;
  if (!name) return ok();
  const cmd = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!cmd) return fail(`kagesh: command not found: ${name}`);
  try {
    const r = cmd.run(args, ctx);
    if (parsed.redirect && !r.err) {
      ctx.fs.write(resolvePath(ctx.cwd, parsed.redirect.path), r.out.length ? r.out.join('\n') + '\n' : '', parsed.redirect.append);
      return { ...r, out: [] };
    }
    return r;
  } catch (e) {
    if (e instanceof VfsError) return fail(`${name}: ${e.message}`);
    return fail(`kagesh: internal error: ${e instanceof Error ? e.message : String(e)}`); // never break the Terminal
  }
}

/** A completed name has to parse back as one word: spaces, quotes and the like get a backslash. */
const escape = (name: string) => name.replace(/[\s'"\\<>~]/g, (c) => '\\' + c);

/** Tab: completes the last word, a command name first and a path after it. */
export function complete(line: string, ctx: Ctx): { line: string; options: string[] } {
  const m = /(\S*)$/.exec(line)!;
  const word = m[1];
  const head = line.slice(0, line.length - word.length);
  const first = head.trim() === '';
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
