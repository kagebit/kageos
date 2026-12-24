import { expect, test, type Page } from '@playwright/test';

const term = (page: Page) => page.locator('section[aria-label="Terminal"]');
const files = (page: Page) => page.locator('section[aria-label="Files"]');
const output = (page: Page) => term(page).locator('[role="log"]');

/** Bring Files to the front through the Dock, as a user would when the Terminal covers it. */
const front = (page: Page, app: 'Files' | 'Terminal') => page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: new RegExp(`^${app}`) }).click();

async function sh(page: Page, line: string) {
  const input = term(page).getByRole('textbox', { name: 'Command' });
  await input.fill(line);
  await input.press('Enter');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(term(page)).toBeVisible();
});

test('Terminal commands, a file seen in Files, and it survives a reload', async ({ page }) => {
  await sh(page, 'mkdir docs');
  await sh(page, 'echo hello kage > docs/note.txt');
  await sh(page, 'cat docs/note.txt');
  await expect(output(page)).toContainText('hello kage');
  await sh(page, 'ls docs');
  await expect(output(page)).toContainText('note.txt');
  await sh(page, 'open docs');
  await expect(files(page).getByRole('button', { name: 'File note.txt' })).toBeVisible();
  await page.waitForTimeout(600); // the debounced save to IndexedDB

  await page.reload();
  await sh(page, 'cat docs/note.txt');
  await expect(output(page)).toContainText('hello kage');
  await front(page, 'Files');
  await files(page).getByRole('button', { name: 'Folder docs' }).dblclick();
  await expect(files(page).getByRole('button', { name: 'File note.txt' })).toBeVisible();
});

test('Tab completes, the arrows walk the history, unknown commands fail politely', async ({ page }) => {
  const input = term(page).getByRole('textbox', { name: 'Command' });
  await input.fill('cat READ');
  await input.press('Tab');
  await expect(input).toHaveValue('cat README.md ');
  await input.press('Enter');
  await expect(output(page)).toContainText('Welcome to kageOS');
  await input.press('ArrowUp');
  await expect(input).toHaveValue('cat README.md ');
  await sh(page, 'frobnicate');
  await expect(output(page)).toContainText('kagesh: command not found: frobnicate');
});

test('names and content with markup stay text', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (d) => { dialogs++; void d.dismiss(); });
  await sh(page, `echo '<img src=x onerror=alert(1)>' > '<b>x<i>.txt'`);
  await sh(page, 'ls');
  await expect(output(page)).toContainText('<b>x<i>.txt');
  await front(page, 'Files');
  await files(page).getByRole('button', { name: 'File <b>x<i>.txt' }).click();
  await expect(files(page).locator('.files-preview pre')).toHaveText('<img src=x onerror=alert(1)>');
  expect(await page.locator('img[src="x"]').count()).toBe(0);
  expect(dialogs).toBe(0);
});

test('Files: new folder, rename, move by keyboard and by drag, delete with confirmation, import', async ({ page }) => {
  const f = files(page);
  await front(page, 'Files');
  await f.getByRole('button', { name: 'New folder' }).click();
  const rename = f.getByRole('textbox', { name: /New name for/ });
  await rename.fill('box');
  await rename.press('Enter');
  await expect(f.getByRole('button', { name: 'Folder box' })).toBeVisible();

  // keyboard: select README.md, Ctrl+X, open box, Ctrl+V
  await f.getByRole('button', { name: 'File README.md' }).click();
  await page.keyboard.press('Control+x');
  await f.getByRole('button', { name: 'Folder box' }).dblclick();
  await page.keyboard.press('Control+v');
  await expect(f.getByRole('button', { name: 'File README.md' })).toBeVisible();
  await page.keyboard.press('Backspace');

  // drag: move the notes folder into box
  await f.getByRole('button', { name: 'Folder notes' }).dragTo(f.getByRole('button', { name: 'Folder box' }));
  await expect(f.getByRole('button', { name: 'Folder notes' })).toHaveCount(0);

  // delete box (and what is inside) after confirming
  await f.getByRole('button', { name: 'Folder box' }).click();
  await f.getByRole('button', { name: 'Delete' }).click();
  await expect(f.getByRole('alertdialog')).toContainText('This cannot be undone');
  await f.getByRole('button', { name: 'Cancel' }).click();
  await expect(f.getByRole('button', { name: 'Folder box' })).toBeVisible();
  await f.getByRole('button', { name: 'Delete' }).click();
  await f.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(f.getByRole('button', { name: 'Folder box' })).toHaveCount(0);

  // a file from the device is read in the browser
  await f.locator('input[type="file"]').setInputFiles({ name: 'from-device.txt', mimeType: 'text/plain', buffer: Buffer.from('read locally') });
  await expect(f.getByRole('button', { name: 'File from-device.txt' })).toBeVisible();
  await f.locator('input[type="file"]').setInputFiles({ name: 'huge.txt', mimeType: 'text/plain', buffer: Buffer.alloc(300 * 1024, 'a') });
  await expect(f.getByRole('status')).toContainText('too large');
});

test('no network: the CSP forbids connections and nothing leaves the page', async ({ page, baseURL }) => {
  const requests: string[] = [];
  const csp: string[] = [];
  page.on('request', (r) => requests.push(`${r.resourceType()} ${r.url()}`));
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
  await page.reload();
  await sh(page, 'neofetch');
  await sh(page, 'echo x > y.txt');
  await page.waitForTimeout(800);
  const meta = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(meta).toContain("connect-src 'none'");
  expect(meta).toContain("default-src 'none'");
  expect(requests.filter((r) => !r.split(' ')[1].startsWith(baseURL!))).toEqual([]);
  expect(requests.filter((r) => /^(fetch|xhr|websocket|eventsource) /.test(r))).toEqual([]);
  expect(csp).toEqual([]);
});

test('the moon can be moved, by hand and by keyboard; the shadows turn and it stays there after a reload', async ({ page }) => {
  const shade = () => term(page).locator('xpath=preceding-sibling::*[contains(@class,"win-shade")]').evaluate((e) => (e as HTMLElement).style.clipPath);
  const moon = page.getByRole('slider', { name: 'Moon' });
  const right = await shade();
  const b = (await moon.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(1000, 420, { steps: 4 });
  await page.mouse.up();
  const dragged = await shade();
  expect(dragged).not.toBe(right);
  await expect(page.getByText('Drag the moon')).toHaveCount(0);
  await moon.focus();
  await page.keyboard.press('Shift+ArrowUp');
  const lifted = await shade();
  expect(lifted).not.toBe(dragged);
  await page.reload();
  await expect(term(page)).toBeVisible();
  expect(await shade()).toBe(lifted);
});
