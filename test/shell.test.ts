import { describe, expect, it } from 'vitest';
import { HOME, Vfs } from '../src/vfs/core';
import { ShellError, parse } from '../src/shell/parse';
import { COMMANDS, complete, run, type Ctx } from '../src/shell/commands';

describe('parse', () => {
  it('splits words and keeps quoted text whole', () => {
    expect(parse('echo  a   b').argv).toEqual(['echo', 'a', 'b']);
    expect(parse(`echo "a b" 'c  d'`).argv).toEqual(['echo', 'a b', 'c  d']);
    expect(parse('echo it\\\'s').argv).toEqual(['echo', "it's"]);
    expect(parse('echo "say \\"hi\\""').argv).toEqual(['echo', 'say "hi"']);
  });
  it('single quotes keep everything literal, including $ and backslashes', () => {
    expect(parse(`echo '$HOME \\n'`).argv).toEqual(['echo', '$HOME \\n']);
  });
  it('> and >> redirect to a file; inside quotes they are text', () => {
    expect(parse('echo hi > out.txt')).toEqual({ argv: ['echo', 'hi'], redirect: { path: 'out.txt', append: false } });
    expect(parse('echo hi>>log')).toEqual({ argv: ['echo', 'hi'], redirect: { path: 'log', append: true } });
    expect(parse('echo "a > b"').argv).toEqual(['echo', 'a > b']);
  });
  it('~ expands only unquoted at the start of a word', () => {
    expect(parse('cd ~/notes').argv).toEqual(['cd', `${HOME}/notes`]);
    expect(parse('echo "~"').argv).toEqual(['echo', '~']);
    expect(parse('echo a~b').argv).toEqual(['echo', 'a~b']);
  });
  it('clear syntax errors', () => {
    expect(() => parse('echo "open')).toThrow(ShellError);
    expect(() => parse("echo 'open")).toThrow('unterminated quote');
    expect(() => parse('echo hi >')).toThrow('missing file after >');
    expect(() => parse('echo a > b > c')).toThrow('only one redirection');
  });
  it('an empty line has no words', () => {
    expect(parse('   ').argv).toEqual([]);
  });
});

const ctx = (): Ctx => ({ fs: Vfs.seeded(0), cwd: HOME, history: [], dojoUrl: 'https://example.invalid/dojo', storage: 'indexeddb' });
const sh = (c: Ctx, line: string) => {
  const r = run(line, c);
  if (r.cwd) c.cwd = r.cwd;
  c.history.push(line);
  return r;
};

