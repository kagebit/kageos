// v0.2: pipes, the reading commands, the system commands and the requests they make to the UI.
import { describe, expect, it } from 'vitest';
import { HOME, Vfs } from '../src/vfs/core';
import { parse } from '../src/shell/parse';
import { complete, run, type Ctx } from '../src/shell/commands';

const sys = { windows: [{ id: 'terminal-1', app: 'terminal', title: 'Terminal', state: 'normal' }, { id: 'files-2', app: 'files', title: 'Files', state: 'minimized' }], uptimeMs: 125_000, cores: 8 };
const ctx = (): Ctx => ({ fs: Vfs.seeded(0), cwd: HOME, history: [], dojoUrl: 'https://example.invalid/dojo', storage: 'indexeddb', sys });
const sh = (c: Ctx, line: string) => { const r = run(line, c); if (r.cwd) c.cwd = r.cwd; return r; };
const seedLines = (c: Ctx) => c.fs.write(`${HOME}/l.txt`, 'pear\napple\nApple pie\npear\nfig\n');

describe('pipes', () => {
  it('parse splits on | outside quotes, and the redirection stays at the end', () => {
    expect(parse('cat a | grep x | wc -l')).toEqual({ argv: ['cat', 'a'], pipe: [['grep', 'x'], ['wc', '-l']] });
    expect(parse('echo "a | b"').argv).toEqual(['echo', 'a | b']);
    expect(parse('cat a | sort > out')).toEqual({ argv: ['cat', 'a'], pipe: [['sort']], redirect: { path: 'out', append: false } });
    expect(() => parse('cat a > out | sort')).toThrow('at the end');
    expect(() => parse('| grep x')).toThrow('near |');
    expect(() => parse('cat a |')).toThrow('missing after |');
    expect(() => parse('cat a || b')).toThrow('near |');
  });
  it('output flows from one command to the next, and into a file', () => {
    const c = ctx(); seedLines(c);
    expect(sh(c, 'cat l.txt | grep -i apple | wc -l').out).toEqual(['2']);
    expect(sh(c, 'cat l.txt | sort | uniq -c').out).toEqual(['   1 apple', '   1 Apple pie', '   1 fig', '   2 pear']);
    sh(c, 'cat l.txt | head -n 2 > top.txt');
    expect(c.fs.read(`${HOME}/top.txt`)).toBe('pear\napple\n');
  });
  it('an unknown command or an error anywhere stops the line', () => {
    const c = ctx();
    expect(sh(c, 'cat README.md | nope').out).toEqual(['kagesh: command not found: nope']);
    expect(sh(c, 'cat missing | wc').err).toBe(true);
  });
  it('Tab completes a command name after a |', () => {
    expect(complete('cat README.md | gr', ctx()).line).toBe('cat README.md | grep ');
  });
});

