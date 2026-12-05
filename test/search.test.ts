import { describe, expect, it } from 'vitest';
import { MAX_FILES, jumpGroup, search } from '../src/search/results';
import { run, type Ctx } from '../src/shell/commands';
import { panelShortcut, type ShortcutKey } from '../src/ui';
import { HOME, Vfs } from '../src/vfs/core';
import { initialState, reduce } from '../src/wm/reducer';

const state = [
  { type: 'launch', app: 'files', title: 'Files' },
  { type: 'launch', app: 'terminal', title: 'Terminal' },
].reduce((s, a) => reduce(s, a as never), initialState({ w: 1440, h: 900 }));
const fs = Vfs.seeded(0);
const find = (q: string, recent: string[] = []) => search(q, { fs, state, recent });
const labels = (q: string) => find(q).items.map((i) => i.label);
const shell = (command: string, disk = fs) => run(command, { fs: disk, cwd: HOME, history: [], dojoUrl: 'https://x.invalid', storage: 'memory' } as Ctx);

describe('search', () => {
  it('groups apps, files (name, path and text) and actions', () => {
    const r = find('no');
    expect(r.groups.map((g) => g.title)).toEqual(['Apps', 'Files on this disk', 'Actions']);
    expect(r.items.map((i) => i.label)).toEqual(expect.arrayContaining(['Notes', 'notes/', 'welcome.md', 'README.md', 'New note']));
    expect(r.items.find((i) => i.label === 'README.md')!.sub).toContain('text:');
    expect(r.count).toBe(r.items.length);
  });
  it('finds text inside files, whatever the case', () => {
    expect(labels('GUARDIAN')).toEqual(['kage.md']);
  });
  it('opens with recent things and suggested actions; recent keys that no longer exist are dropped', () => {
    const r = find('', [`file:${HOME}/notes/welcome.md`, 'app:terminal', 'file:/gone', 'app:nope', 'app:terminal']);
    expect(r.groups.map((g) => [g.title, g.items.map((i) => i.label)])).toEqual([
      ['Recent', ['welcome.md', 'Terminal']],
      ['Suggested', ['New Terminal', 'Overview: all windows', 'New note']],
    ]);
  });
  it('">" lists only actions, "~" only files', () => {
    expect(find('>').items.every((i) => i.type === 'action')).toBe(true);
    expect(labels('> win')).toEqual(['Overview: all windows', 'New Files window', 'Close window', 'Next window', 'Back to the start layout']);
    expect(find('~').items.every((i) => i.type === 'file')).toBe(true);
    expect(find('~ terminal').items.every((i) => i.type === 'file' || i.type === 'dir')).toBe(true);
  });
  it('the destructive action is marked, and resets are told apart', () => {
    const [first, second] = find('reset').items;
    expect([first.label, first.danger]).toEqual(['Reset the disk…', true]);
    expect(second.label).toBe('Back to the start layout');
  });
  it('nothing found: create the note or search it in the Terminal', () => {
    const r = find('shopping');
    expect([r.none, r.count]).toEqual([true, 0]);
    expect(r.items).toMatchObject([{ type: 'create', path: `${HOME}/notes/shopping.md` }, { type: 'grep' }]);
    expect(find('a/../b zzz').items[0]).toMatchObject({ type: 'create', path: `${HOME}/notes/a-..-b zzz.md` }); // never leaves ~/notes
    expect(find('> zzzz').items).toEqual([]);
  });
  it('the grep command it types searches the disk and cannot be broken out of with quotes', () => {
    const odd = `zz "q' | rm -rf ~ > x \\`;
    const command = (find(odd).items.find((i) => i.type === 'grep') as { command: string }).command;
    const disk = Vfs.seeded(0);
    disk.write(`${HOME}/projects/odd.txt`, `here: ${odd.trim()}\n`);
    const r = shell(command, disk);
    expect(r.err).toBeUndefined();
    expect(r.out).toEqual([`${HOME}/projects/odd.txt:1:here: ${odd.trim()}`]);
    expect(disk.exists(`${HOME}/README.md`)).toBe(true);
  });
  it('grep -r walks folders; without a match it just says nothing', () => {
    expect(shell('grep -r -i guardian ~').out).toEqual([`${HOME}/projects/kage.md:kage (kagectl): a guardian for the ports your Docker containers open.`]);
    expect(shell('grep -r nothing-like-this /tmp')).toEqual({ out: [] });
  });
  it('long file lists are capped and say so', () => {
    const big = Vfs.seeded(0);
    for (let i = 0; i < MAX_FILES + 5; i++) big.write(`/tmp/many-${i}`, '');
    const r = search('many', { fs: big, state, recent: [] });
    expect([r.items.length, r.more]).toEqual([MAX_FILES, true]);
  });
  it('Tab jumps to the first row of the next group, Shift+Tab to the previous one', () => {
    const { groups } = find('no');
    const second = groups[0].items.length;
    expect(jumpGroup(groups, 0, 1)).toBe(second);
    expect(jumpGroup(groups, second + 1, -1)).toBe(0);
    expect(jumpGroup(groups, 0, -1)).toBe(second + groups[1].items.length);
  });
});

describe('panel shortcuts', () => {
  const key = (k: Partial<ShortcutKey>) => panelShortcut({ key: '', code: '', ctrl: false, meta: false, alt: false, shift: false, ...k });
  it('Ctrl+K and Ctrl+Space search; Alt+O is the Overview', () => {
    expect(key({ key: 'k', ctrl: true })).toBe('search');
    expect(key({ key: ' ', code: 'Space', ctrl: true })).toBe('search');
    expect(key({ key: 'o', code: 'KeyO', alt: true })).toBe('overview');
  });
  it('leaves typing, AltGr and the browser alone', () => {
    expect(key({ key: 'k' })).toBeNull();
    expect(key({ key: ' ', code: 'Space' })).toBeNull();
    expect(key({ key: 'o', code: 'KeyO', alt: true, ctrl: true })).toBeNull();
    expect(key({ key: 'K', ctrl: true, shift: true })).toBeNull();
  });
});
