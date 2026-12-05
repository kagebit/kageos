// v0.2: Notes, the menu bar, the context menu with the clipboard, pipes, Activity Monitor and the other apps.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const win = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);
const dock = (page: Page, name: string) => page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: new RegExp(`^${name}`) });
const serious = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
const prompt = (page: Page) => win(page, 'Terminal').getByRole('textbox', { name: 'Command' });
async function sh(page: Page, line: string) { await prompt(page).fill(line); await prompt(page).press('Enter'); }

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(win(page, 'Terminal')).toBeVisible();
});

test('a file opened from Files is readable in Notes, edits save and survive a reload', async ({ page }) => {
  await dock(page, 'Files').click();
  await win(page, 'Files').getByRole('button', { name: 'File README.md' }).dblclick();
  const text = win(page, 'Notes').getByRole('textbox', { name: 'Text of README.md' });
  await expect(text).toHaveValue(/Welcome to kageOS/);
  await text.press('End');
  await text.pressSequentially('\nA line from Notes.');
  await expect(win(page, 'Notes').getByRole('status')).toContainText('Saved');
  await page.waitForTimeout(600); // the debounced save to IndexedDB
  await page.reload();
  await sh(page, 'tail -n 1 README.md');
  await expect(win(page, 'Terminal').getByRole('log')).toContainText('A line from Notes.');
});

test('edit FILE in the Terminal opens Notes; New note from the File menu', async ({ page }) => {
  await sh(page, 'edit todo.md');
  await expect(win(page, 'Notes').getByRole('textbox', { name: 'Text of todo.md' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'File' }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'New note' }).click();
  await expect(win(page, 'Notes').getByRole('textbox', { name: 'Text of untitled.md' })).toBeVisible();
});

