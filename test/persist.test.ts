import { describe, expect, it } from 'vitest';
import { openStorage } from '../src/vfs/persist';
import { Vfs } from '../src/vfs/core';

describe('storage', () => {
  it('without IndexedDB it falls back to memory and says so', async () => {
    const s = await openStorage(undefined);
    expect(s.mode).toBe('memory');
    expect(s.warning).toMatch(/memory/i);
    const fs = await s.load();
    expect(fs.list('/home/kage').length).toBeGreaterThan(0); // the seed
    await s.save(fs); // no-op, never throws
  });
  it('a failing IndexedDB also falls back to memory', async () => {
    const broken = { open: () => { throw new Error('denied'); } } as unknown as IDBFactory;
    expect((await openStorage(broken)).mode).toBe('memory');
  });
  it('the seed loads as a Vfs', async () => {
    expect((await (await openStorage(undefined)).load())).toBeInstanceOf(Vfs);
  });
});