describe('commands', () => {
  it('pwd, cd, ls and cd ..', () => {
    const c = ctx();
    expect(sh(c, 'pwd').out).toEqual([HOME]);
    sh(c, 'cd notes');
    expect(c.cwd).toBe(`${HOME}/notes`);
    sh(c, 'cd ..');
    expect(c.cwd).toBe(HOME);
    expect(sh(c, 'ls').out.join(' ')).toContain('notes/');
    sh(c, 'cd');
    expect(c.cwd).toBe(HOME);
  });
  it('ls hides dot files unless -a', () => {
    const c = ctx();
    sh(c, 'touch .secret');
    expect(sh(c, 'ls').out.join(' ')).not.toContain('.secret');
    expect(sh(c, 'ls -a').out.join(' ')).toContain('.secret');
  });
  it('echo with > writes a file, >> appends, cat reads it', () => {
    const c = ctx();
    expect(sh(c, 'echo hello > a.txt').out).toEqual([]);
    sh(c, 'echo again >> a.txt');
    expect(sh(c, 'cat a.txt').out).toEqual(['hello', 'again']);
  });
  it('mkdir, touch, mv, cp, rm', () => {
    const c = ctx();
    sh(c, 'mkdir -p x/y');
    sh(c, 'touch x/y/f');
    sh(c, 'mv x/y/f x/g');
    sh(c, 'cp x/g x/h');
    expect(c.fs.list(`${HOME}/x`).map((e) => e.name)).toEqual(['y', 'g', 'h']);
    expect(sh(c, 'rm x').err).toBe(true);
    sh(c, 'rm -r x');
    expect(c.fs.exists(`${HOME}/x`)).toBe(false);
  });
  it('errors read like a shell and do not throw', () => {
    const c = ctx();
    expect(sh(c, 'cat nope')).toMatchObject({ err: true, out: [`cat: ${HOME}/nope: no such file or directory`] });
    expect(sh(c, 'frobnicate')).toMatchObject({ err: true, out: ['kagesh: command not found: frobnicate'] });
    expect(sh(c, 'echo "x')).toMatchObject({ err: true, out: ['kagesh: unterminated quote'] });
    expect(sh(c, 'cd README.md')).toMatchObject({ err: true });
    expect(sh(c, 'mkdir ..').err).toBe(true);
  });
  it('odd paths stay inside the virtual disk', () => {
    const c = ctx();
    sh(c, 'cd ../../../../..');
    expect(c.cwd).toBe('/');
    sh(c, 'mkdir "/tmp dir"');
    expect(sh(c, 'ls /').out.join(' ')).toContain('tmp dir/');
    sh(c, 'echo hi > "/tmp dir/../tmp dir/x"');
    expect(sh(c, 'cat "/tmp dir/x"').out).toEqual(['hi']);
  });
  it('markup in names and content is just text', () => {
    const c = ctx();
    sh(c, `echo '<img src=x onerror=alert(1)>' > '<b>.txt'`);
    expect(sh(c, 'ls').out.join(' ')).toContain('<b>.txt');
    expect(sh(c, "cat '<b>.txt'").out).toEqual(['<img src=x onerror=alert(1)>']);
  });
  it('history lists what was typed, clear asks to clear', () => {
    const c = ctx();
    sh(c, 'pwd');
    expect(sh(c, 'history').out).toEqual(['    1  pwd']);
    expect(sh(c, 'clear').clear).toBe(true);
  });
  it('open: apps by name, paths, and errors', () => {
    const c = ctx();
    expect(sh(c, 'open files').open).toEqual({ kind: 'app', app: 'files' });
    expect(sh(c, 'open notes').open).toEqual({ kind: 'path', path: `${HOME}/notes` });
    expect(sh(c, 'open Terminal').open).toEqual({ kind: 'app', app: 'terminal' });
    expect(sh(c, 'open nowhere').err).toBe(true);
  });
  it('dojo opens shell-dojo at the configured address', () => {
    expect(sh(ctx(), 'dojo').url).toBe('https://example.invalid/dojo');
  });
  it('neofetch shows Kage and where files are kept', () => {
    const c = ctx();
    const out = sh(c, 'neofetch').out.join('\n');
    expect(out).toContain('0  0');
    expect(out).toContain('kageOS');
    expect(out).toContain('IndexedDB');
    c.storage = 'memory';
    expect(sh(c, 'neofetch').out.join('\n')).toContain('memory only');
  });
  it('help lists every command', () => {
    const out = sh(ctx(), 'help').out.join('\n');
    for (const name of Object.keys(COMMANDS)) expect(out).toContain(name);
  });
});

describe('complete (Tab)', () => {
  it('completes a command name', () => {
    expect(complete('neo', ctx()).line).toBe('neofetch ');
  });
  it('completes a path, folders with a slash', () => {
    expect(complete('cd no', ctx()).line).toBe('cd notes/');
    expect(complete('cat READ', ctx()).line).toBe('cat README.md ');
  });
  it('several matches: the common part, and the options to show', () => {
    const c = ctx();
    c.fs.write(`${HOME}/alpha1`, '');
    c.fs.write(`${HOME}/alpha2`, '');
    const r = complete('cat al', c);
    expect(r.line).toBe('cat alpha');
    expect(r.options).toEqual(['alpha1', 'alpha2']);
  });
  it('no match leaves the line alone', () => {
    expect(complete('cat zzz', ctx())).toEqual({ line: 'cat zzz', options: [] });
  });
  it('names with spaces and quotes come back escaped, so the parser reads one word', () => {
    const c = ctx();
    c.fs.mkdir(`${HOME}/New folder`);
    const r = complete('cd New', c);
    expect(r.line).toBe(String.raw`cd New\ folder/`);
    expect(parse(r.line).argv).toEqual(['cd', 'New folder/']);
  });
});

describe('robustness', () => {
  it('an unexpected error becomes a message, never an exception', () => {
    const c = ctx();
    const broken = { ...c, fs: { ...c.fs, stat: () => { throw new TypeError('boom'); } } as unknown as Vfs };
    expect(run('cd x', broken)).toMatchObject({ err: true, out: ['kagesh: internal error: boom'] });
  });
});

