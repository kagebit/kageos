// v0.2 review and audit: a crafted backup, deep trees, the glob, pipes into ls, flags, limits, the window cap.
import { describe, expect, it } from 'vitest';
import { HOME, MAX_DEPTH, MAX_FILE, MAX_NODES, Vfs, VfsError } from '../src/vfs/core';
import { globMatch, run, type Ctx } from '../src/shell/commands';
import { toUrl } from '../src/apps/Browser';
import { initialState, reduce } from '../src/wm/reducer';

const file = (content: string, mtime: unknown = 0) => ({ kind: 'file', content, mtime });
const dir = (children: Record<string, unknown>) => ({ kind: 'dir', children, mtime: 0 });

describe('backup import (Vfs.fromJSON)', () => {
  it('refuses __proto__ and names that leave the folder; constructor and prototype stay plain own names', () => {
    expect(() => Vfs.fromJSON(JSON.parse('{"kind":"dir","mtime":0,"children":{"__proto__":{"kind":"file","content":"x"}}}'))).toThrow(VfsError);
    for (const bad of ['..', '.', 'a/b', 'x\u0000', 'evil‮txt']) expect(() => Vfs.fromJSON(dir({ [bad]: file('x') }))).toThrow(VfsError);
    const fs = Vfs.fromJSON(dir({ constructor: file('c'), prototype: dir({}) }));
    expect(fs.read('/constructor')).toBe('c');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(fs.toJSON().children)).toBe(Object.prototype);
  });
  it('enforces the disk limits: entries, file size, total text, depth, and the shape', () => {
    const many = Object.fromEntries(Array.from({ length: MAX_NODES + 1 }, (_, i) => [`f${i}`, file('')]));
    expect(() => Vfs.fromJSON(dir(many))).toThrow(/more than/);
    expect(() => Vfs.fromJSON(dir({ big: file('x'.repeat(MAX_FILE + 1)) }))).toThrow(VfsError);
    const heavy = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`f${i}`, file('x'.repeat(MAX_FILE))]));
    expect(() => Vfs.fromJSON(dir(heavy))).toThrow(/more text/);
    let deep: unknown = file('x');
    for (let i = 0; i <= MAX_DEPTH; i++) deep = dir({ d: deep }); // a file 33 levels down
    expect(() => Vfs.fromJSON(deep)).toThrow(/too deep/);
    expect(() => Vfs.fromJSON({ kind: 'dir', children: [file('x')], mtime: 0 })).toThrow(VfsError);
    expect(() => Vfs.fromJSON(file('x'))).toThrow(VfsError);
  });
  it('dates that cannot be shown become 0, so ls -l keeps working', () => {
    const fs = Vfs.fromJSON(dir({ a: file('x', 1e300), b: file('y', 'soon') }));
    expect(fs.list('/').map((e) => e.mtime)).toEqual([0, 0]);
    const c: Ctx = { fs, cwd: '/', history: [], dojoUrl: 'https://x.invalid', storage: 'memory' };
    expect(run('ls -l', c).err).toBeUndefined();
  });
});

describe('deep trees stay loadable', () => {
  it('mv and cp refuse to put a tree deeper than MAX_DEPTH', () => {
    const fs = Vfs.seeded(0);
    fs.mkdir(`/a/b/c/d`, true);
    const deep = '/' + Array.from({ length: MAX_DEPTH - 2 }, (_, i) => `l${i}`).join('/');
    fs.mkdir(deep, true);
    expect(() => fs.move('/a', deep)).toThrow(/too deep/);
    expect(() => fs.copy('/a', deep, true)).toThrow(/too deep/);
    expect(() => Vfs.fromJSON(fs.toJSON())).not.toThrow();
  });
});

describe('shell limits and flags', () => {
  const ctx = (): Ctx => ({ fs: Vfs.seeded(0), cwd: HOME, history: [], dojoUrl: 'https://x.invalid', storage: 'indexeddb' });
  it('the glob is linear: *a*a*a*a*b against a long name returns at once', () => {
    const t = performance.now();
    expect(globMatch('*a*a*a*a*b', 'a'.repeat(255))).toBe(false);
    expect(performance.now() - t).toBeLessThan(200);
    expect(globMatch('*.md', 'notes.md')).toBe(true);
    expect(globMatch('k?ge*', 'kage.md')).toBe(true);
    expect(globMatch('*.md', 'notes.mdx')).toBe(false);
  });
  it('ls prints one entry per line into a pipe', () => {
    expect(run('ls | wc -l', ctx()).out).toEqual(['3']); // notes/, projects/, README.md
  });
  it('unknown options are errors; -- ends the options', () => {
    const c = ctx();
    expect(run('grep -E x README.md', c).out[0]).toContain('unknown option -E');
    expect(run('sort -u README.md', c).err).toBe(true);
    c.fs.write(`${HOME}/f.txt`, '-v here\nno\n');
    expect(run('grep -- -v f.txt', c).out).toEqual(['-v here']);
  });
  it('sort -n keeps a consistent order with words in it', () => {
    const c = ctx();
    c.fs.write(`${HOME}/n.txt`, '10\nabc\n2\n');
    expect(run('sort -n n.txt', c).out).toEqual(['abc', '2', '10']);
  });
  it('kill accepts a signal before the PID', () => {
    const c = { ...ctx(), sys: { windows: [{ id: 'files-3', app: 'files', title: 'Files', state: 'normal' }], uptimeMs: 0 } };
    expect(run('kill -9 3', c).close).toBe('files-3');
  });
  it('reading has caps: too many files, too many lines', () => {
    const c = ctx();
    expect(run(`cat ${Array(101).fill('README.md').join(' ')}`, c).out[0]).toContain('too many files');
    c.fs.write(`${HOME}/l.txt`, '\n'.repeat(60_000));
    expect(run('cat l.txt l.txt | sort', c).out[0]).toContain('too much text');
  });
  it('Windows line endings from a restored backup read as lines', () => {
    const c = ctx();
    c.fs.write(`${HOME}/w.txt`, 'a\r\nb\r\n');
    expect(run('cat w.txt', c).out).toEqual(['a', 'b']);
  });
});

describe('Browser addresses', () => {
  it('only http and https, never javascript:, data:, blob: or file:', () => {
    expect(toUrl('kagebit.dev')).toBe('https://kagebit.dev/');
    expect(toUrl('http://example.org/a')).toBe('http://example.org/a');
    for (const bad of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'blob:https://a.b/x', 'file:///etc/passwd', 'jav ascript:x', 'nohost']) expect(toUrl(bad)).toBeNull();
  });
});

describe('window cap', () => {
  it('open stops at 50 windows', () => {
    let s = initialState({ w: 1440, h: 900 });
    for (let i = 0; i < 60; i++) s = reduce(s, { type: 'open', app: 'terminal', title: 'Terminal' });
    expect(s.order).toHaveLength(50);
  });
});
