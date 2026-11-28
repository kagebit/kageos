// The virtual file system: a plain tree in memory, no DOM and no storage. Persistence (IndexedDB) lives in
// persist.ts; the apps only ever talk to this. Every error is a VfsError with a code and a shell-like message.

export const HOME = '/home/kage';
export const MAX_FILE = 256 * 1024; // characters per file
export const MAX_NAME = 255;
export const MAX_DEPTH = 32; // folders deep
export const MAX_NODES = 5000; // files and folders in all
export const MAX_TOTAL = 5 * 1024 * 1024; // characters on the whole disk

export type Code = 'ENOENT' | 'EEXIST' | 'ENOTDIR' | 'EISDIR' | 'ENOTEMPTY' | 'EINVAL' | 'EFBIG' | 'ENOSPC';
const TEXT: Record<Code, string> = {
  ENOENT: 'no such file or directory',
  EEXIST: 'already exists',
  ENOTDIR: 'not a directory',
  EISDIR: 'is a directory',
  ENOTEMPTY: 'directory not empty',
  EINVAL: 'invalid name or path',
  EFBIG: `file too large (max ${MAX_FILE / 1024} KB)`,
  ENOSPC: `the virtual disk is full (max ${MAX_TOTAL / 1024 / 1024} MB and ${MAX_NODES} files and folders)`,
};

export class VfsError extends Error {
  constructor(public code: Code, public path: string, detail?: string) {
    super(`${path}: ${detail ?? TEXT[code]}`);
    this.name = 'VfsError';
  }
}

export interface FileNode { kind: 'file'; content: string; mtime: number }
export interface DirNode { kind: 'dir'; children: Record<string, Node>; mtime: number }
export type Node = FileNode | DirNode;
export interface Entry { name: string; kind: Node['kind']; size: number; mtime: number }

/** Normalises p against cwd. "~" is HOME; ".." at the root stays at the root, so nothing climbs out. */
export function resolvePath(cwd: string, p: string): string {
  const raw = p === '~' ? HOME : p.startsWith('~/') ? HOME + p.slice(1) : p;
  const parts = (raw.startsWith('/') ? raw : `${cwd}/${raw}`).split('/');
  const out: string[] = [];
  for (const s of parts) {
    if (s === '' || s === '.') continue;
    if (s === '..') out.pop();
    else out.push(s);
  }
  return '/' + out.join('/');
}

export function validateName(name: string): void {
  // eslint-disable-next-line no-control-regex
  // __proto__ would change the prototype of a folder's children instead of naming an entry.
  // Bidi and zero-width marks would let a name look like another one (evil‮txt.exe).
  if (!name || name === '.' || name === '..' || name === '__proto__' || name.includes('/') || /[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩﻿]/.test(name) || name.length > MAX_NAME) {
    throw new VfsError('EINVAL', JSON.stringify(name), 'invalid name');
  }
}

const split = (path: string) => path.split('/').filter(Boolean);
const parentOf = (path: string) => '/' + split(path).slice(0, -1).join('/');
const baseOf = (path: string) => split(path).at(-1) ?? '';
const sizeOf = (n: Node): number => (n.kind === 'file' ? n.content.length : Object.values(n.children).reduce((s, c) => s + sizeOf(c), 0));
const countOf = (n: Node): number => (n.kind === 'file' ? 1 : Object.values(n.children).reduce((s, c) => s + countOf(c), 1));
/** Folders below a node (0 for a file or an empty folder): a moved or copied tree must still fit MAX_DEPTH. */
const heightOf = (n: Node): number => (n.kind === 'file' ? 0 : Object.values(n.children).reduce((h, c) => Math.max(h, 1 + heightOf(c)), 0));
const MAX_TIME = 8.64e15; // the largest date JavaScript can show
const time = (v: unknown) => { const t = Number(v); return Number.isFinite(t) && Math.abs(t) <= MAX_TIME ? t : 0; };
const has = (d: DirNode, name: string) => Object.hasOwn(d.children, name); // never inherited keys (constructor, toString)
const clone = <T extends Node>(n: T): T => JSON.parse(JSON.stringify(n));

export class Vfs {
  private chars: number; // running totals, so the limits cost nothing per write
  private nodes: number;

  constructor(private root: DirNode = { kind: 'dir', children: {}, mtime: 0 }, private now: () => number = Date.now) {
    this.chars = sizeOf(root);
    this.nodes = countOf(root);
  }

