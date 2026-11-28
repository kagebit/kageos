// Measures frames while a window is dragged around the desktop, reproducibly.
//   npm run build && npm run fps                 headless, Debian chromium (CHROME_PATH to change it)
//   HEADED=1 npm run fps                          a visible window: the number that matters, on real hardware
//   DRAG_SECONDS=8 SHOT=/tmp/kageos.png npm run fps    longer run, plus a screenshot before dragging
// It serves dist/ with `vite preview`, drags the Terminal by its title bar along a circle for SECONDS,
// counts requestAnimationFrame callbacks and reports average FPS, p95 frame time and long frames (> 20 ms).
// Headless chromium in WSL renders in software and is not tied to a real display: treat its number as a
// smoke test, not as the FPS of the target laptop.
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const PORT = 4401;
const SECONDS = Number(process.env.DRAG_SECONDS ?? 5);
const headed = process.env.HEADED === '1';

const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const stop = () => server.kill();
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) return; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('vite preview did not start (run npm run build first)');
}

try {
  await waitForServer();
  const browser = await chromium.launch({ headless: !headed, executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`http://127.0.0.1:${PORT}/`);
  const bar = page.locator('section[aria-label="Terminal"] .titlebar');
  await bar.waitFor();
  await page.waitForTimeout(800); // let the opening springs settle
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  const box = await bar.boundingBox();
  const sx = box.x + box.width / 2 + 60;
  const sy = box.y + box.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.evaluate(() => {
    window.__frames = [];
    const tick = (t) => { window.__frames.push(t); if (!window.__stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const t0 = Date.now();
  let moves = 0;
  while (Date.now() - t0 < SECONDS * 1000) {
    const a = ((Date.now() - t0) / 1000) * Math.PI; // half a turn per second
    await page.mouse.move(sx + Math.cos(a) * 220 - 220, sy + Math.sin(a) * 160 + 120);
    moves++;
  }
  const frames = await page.evaluate(() => { window.__stop = true; return window.__frames; });
  const moved = await bar.boundingBox(); // the window must really have followed the pointer
  await page.mouse.up();

  const gaps = frames.slice(1).map((t, i) => t - frames[i]).sort((x, y) => x - y);
  const dur = (frames.at(-1) - frames[0]) / 1000;
  const result = {
    mode: headed ? 'headed' : 'headless',
    seconds: Number(dur.toFixed(2)),
    pointerMoves: moves,
    frames: frames.length,
    avgFps: Number(((frames.length - 1) / dur).toFixed(1)),
    p95FrameMs: Number(gaps[Math.floor(gaps.length * 0.95)].toFixed(1)),
    longFrames: gaps.filter((g) => g > 20).length,
    windowFollowed: Math.hypot(moved.x - box.x, moved.y - box.y) > 50,
  };
  if (!result.windowFollowed) process.exitCode = 1;
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
} finally {
  stop();
}