describe('reading', () => {
  it('head and tail with -n N, -N and the default of 10', () => {
    const c = ctx();
    c.fs.write(`${HOME}/n.txt`, Array.from({ length: 15 }, (_, i) => String(i + 1)).join('\n') + '\n');
    expect(sh(c, 'head n.txt').out).toHaveLength(10);
    expect(sh(c, 'head -n 3 n.txt').out).toEqual(['1', '2', '3']);
    expect(sh(c, 'tail -2 n.txt').out).toEqual(['14', '15']);
    expect(sh(c, 'tail -n 0 n.txt').out).toEqual([]);
    expect(sh(c, 'head -n x n.txt').err).toBe(true);
  });
  it('grep: plain text (never a regex), -i, -n, -v, -c, several files', () => {
    const c = ctx(); seedLines(c);
    expect(sh(c, 'grep pear l.txt').out).toEqual(['pear', 'pear']);
    expect(sh(c, 'grep -n fig l.txt').out).toEqual(['5:fig']);
    expect(sh(c, 'grep -c -v pear l.txt').out).toEqual(['3']);
    expect(sh(c, 'grep "a.*" l.txt').out).toEqual([]); // the dot is a dot
    expect(sh(c, 'grep Kage README.md notes/welcome.md').out.every((l) => /^(README\.md|notes\/welcome\.md):/.test(l))).toBe(true);
    expect(sh(c, 'grep').err).toBe(true);
  });
  it('wc counts, cat with nothing to read says how to use it', () => {
    const c = ctx(); seedLines(c);
    expect(sh(c, 'wc l.txt').out).toEqual(['5 lines  6 words  30 characters']);
    expect(sh(c, 'cat').err).toBe(true);
  });
  it('find by name and type, tree, stat, du', () => {
    const c = ctx();
    expect(sh(c, 'find -name "*.md" -type f').out).toContain('./notes/welcome.md');
    expect(sh(c, 'find projects/ -name "k*"').out).toEqual(['projects/kage.md']); // paths start as the folder was typed
    expect(sh(c, 'find -type d').out).toEqual(['./notes', './projects']);
    const tree = sh(c, 'tree').out;
    expect(tree).toContain('├── notes/');
    expect(tree[tree.length - 1]).toBe('2 folders, 7 files');
    expect(sh(c, 'stat README.md').out.join('\n')).toContain('kind   file');
    expect(sh(c, 'du projects').out[0]).toMatch(/B\s+projects$/);
  });
  it('rmdir only removes empty folders', () => {
    const c = ctx();
    sh(c, 'mkdir empty');
    expect(sh(c, 'rmdir notes').err).toBe(true);
    expect(sh(c, 'rmdir empty').err).toBeUndefined();
    expect(c.fs.exists(`${HOME}/empty`)).toBe(false);
  });
});

describe('system and UI requests', () => {
  it('ps lists the windows, kill closes one by PID, unknown PIDs fail', () => {
    const c = ctx();
    expect(sh(c, 'ps').out[1]).toMatch(/^\s+1\s+terminal/);
    expect(sh(c, 'kill 2')).toMatchObject({ close: 'files-2' });
    expect(sh(c, 'kill 9').err).toBe(true);
  });
  it('free, df, uptime and top tell what they know and say what they do not', () => {
    const c = ctx();
    expect(sh(c, 'free').out[0]).toContain('not reported');
    expect(sh(c, 'df').out[1]).toMatch(/^kageOS disk/);
    expect(sh(c, 'uptime').out[0]).toBe('up 2 min, 2 windows open');
    expect(sh(c, 'top').out[0]).toContain('8 CPU threads');
    const withHeap = { ...c, sys: { ...sys, heap: { used: 10 * 2 ** 20, total: 20 * 2 ** 20, limit: 2048 * 2 ** 20 } } };
    expect(run('free', withHeap).out[1]).toMatch(/^JS heap\s+10 MB/);
  });
  it('edit opens a file in Notes and creates it if missing; not a folder', () => {
    const c = ctx();
    expect(sh(c, 'edit todo.md')).toMatchObject({ open: { kind: 'edit', path: `${HOME}/todo.md` } });
    expect(c.fs.read(`${HOME}/todo.md`)).toBe('');
    expect(sh(c, 'nano notes').err).toBe(true);
    expect(sh(c, 'edit').open).toEqual({ kind: 'app', app: 'notes' });
  });
  it('copy hands the text to the clipboard request', () => {
    const c = ctx();
    expect(sh(c, 'cat notes/welcome.md | copy').copy).toContain('Kage watches the doors');
  });
  it('man, which, whoami, uname -a, date with a fixed clock', () => {
    const c = { ...ctx(), now: () => Date.UTC(2026, 0, 15) };
    expect(sh(c, 'man grep').out[0]).toMatch(/^grep: /);
    expect(sh(c, 'which nope').err).toBe(true);
    expect(sh(c, 'whoami').out).toEqual(['you']);
    expect(sh(c, 'uname -a').out[0]).toContain('kageOS kageos 1.0');
    expect(sh(c, 'date').out[0]).toContain('2026');
  });
});