  /** Reads a saved disk or a backup the user picked: anything outside the shape or the limits is refused,
   *  so a crafted file can neither pollute a prototype nor fill the tab with more than the disk can hold. */
  static fromJSON(data: unknown): Vfs {
    let nodes = 0, chars = 0;
    const check = (n: unknown, at: string, depth = 0): Node => {
      if (depth > MAX_DEPTH) throw new VfsError('EINVAL', at, 'tree too deep');
      if (++nodes > MAX_NODES) throw new VfsError('ENOSPC', at || '/', `more than ${MAX_NODES} files and folders`);
      const o = (n ?? {}) as { kind?: string; content?: unknown; children?: unknown; mtime?: unknown };
      if (o?.kind === 'file' && typeof o.content === 'string') {
        if (o.content.length > MAX_FILE) throw new VfsError('EFBIG', at);
        if ((chars += o.content.length) > MAX_TOTAL) throw new VfsError('ENOSPC', at, 'more text than the disk holds');
        return { kind: 'file', content: o.content, mtime: time(o.mtime) };
      }
      if (o?.kind === 'dir' && o.children && typeof o.children === 'object' && !Array.isArray(o.children)) {
        const children: Record<string, Node> = {};
        for (const [name, child] of Object.entries(o.children)) { validateName(name); children[name] = check(child, `${at}/${name}`, depth + 1); }
        return { kind: 'dir', children, mtime: time(o.mtime) };
      }
      throw new VfsError('EINVAL', at || '/', 'not a valid file system tree');
    };
    const root = check(data, '');
    if (root.kind !== 'dir') throw new VfsError('EINVAL', '/', 'the root must be a directory');
    return new Vfs(root);
  }

  toJSON(): DirNode { return clone(this.root); }

  /** Kage's home: what a new visitor finds. */
  static seeded(now = Date.now()): Vfs {
    const fs = new Vfs(undefined, () => now);
    fs.mkdir(`${HOME}/notes`, true);
    fs.mkdir(`${HOME}/projects`, true);
    fs.mkdir('/tmp');
    fs.write(`${HOME}/README.md`, [
      '# Welcome to kageOS',
      '',
      'A desktop that lives in your browser. Everything you create here stays in this browser',
      '(IndexedDB): nothing is sent anywhere.',
      '',
      'Try the Terminal: help, ls, cd notes, cat welcome.md, neofetch.',
      '',
    ].join('\n'));
    fs.write(`${HOME}/notes/welcome.md`, 'Kage watches the doors so you do not have to.\nDrop files from your computer into Files: they are read here and never uploaded.\n');
    const projects: Record<string, string> = {
      'kage.md': 'kage (kagectl): a guardian for the ports your Docker containers open.',
      'compose-city.md': 'Compose City: your docker-compose file as a city, in the browser.',
      'pulse.md': 'pulse: is it down for everyone or just for me, from several regions.',
      'shell-dojo.md': 'shell-dojo: learn Linux in a real terminal in your browser. Type dojo in the Terminal.',
      'n8n-stack.md': 'selfhosted-n8n-ai-stack: a hardened n8n kit for 8 to 16 GB machines.',
    };
    for (const [name, text] of Object.entries(projects)) fs.write(`${HOME}/projects/${name}`, text + '\n');
    fs.write(`${HOME}/.kagerc`, '# settings for kagesh (none yet)\n');
    return fs;
  }

  // ---------- reading ----------
  stat(path: string): Node | null {
    let n: Node = this.root;
    for (const s of split(path)) {
      if (n.kind !== 'dir' || !has(n, s)) return null;
      n = n.children[s];
    }
    return n;
  }
  exists(path: string): boolean { return this.stat(path) !== null; }

  private dir(path: string): DirNode {
    const n = this.stat(path);
    if (!n) throw new VfsError('ENOENT', path);
    if (n.kind !== 'dir') throw new VfsError('ENOTDIR', path);
    return n;
  }

