import { describe, expect, it } from 'vitest';
import { HOME, MAX_FILE, Vfs, VfsError, resolvePath, validateName } from '../src/vfs/core';

const err = (fn: () => unknown) => {
  try { fn(); } catch (e) { return e as VfsError; }
  throw new Error('expected a VfsError');
};

describe('resolvePath', () => {
  it('absolute, relative, . and ..', () => {
    expect(resolvePath('/home/kage', 'notes')).toBe('/home/kage/notes');
    expect(resolvePath('/home/kage', './notes/../projects')).toBe('/home/kage/projects');
    expect(resolvePath('/home/kage', '/tmp/x')).toBe('/tmp/x');
    expect(resolvePath('/home/kage', '..')).toBe('/home');
    expect(resolvePath('/a/b', '')).toBe('/a/b');
    expect(resolvePath('/a', 'b//c/')).toBe('/a/b/c');
  });
  it('~ is the home folder', () => {
    expect(resolvePath('/tmp', '~')).toBe(HOME);
    expect(resolvePath('/tmp', '~/notes')).toBe(`${HOME}/notes`);
  });
  it('nothing climbs out of the root', () => {
    expect(resolvePath('/home/kage', '../../../../etc')).toBe('/etc');
    expect(resolvePath('/', '..')).toBe('/');
    expect(resolvePath('/', '/../../..')).toBe('/');
  });
});

describe('validateName', () => {
  it('accepts normal names, dots inside and spaces', () => {
    for (const n of ['a.txt', '.hidden', 'my notes', 'ñandú.md']) expect(() => validateName(n)).not.toThrow();
  });
  it('rejects empty, . and .., slashes, control characters and very long names', () => {
    for (const n of ['', '.', '..', 'a/b', 'a\u0000b', 'tab\there', 'x'.repeat(256)]) {
      expect(err(() => validateName(n)).code, JSON.stringify(n)).toBe('EINVAL');
    }
  });
});

