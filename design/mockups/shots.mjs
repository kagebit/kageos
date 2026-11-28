// Screenshots of the three mockups: desktop 1440x900 and phone 390x844, into _hq/previews/kageos/.
// Run from a folder that has Playwright installed: node <this file> <mockups dir> <out dir>
// Uses Debian's chromium (apt). Any request that is not a local file is blocked and reported.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [, , dirArg, outArg] = process.argv;
const dir = resolve(dirArg);
const out = resolve(outArg);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium' });
const sizes = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
let external = 0;
for (const v of ['a-consola', 'b-papel', 'c-kagebosi']) {
  for (const [kind, viewport] of Object.entries(sizes)) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    await page.route('**/*', (r) => (r.request().url().startsWith('file://') ? r.continue() : (external++, r.abort())));
    await page.goto('file://' + join(dir, `${v}.html`));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(out, `${v}-${kind}.png`) });
    console.log('shot', `${v}-${kind}.png`);
    await page.close();
  }
}
await browser.close();
console.log('external requests blocked:', external);
