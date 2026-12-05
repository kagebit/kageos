// Smoke check of the window manager in a real browser (tramo 4 turns this into Playwright tests).
//   npm run build && node scripts/check.mjs [shot.png]
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const PORT = 4402;
// vite itself, not through npx: killing npx would leave the server holding the port
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(() => localStorage.setItem('kageos:boot', '1')); // no startup here
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/`);
await page.waitForTimeout(2500);
const op = (name) => page.locator(`section[aria-label="${name}"]`).evaluate((el) => getComputedStyle(el).opacity);
const out = { filesOpacity: await op('Files'), terminalOpacity: await op('Terminal') };

// snap Terminal to the left half by dragging to the edge
const bar = page.locator('section[aria-label="Terminal"] .titlebar');
const b = await bar.boundingBox();
await page.mouse.move(b.x + 300, b.y + 15); await page.mouse.down();
await page.mouse.move(200, 400, { steps: 10 }); await page.mouse.move(2, 400, { steps: 5 });
out.ghostVisible = await page.locator('.snap-ghost').isVisible();
await page.mouse.up(); await page.waitForTimeout(600);
const frame = (name) => page.locator(`section[aria-label="${name}"]`).evaluate((el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
out.terminalSnapped = await frame('Terminal');
// Alt+ArrowUp maximizes, Alt+M minimizes, the Dock brings it back
await page.keyboard.press('Alt+ArrowUp'); await page.waitForTimeout(600);
out.terminalMax = await frame('Terminal');
await page.keyboard.press('Alt+m'); await page.waitForTimeout(700);
out.terminalMinOpacity = await op('Terminal');
await page.locator('button[aria-label^="Terminal"]').click(); await page.waitForTimeout(700);
out.terminalBackOpacity = await op('Terminal');
// open Notes from the Dock, close it with its button
await page.locator('button[aria-label="Notes"]').click(); await page.waitForTimeout(600);
out.notesOpen = await page.locator('section[aria-label="Notes"]').count();
await page.locator('button[aria-label="Close Notes"]').click(); await page.waitForTimeout(600);
out.notesAfterClose = await page.locator('section[aria-label="Notes"]').count();
// resize Files from its bottom-right corner
await page.locator('button[aria-label^="Files"]').click(); await page.waitForTimeout(400); // the Dock raises it above the maximized Terminal
const fb = await page.locator('section[aria-label="Files"]').boundingBox();
const se = page.locator('.edge.se').first();
const sb = await se.boundingBox();
await page.mouse.move(sb.x + 7, sb.y + 7); await page.mouse.down(); await page.mouse.move(sb.x + 107, sb.y + 57, { steps: 8 }); await page.mouse.up();
await page.waitForTimeout(300);
const fa = await page.locator('section[aria-label="Files"]').boundingBox();
out.filesResized = [Math.round(fa.width - fb.width), Math.round(fa.height - fb.height)];
out.errors = errors;
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
console.log(JSON.stringify(out, null, 2));
await browser.close();
server.kill();