describe('Vfs', () => {
  const fresh = () => new Vfs();

  it('starts with a root folder and nothing else', () => {
    expect(fresh().list('/')).toEqual([]);
  });

  it('mkdir, write, read, list (folders first, then names)', () => {
    const fs = fresh();
    fs.mkdir('/docs');
    fs.write('/docs/b.txt', 'bee');
    fs.write('/docs/a.txt', 'ay');
    fs.mkdir('/docs/zzz');
    expect(fs.read('/docs/a.txt')).toBe('ay');
    expect(fs.list('/docs').map((e) => e.name)).toEqual(['zzz', 'a.txt', 'b.txt']);
    expect(fs.list('/docs').find((e) => e.name === 'b.txt')).toMatchObject({ kind: 'file', size: 3 });
  });

  it('write appends when asked, and touch creates empty files without changing existing ones', () => {
    const fs = fresh();
    fs.write('/log', 'a\n');
    fs.write('/log', 'b\n', true);
    expect(fs.read('/log')).toBe('a\nb\n');
    fs.touch('/log');
    expect(fs.read('/log')).toBe('a\nb\n');
    fs.touch('/empty');
    expect(fs.read('/empty')).toBe('');
  });

  it('mkdir -p creates parents; without it a missing parent is ENOENT', () => {
    const fs = fresh();
    expect(err(() => fs.mkdir('/a/b/c')).code).toBe('ENOENT');
    fs.mkdir('/a/b/c', true);
    expect(fs.stat('/a/b')?.kind).toBe('dir');
    fs.mkdir('/a/b/c', true); // exists already: fine with -p
    expect(err(() => fs.mkdir('/a/b/c')).code).toBe('EEXIST');
  });

  it('clear errors: reading a folder, listing a file, writing under a file, missing paths', () => {
    const fs = fresh();
    fs.mkdir('/d');
    fs.write('/f', 'x');
    expect(err(() => fs.read('/d')).code).toBe('EISDIR');
    expect(err(() => fs.list('/f')).code).toBe('ENOTDIR');
    expect(err(() => fs.write('/f/child', 'x')).code).toBe('ENOTDIR');
    expect(err(() => fs.read('/nope')).code).toBe('ENOENT');
    expect(err(() => fs.read('/nope')).message).toBe('/nope: no such file or directory');
    expect(err(() => fs.write('/d', 'x')).code).toBe('EISDIR');
  });

  it('refuses files bigger than MAX_FILE', () => {
    expect(err(() => fresh().write('/big', 'x'.repeat(MAX_FILE + 1))).code).toBe('EFBIG');
  });

  it('remove: files, empty folders, recursive, never the root', () => {
    const fs = fresh();
    fs.mkdir('/d/e', true);
    fs.write('/d/e/f', '1');
    expect(err(() => fs.remove('/d')).code).toBe('ENOTEMPTY');
    fs.remove('/d/e/f');
    fs.remove('/d/e');
    fs.write('/d/g', '1');
    fs.remove('/d', true);
    expect(fs.exists('/d')).toBe(false);
    expect(err(() => fs.remove('/', true)).code).toBe('EINVAL');
  });

  it('rename keeps the folder, validates the name and refuses clashes', () => {
    const fs = fresh();
    fs.write('/a', '1');
    fs.write('/b', '2');
    fs.rename('/a', 'c');
    expect(fs.read('/c')).toBe('1');
    expect(err(() => fs.rename('/c', 'b')).code).toBe('EEXIST');
    expect(err(() => fs.rename('/c', 'x/y')).code).toBe('EINVAL');
  });

  it('move into a folder, to a new name, never into itself', () => {
    const fs = fresh();
    fs.mkdir('/src/sub', true);
    fs.write('/src/f', 'x');
    fs.mkdir('/dst');
    fs.move('/src/f', '/dst'); // into an existing folder
    expect(fs.read('/dst/f')).toBe('x');
    fs.move('/dst/f', '/dst/g'); // a new name
    expect(fs.exists('/dst/f')).toBe(false);
    expect(err(() => fs.move('/src', '/src/sub')).code).toBe('EINVAL');
    expect(err(() => fs.move('/', '/dst')).code).toBe('EINVAL');
    fs.write('/dst/h', 'y');
    expect(err(() => fs.move('/dst/g', '/dst/h')).code).toBe('EEXIST');
  });

  it('copy files and, with recursive, folders (a deep copy)', () => {
    const fs = fresh();
    fs.mkdir('/a/b', true);
    fs.write('/a/b/f', 'x');
    expect(err(() => fs.copy('/a', '/c')).code).toBe('EISDIR');
    fs.copy('/a', '/c', true);
    fs.write('/c/b/f', 'changed');
    expect(fs.read('/a/b/f')).toBe('x');
    fs.copy('/a/b/f', '/a/f2');
    expect(fs.read('/a/f2')).toBe('x');
  });

  it('round-trips through JSON (what IndexedDB stores), and rejects malformed JSON trees', () => {
    const fs = Vfs.seeded(0);
    const again = Vfs.fromJSON(JSON.parse(JSON.stringify(fs.toJSON())));
    expect(again.read(`${HOME}/README.md`)).toBe(fs.read(`${HOME}/README.md`));
    expect(() => Vfs.fromJSON({ kind: 'file' })).toThrow();
    expect(() => Vfs.fromJSON({ kind: 'dir', children: { 'a/b': { kind: 'file', content: '', mtime: 0 } }, mtime: 0 })).toThrow();
  });

  it('the seed is Kage\'s home', () => {
    const fs = Vfs.seeded(0);
    expect(fs.list(HOME).map((e) => e.name)).toEqual(expect.arrayContaining(['notes', 'projects', 'README.md']));
    expect(fs.read(`${HOME}/README.md`)).toContain('kageOS');
  });
});
