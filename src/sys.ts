// What the page can honestly tell about the machine it runs on. Browsers share little on purpose: the JS heap
// only in Chromium, device memory rounded, no CPU load at all. Anything missing stays undefined.
import type { Sys } from './shell/commands';
import { useWm } from './wm/store';

type MemoryInfo = { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };

export function readSys(): Sys {
  const { windows, order } = useWm.getState().state;
  const mem = (performance as Performance & { memory?: MemoryInfo }).memory;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    windows: order.map((id) => windows[id]).filter(Boolean).map((w) => ({ id: w.id, app: w.app, title: w.title, state: w.state })),
    uptimeMs: performance.now(),
    heap: mem ? { used: mem.usedJSHeapSize, total: mem.totalJSHeapSize, limit: mem.jsHeapSizeLimit } : undefined,
    cores: nav.hardwareConcurrency || undefined,
    deviceMemoryGB: nav.deviceMemory,
  };
}