  list(path: string): Entry[] {
    const d = this.dir(path);
    return Object.entries(d.children)
      .map(([name, n]) => ({ name, kind: n.kind, size: sizeOf(n), mtime: n.mtime }))
      .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'dir' ? -1 : 1));
  }

  read(path: string): string {
    const n = this.stat(path);
    if (!n) throw new VfsError('ENOENT', path);
    if (n.kind === 'dir') throw new VfsError('EISDIR', path);
    return n.content;
  }

  size(): number { return this.chars; }
  count(): number { return this.nodes; }

  private room(path: string, chars: number, nodes: number): void {
    if (this.chars + chars > MAX_TOTAL || this.nodes + nodes > MAX_NODES) throw new VfsError('ENOSPC', path);
  }
  private grow(chars: number, nodes: number): void { this.chars += chars; this.nodes += nodes; }

  /** A tree moved or copied to target must keep its deepest entry within MAX_DEPTH (or the disk would not load again). */
  private fits(target: string, n: Node): void {
    if (split(target).length + heightOf(n) > MAX_DEPTH) throw new VfsError('EINVAL', target, `too deep (max ${MAX_DEPTH} folders)`);
  }

  // ---------- writing ----------
  /** The parent folder of a path that will be created, and the new name (validated). */
  private slot(path: string): { parent: DirNode; name: string } {
    const name = baseOf(path);
    if (!name) throw new VfsError('EINVAL', path);
    if (split(path).length > MAX_DEPTH) throw new VfsError('EINVAL', path, `too deep (max ${MAX_DEPTH} folders)`);
    validateName(name);
    return { parent: this.dir(parentOf(path)), name };
  }

  write(path: string, content: string, append = false): void {
    const { parent, name } = this.slot(path);
    const existing = has(parent, name) ? parent.children[name] : undefined;
    if (existing?.kind === 'dir') throw new VfsError('EISDIR', path);
    const next = append && existing ? existing.content + content : content;
    if (next.length > MAX_FILE) throw new VfsError('EFBIG', path);
    this.room(path, next.length - (existing?.content.length ?? 0), existing ? 0 : 1);
    this.grow(next.length - (existing?.content.length ?? 0), existing ? 0 : 1);
    parent.children[name] = { kind: 'file', content: next, mtime: this.now() };
    parent.mtime = this.now();
  }

  touch(path: string): void {
    const n = this.stat(path);
    if (n) { n.mtime = this.now(); return; }
    this.write(path, '');
  }

  mkdir(path: string, parents = false): void {
    if (parents) {
      let at = '';
      for (const s of split(path)) {
        at += `/${s}`;
        const n = this.stat(at);
        if (!n) this.mkdir(at);
        else if (n.kind !== 'dir') throw new VfsError('ENOTDIR', at);
      }
      return;
    }
    const { parent, name } = this.slot(path);
    if (has(parent, name)) throw new VfsError('EEXIST', path);
    this.room(path, 0, 1);
    this.grow(0, 1);
    parent.children[name] = { kind: 'dir', children: {}, mtime: this.now() };
    parent.mtime = this.now();
  }

  remove(path: string, recursive = false): void {
    if (split(path).length === 0) throw new VfsError('EINVAL', '/', 'refusing to remove the root');
    const n = this.stat(path);
    if (!n) throw new VfsError('ENOENT', path);
    if (n.kind === 'dir' && !recursive && Object.keys(n.children).length) throw new VfsError('ENOTEMPTY', path);
    this.grow(-sizeOf(n), -countOf(n));
    delete this.dir(parentOf(path)).children[baseOf(path)];
  }

  rename(path: string, newName: string): void {
    validateName(newName);
    const target = `${parentOf(path)}/${newName}`.replace(/^\/\//, '/');
    if (target !== path && this.exists(target)) throw new VfsError('EEXIST', target); // never into a folder of that name
    this.move(path, target);
  }

  /** mv: into dst when dst is an existing folder, otherwise to that name. Never overwrites. */
  move(src: string, dst: string): void {
    if (split(src).length === 0) throw new VfsError('EINVAL', '/', 'refusing to move the root');
    const n = this.stat(src);
    if (!n) throw new VfsError('ENOENT', src);
    const target = this.stat(dst)?.kind === 'dir' ? `${dst === '/' ? '' : dst}/${baseOf(src)}` : dst;
    if (target === src) return;
    if (n.kind === 'dir' && (target + '/').startsWith(src + '/')) throw new VfsError('EINVAL', dst, 'cannot move a directory into itself');
    this.fits(target, n);
    const { parent, name } = this.slot(target);
    if (has(parent, name)) throw new VfsError('EEXIST', target);
    delete this.dir(parentOf(src)).children[baseOf(src)];
    parent.children[name] = n;
    parent.mtime = this.now();
  }

  copy(src: string, dst: string, recursive = false): void {
    const n = this.stat(src);
    if (!n) throw new VfsError('ENOENT', src);
    if (n.kind === 'dir' && !recursive) throw new VfsError('EISDIR', src, 'is a directory (use -r)');
    const target = this.stat(dst)?.kind === 'dir' ? `${dst === '/' ? '' : dst}/${baseOf(src)}` : dst;
    if (n.kind === 'dir' && (target + '/').startsWith(src + '/')) throw new VfsError('EINVAL', dst, 'cannot copy a directory into itself');
    this.fits(target, n);
    const { parent, name } = this.slot(target);
    if (has(parent, name)) throw new VfsError('EEXIST', target);
    this.room(target, sizeOf(n), countOf(n));
    this.grow(sizeOf(n), countOf(n));
    parent.children[name] = clone(n);
    parent.mtime = this.now();
  }
}
