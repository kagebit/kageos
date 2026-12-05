// Measures frames in the built app: the startup (a first visit), a window dragged around the desktop, and
// the Overview opening and closing with eight windows.
//   npm run build && npm run fps                 headless, Debian chromium: only checks that the script works
//   HEADED=1 npm run fps                         a visible window: still only as real as the machine's graphics
// From Windows, with the installed Chrome and its GPU (in WSL leave this running:
// npx vite preview --host 127.0.0.1 --port 4471 --strictPort):
//   $env:HEADED='1'; $env:BASE_URL='http://127.0.0.1:4471/'; node \\wsl.localhost\Debian\home\nox\kagebit\kageos\scripts\fps.mjs
// Others: CHROME_CHANNEL=msedge, CHROME_PATH=…, DRAG_SECONDS=8, ONLY=boot|drag|overview, SHOT=file.png.
// Each scenario reports average FPS, p95 frame time, the worst frame and the long frames (> 20 ms).
// Headless chromium, or any software renderer, is not tied to a real display or GPU: those numbers say
// nothing about how kageOS runs. The script says so in "warning".
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PORT = 4401;
const SECONDS = Number(process.env.DRAG_SECONDS ?? 5);
const CYCLES = 6;
const headed = process.env.HEADED === '1';
const only = process.env.ONLY;
const url = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}/`;
const channel = process.env.CHROME_CHANNEL ?? (process.platform === 'win32' && !process.env.CHROME_PATH ? 'chrome' : undefined);

// vite itself, not through npx: killing npx would leave the server holding the port
const root = fileURLToPath(new URL('..', import.meta.url));
const server = process.env.BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
const stop = () => server?.kill();
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    if (server && server.exitCode !== null) break; // it died (port taken, no build)
    try { if ((await fetch(url)).ok) return; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`nothing serves ${url}: run npm run build first${server ? ` and free port ${PORT}` : ', then start vite preview'}`);
}

const round = (n) => Number(n.toFixed(1));
/** Segments are lists of requestAnimationFrame times; only the gaps inside each one count. */
function stats(segments) {
  const gaps = segments.flatMap((f) => f.slice(1).map((t, i) => t - f[i])).sort((x, y) => x - y);
  if (!gaps.length) throw new Error('no frames were recorded');
  const total = gaps.reduce((a, b) => a + b, 0);
  return {
    seconds: Number((total / 1000).toFixed(2)),
    frames: gaps.length,
    avgFps: round((gaps.length * 1000) / total),
    p95FrameMs: round(gaps[Math.floor(gaps.length * 0.95)]),
    worstFrameMs: round(gaps.at(-1)),
    longFrames: gaps.filter((g) => g > 20).length,
  };
}

/** Records frames in the page while work() runs. */
async function record(page, work) {
  await page.evaluate(() => {
    const frames = (window.__frames = []);
    const tick = (t) => { if (window.__frames === frames) { frames.push(t); requestAnimationFrame(tick); } };
    requestAnimationFrame(tick);
  });
  await work();
  return page.evaluate(() => { const f = window.__frames; window.__frames = null; return f; });
}

try {
  await waitForServer();
  const browser = await chromium.launch({ headless: !headed, ...(channel ? { channel } : { executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium' }) });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); // a new profile: a first visit
  await page.addInitScript(() => {
    const frames = (window.__boot = []);
    const tick = (t) => {
      if (document.querySelector('.boot')) frames.push(t);
      else if (frames.length) { window.__bootDone = true; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto(url);
  const title = await page.title();
  if (title !== 'kageOS') throw new Error(`${url} is not kageOS (its title is "${title}"): another server has that port`);
  await page.waitForFunction(() => window.__bootDone, undefined, { timeout: 15_000 });
  const result = { mode: headed ? 'headed' : 'headless', browser: browser.version() };
  result.renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'no WebGL';
  });
  const software = /swiftshader|llvmpipe|software|no webgl/i.test(result.renderer);
  if (!headed || software) result.warning = `NOT A VALID FPS FIGURE (${[!headed && 'headless', software && 'software rendering'].filter(Boolean).join(', ')})`;
  if (!only || only === 'boot') result.boot = stats([await page.evaluate(() => window.__boot)]);

  const bar = page.locator('section[aria-label="Terminal"] .titlebar');
  await bar.waitFor();
  await page.waitForTimeout(800); // let the opening springs settle
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  if (!only || only === 'drag') {
    const box = await bar.boundingBox();
    const sx = box.x + box.width / 2 + 60;
    const sy = box.y + box.height / 2;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    let moves = 0, moved;
    const frames = await record(page, async () => {
      const t0 = Date.now();
      while (Date.now() - t0 < SECONDS * 1000) {
        const a = ((Date.now() - t0) / 1000) * Math.PI; // half a turn per second
        await page.mouse.move(sx + Math.cos(a) * 220 - 220, sy + Math.sin(a) * 160 + 120);
        moves++;
      }
      moved = await bar.boundingBox(); // the window must really have followed the pointer
    });
    await page.mouse.up();
    result.drag = { ...stats([frames]), pointerMoves: moves, windowFollowed: Math.hypot(moved.x - box.x, moved.y - box.y) > 50 };
    if (!result.drag.windowFollowed) process.exitCode = 1;
  }

  if (!only || only === 'overview') {
    for (const app of ['Notes', 'Kage Guard', 'Compose City', 'Browser', 'Activity Monitor', 'Music']) {
      await page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: new RegExp(`^${app}`) }).click();
    }
    await page.waitForTimeout(800);
    const segments = [];
    let cards = 0;
    for (let i = 0; i < CYCLES; i++) {
      segments.push(await record(page, async () => { await page.keyboard.press('Alt+o'); await page.waitForTimeout(500); }));
      cards = await page.locator('.ov-card').count();
      segments.push(await record(page, async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }));
    }
    result.overview = { ...stats(segments), openAndClose: CYCLES, windows: cards };
    if (cards !== 8) process.exitCode = 1;
  }

  console.log(JSON.stringify(result, null, 2));
  await browser.close();
} finally {
  stop();
}