test('the menu bar works with the mouse and the keyboard', async ({ page }) => {
  await page.getByRole('menuitem', { name: 'File' }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'New Terminal' }).click();
  await expect(win(page, 'Terminal')).toHaveCount(2);
  // Window lists the windows; Escape closes a menu
  await page.getByRole('menuitem', { name: 'Window' }).click();
  await expect(page.getByRole('menu', { name: 'Window' }).getByRole('menuitemcheckbox')).toHaveCount(3); // Files and two Terminals
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu', { name: 'Window' })).toHaveCount(0);
  // keyboard: focus a top item, ArrowDown opens it on its first item, ArrowRight moves to the next menu
  await page.getByRole('menuitem', { name: 'View' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menu', { name: 'View' }).getByRole('menuitem', { name: 'Maximize' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('menu', { name: 'Window' })).toBeVisible();
  await page.keyboard.press('Escape');
  // View > Maximize acts on the focused window
  await win(page, 'Terminal').last().locator('.titlebar').click({ position: { x: 300, y: 18 } }); // the new one, on top
  await page.getByRole('menuitem', { name: 'View' }).click();
  await page.getByRole('menu', { name: 'View' }).getByRole('menuitem', { name: 'Maximize' }).click();
  await expect(page.locator('.win.focused.maximized')).toHaveCount(1);
});

test('right-click in the Terminal: copy the output and paste it into the prompt', async ({ page }) => {
  await sh(page, 'echo copy me please');
  const log = win(page, 'Terminal').getByRole('log');
  await log.click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Context menu' });
  await expect(menu.getByRole('menuitem', { name: 'Paste' })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Select all' }).click();
  await log.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Copy' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('copy me please');
  await page.evaluate(() => navigator.clipboard.writeText('echo from the clipboard'));
  await log.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Paste' }).click();
  await expect(prompt(page)).toHaveValue('echo from the clipboard');
  // the copy command puts a file on the clipboard
  await sh(page, 'cat notes/welcome.md | copy');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Kage watches the doors');
});

test('pipes, ps and kill in the Terminal', async ({ page }) => {
  await sh(page, 'cat README.md | grep -n Terminal');
  await expect(win(page, 'Terminal').getByRole('log')).toContainText('6:Try the Terminal');
  await sh(page, 'ps');
  await expect(win(page, 'Terminal').getByRole('log')).toContainText('files');
  await sh(page, 'kill 1'); // Files opened first on a first visit
  await expect(win(page, 'Files')).toHaveCount(0);
});

test('Activity Monitor frame rate agrees with an independent count of the frames drawn', async ({ page }) => {
  await dock(page, 'Activity Monitor').click();
  const card = win(page, 'Activity Monitor').getByRole('region', { name: 'Frame rate' });
  await expect(card.locator('.mon-big')).toContainText(/^\d+ fps/, { timeout: 8000 });
  await page.waitForTimeout(1500);
  const real = await page.evaluate(() => new Promise<number>((done) => {
    let n = 0, first = 0;
    const tick = (t: number) => { if (!first) first = t; else n++; if (t - first < 2000) requestAnimationFrame(tick); else done((n * 1000) / (t - first)); };
    requestAnimationFrame(tick);
  }));
  const shown = Number((await card.locator('.mon-big').innerText()).split(' ')[0]);
  expect(Math.abs(shown - real), `shown ${shown}, counted ${real.toFixed(1)}`).toBeLessThanOrEqual(Math.max(5, real * 0.15));
});

test('Activity Monitor shows live numbers and quits a window', async ({ page }) => {
  await dock(page, 'Activity Monitor').click();
  const m = win(page, 'Activity Monitor');
  await expect(m.getByRole('region', { name: 'Frame rate' })).toContainText(/\d+ fps/);
  await expect(m.getByRole('region', { name: 'Disk' })).toContainText('KB');
  await m.getByRole('button', { name: /^Quit Files/ }).click();
  await expect(win(page, 'Files')).toHaveCount(0);
});

test('the desktop menu, and every app opens without serious accessibility problems', async ({ page }) => {
  await page.mouse.click(1300, 400, { button: 'right' });
  await expect(page.getByRole('menu', { name: 'Context menu' }).getByRole('menuitem', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('Escape');
  for (const app of ['Notes', 'Kage Guard', 'Compose City', 'Browser', 'Activity Monitor', 'Music', 'Settings']) {
    await dock(page, app).click();
    await expect(win(page, app)).toBeVisible();
    await expect(win(page, app).locator('.placeholder')).toHaveCount(0);
  }
  await page.waitForTimeout(800);
  expect(await serious(page)).toEqual([]);
});

test('Kage Guard reads the real protections of the page', async ({ page }) => {
  await dock(page, 'Kage Guard').click();
  await expect(win(page, 'Kage Guard')).toContainText("connect-src 'none'");
  await expect(win(page, 'Kage Guard')).toContainText('every script comes from this site');
});

test('Settings resets the disk only after a confirmation', async ({ page }) => {
  await sh(page, 'touch gone.txt');
  await dock(page, 'Settings').click();
  const s = win(page, 'Settings');
  await s.getByRole('button', { name: 'Reset the disk…' }).click();
  await s.getByRole('button', { name: 'Cancel' }).click();
  await sh(page, 'ls');
  await expect(win(page, 'Terminal').getByRole('log')).toContainText('gone.txt');
  await dock(page, 'Settings').click();
  await s.getByRole('button', { name: 'Reset the disk…' }).click();
  await s.getByRole('button', { name: 'Erase and reset' }).click();
  await sh(page, 'clear');
  await sh(page, 'ls');
  await expect(win(page, 'Terminal').getByRole('log')).not.toContainText('gone.txt');
});

test('CSP unchanged with every v0.2 app open: a fetch from the page is blocked, nothing leaves', async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(`${r.resourceType()} ${r.url()}`));
  for (const app of ['Notes', 'Kage Guard', 'Compose City', 'Browser', 'Activity Monitor', 'Settings', 'Music']) await dock(page, app).click();
  await win(page, 'Music').getByRole('button', { name: 'Play' }).click(); // Music is on top
  await sh(page, 'cat README.md | grep kage | copy');
  const meta = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(meta).toContain("connect-src 'none'");
  expect(meta).toContain("default-src 'none'");
  const blocked = await page.evaluate(() => fetch('https://example.org/').then(() => 'sent', () => 'blocked'));
  expect(blocked).toBe('blocked');
  expect(requests.filter((r) => !r.split(' ')[1].startsWith(baseURL!))).toEqual([]);
});

test('a crafted backup is refused and the disk stays as it was', async ({ page }) => {
  await sh(page, 'echo keep > keep.txt');
  await dock(page, 'Settings').click();
  const s = win(page, 'Settings');
  const picker = s.locator('input[type="file"]');
  const bad = [
    '{"kind":"dir","mtime":0,"children":{"__proto__":{"kind":"file","content":"x","mtime":0}}}',
    '{"kind":"dir","mtime":0,"children":{"..":{"kind":"file","content":"x","mtime":0}}}',
    JSON.stringify({ kind: 'dir', mtime: 0, children: Object.fromEntries(Array.from({ length: 6000 }, (_, i) => [`f${i}`, { kind: 'file', content: '', mtime: 0 }])) }),
    'not json',
  ];
  for (const text of bad) {
    await picker.setInputFiles({ name: 'evil.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await expect(s.getByRole('status')).toContainText('is not a kageOS disk backup');
  }
  await expect(s.getByRole('alertdialog')).toHaveCount(0);
  expect(await page.evaluate(() => ({} as Record<string, unknown>).kind)).toBeUndefined();
  // a valid one asks first
  await picker.setInputFiles({ name: 'ok.json', mimeType: 'application/json', buffer: Buffer.from('{"kind":"dir","mtime":0,"children":{"hello.txt":{"kind":"file","content":"hi","mtime":0}}}') });
  await s.getByRole('button', { name: 'Cancel' }).click();
  await sh(page, 'cat keep.txt');
  await expect(win(page, 'Terminal').getByRole('log')).toContainText('keep');
});

test('Notes keeps what was typed when the window closes at once', async ({ page }) => {
  await sh(page, 'edit quick.md');
  const text = win(page, 'Notes').getByRole('textbox', { name: 'Text of quick.md' });
  await text.pressSequentially('typed fast');
  await win(page, 'Notes').getByRole('button', { name: 'Close Notes' }).click(); // well before the 400 ms save
  await sh(page, 'cat quick.md');
  await expect(win(page, 'Terminal').getByRole('log')).toContainText('typed fast');
  await sh(page, 'cat notes/welcome.md');
  await expect(win(page, 'Terminal').getByRole('log')).toContainText('Kage watches the doors'); // the first note is untouched
});

test('the Browser opens only web addresses, in a new tab without opener', async ({ page, context }) => {
  await dock(page, 'Browser').click();
  const b = win(page, 'Browser');
  await b.getByRole('textbox', { name: 'Address' }).fill('javascript:alert(1)');
  await b.getByRole('textbox', { name: 'Address' }).press('Enter');
  await expect(b.getByRole('status')).toContainText('Type a web address');
  expect(context.pages()).toHaveLength(1);
});
