// The startup: first visit only, skippable without anything reaching the windows, still under reduced motion.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } }); // an empty browser: a first visit

const boot = (page: Page) => page.getByRole('dialog', { name: 'Starting kageOS' });
const win = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);
const prompt = (page: Page) => win(page, 'Terminal').getByRole('textbox', { name: 'Command' });
/** Holds the startup open (only its end timer is stretched), so it can be inspected without racing it. */
const hold = (page: Page) => page.addInitScript(() => {
  const real = window.setTimeout.bind(window);
  window.setTimeout = ((f: TimerHandler, ms?: number, ...a: unknown[]) => real(f, ms === 2400 ? 600_000 : ms, ...a)) as typeof window.setTimeout;
});

test('the first visit sees it, it ends by itself, and the second visit does not see it', async ({ page }) => {
  await page.goto('/');
  await expect(boot(page)).toBeVisible();
  await expect(boot(page)).toContainText('A desktop that lives in your browser.');
  expect(await page.evaluate(() => localStorage.getItem('kageos:boot'))).toBe('1');
  await expect(boot(page)).toHaveCount(0, { timeout: 5000 });
  await expect(prompt(page)).toBeFocused();
  await page.reload();
  await expect(win(page, 'Terminal')).toBeVisible();
  expect(await boot(page).count()).toBe(0);
});

for (const [how, skip] of [
  ['Esc', (p: Page) => p.keyboard.press('Escape')],
  ['a letter', (p: Page) => p.keyboard.press('x')],
  ['Enter', (p: Page) => p.keyboard.press('Enter')],
  ['the space bar', (p: Page) => p.keyboard.press('Space')],
  ['a click', (p: Page) => p.mouse.click(700, 120)],
  ['a right click', (p: Page) => p.mouse.click(1300, 400, { button: 'right' })],
  ['the Skip button', (p: Page) => boot(p).getByRole('button', { name: /Skip/ }).click()],
] as const) {
  test(`skips with ${how}, and nothing reaches the windows`, async ({ page }) => {
    await hold(page);
    await page.goto('/');
    await expect(boot(page)).toBeVisible();
    await skip(page);
    await expect(boot(page)).toHaveCount(0);
    await expect(prompt(page)).toBeFocused();
    await expect(prompt(page)).toHaveValue('');
    await expect(win(page, 'Terminal').getByRole('log').locator('.term-line.cmd')).toHaveCount(0);
    await expect(page.getByRole('menu')).toHaveCount(0);
    await page.keyboard.type('ok'); // and the keyboard works from then on
    await expect(prompt(page)).toHaveValue('ok');
  });
}

test('a window shortcut or a click over a close button only skips; a held key does not leak', async ({ page }) => {
  await hold(page);
  await page.goto('/');
  await expect(boot(page)).toBeVisible();
  await page.keyboard.press('Alt+w');
  await expect(boot(page)).toHaveCount(0);
  await expect(page.locator('section.win')).toHaveCount(2);
  const close = (await win(page, 'Terminal').getByRole('button', { name: 'Close Terminal' }).boundingBox())!;
  await page.evaluate(() => localStorage.removeItem('kageos:boot'));
  await page.reload();
  await expect(boot(page)).toBeVisible();
  await page.mouse.click(close.x + 7, close.y + 7);
  await expect(boot(page)).toHaveCount(0);
  await expect(page.locator('section.win')).toHaveCount(2);
  await page.evaluate(() => localStorage.removeItem('kageos:boot'));
  await page.reload();
  await expect(boot(page)).toBeVisible();
  await page.keyboard.down('y');
  await expect(boot(page)).toHaveCount(0);
  await expect(prompt(page)).toBeFocused();
  await page.keyboard.down('y'); // auto-repeat of the key that skipped
  await page.keyboard.down('y');
  await page.keyboard.up('y');
  await expect(prompt(page)).toHaveValue('');
  await page.keyboard.press('y');
  await expect(prompt(page)).toHaveValue('y');
});

test('Tab and modifiers do not skip; Tab reaches Skip and cannot leave for the desktop', async ({ page }) => {
  await hold(page);
  await page.goto('/');
  await expect(boot(page)).toBeFocused();
  for (const k of ['Shift', 'Control', 'Alt', 'Tab']) await page.keyboard.press(k);
  await expect(boot(page).getByRole('button', { name: /Skip/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(boot(page)).toBeVisible();
  expect(await page.evaluate(() => !!document.activeElement?.closest('.win, .dock, .menubar'))).toBe(false);
});

test('reduced motion: Kage already awake and still, gone in under two seconds', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(boot(page)).toHaveClass(/still/);
  const state = await page.evaluate(() => ['.boot-kage', '.boot-moon', '.boot-eyes', '.desktop .menubar', '.desktop .dock'].map((s) => getComputedStyle(document.querySelector(s)!).animationName));
  expect(state).toEqual(['none', 'none', 'none', 'none', 'none']);
  await expect(page.locator('.boot-asleep')).toBeHidden();
  await expect(boot(page)).toHaveCount(0, { timeout: 2000 });
});

test('it can be replayed from Settings, and the keyboard goes back to the button', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: /^Settings/ }).click();
  const replay = win(page, 'Settings').getByRole('button', { name: 'Replay the intro' });
  await replay.focus();
  await page.keyboard.press('Enter');
  await expect(boot(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(boot(page)).toHaveCount(0);
  await expect(replay).toBeFocused();
});

test('no serious accessibility violations, no CSP complaint, no request outside the site', async ({ page, baseURL }) => {
  const outside: string[] = [], csp: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(baseURL!)) outside.push(r.url()); });
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
  await hold(page);
  await page.goto('/');
  await expect(boot(page)).toBeVisible();
  await page.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 1700; })); // the name on screen
  const found = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(found).toEqual([]);
  expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toContain("connect-src 'none'");
  expect(outside).toEqual([]);
  expect(csp).toEqual([]);
});
