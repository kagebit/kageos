import { describe, expect, it } from 'vitest';
import { BOOT_KEY, skips, takeFirstVisit } from '../src/boot/store';

describe('startup', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
  };
  it('plays on the first visit only, and remembers it with kageos:boot', () => {
    const s = memory();
    expect(takeFirstVisit(s)).toBe(true);
    expect([...s.m.keys()]).toEqual([BOOT_KEY]);
    expect(BOOT_KEY).toBe('kageos:boot');
    expect(takeFirstVisit(s)).toBe(false);
  });
  it('blocked or full storage: it cannot be remembered, so it does not play', () => {
    expect(takeFirstVisit({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} })).toBe(false);
    expect(takeFirstVisit({ getItem: () => null, setItem: () => { throw new Error('full'); } })).toBe(false);
  });
  it('any key skips, but not Tab or a modifier alone', () => {
    for (const k of ['Escape', 'Enter', ' ', 'a', 'ArrowDown', 'F2']) expect(skips(k), k).toBe(true);
    for (const k of ['Tab', 'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock']) expect(skips(k), k).toBe(false);
  });
});
