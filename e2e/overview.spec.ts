// The Overview: keys, mouse, minimized windows, more than eight and none.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const win = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);
const prompt = (page: Page) => win(page, 'Terminal').getByRole('textbox', { name: 'Command' });
const ov = (page: Page) => page.getByRole('dialog', { name: 'Overview' });
const cards = (page: Page) => ov(page).locator('.ov-card');
const current = (page: Page) => ov(page).locator('.ov-card[aria-current="true"]');
const dock = (page: Page, name: string) => page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: new RegExp(`^${name}`) });
const serious = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
const frames = (page: Page) => page.evaluate(() => [...document.querySelectorAll('section.win')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(','); }));
async function open(page: Page) {
  await page.keyboard.press('Alt+o');
  await expect(ov(page)).toBeVisible();
}
async function newWindows(page: Page, n: number) {
  for (let i = 0; i < n; i++) {
    await page.getByRole('menuitem', { name: 'File', exact: true }).click();
    await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'New Terminal' }).click();
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(prompt(page)).toBeFocused();
  await page.waitForTimeout(500); // the opening springs
});

test('Alt+O shows every window; Esc puts everything back as it was, focus included', async ({ page }) => {
  await prompt(page).fill('half typed');
  const before = await frames(page);
  await open(page);
  await expect(cards(page)).toHaveCount(2);
  await expect(current(page)).toBeFocused();
  await expect(current(page)).toHaveAccessibleName('Terminal, window 2');
  await expect(page.getByRole('navigation', { name: 'Dock' })).toBeHidden();
  await expect.poll(async () => (await frames(page)).every((f) => Number(f.split(',')[2]) <= 440)).toBe(true); // shrunk into the grid
  await page.keyboard.press('Alt+w'); // window shortcuts wait
  await expect(cards(page)).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(ov(page)).toHaveCount(0);
  await expect(prompt(page)).toBeFocused();
  await expect(prompt(page)).toHaveValue('half typed');
  await expect.poll(() => frames(page)).toEqual(before);
  await expect(page.getByRole('navigation', { name: 'Dock' })).toBeVisible();
});

test('arrows move, Enter shows the window, numbers jump, Delete closes', async ({ page }) => {
  await open(page);
  await page.keyboard.press('ArrowLeft');
  await expect(current(page)).toHaveAccessibleName('Files, window 1');
  await expect(current(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(ov(page)).toHaveCount(0);
  await expect(win(page, 'Files')).toHaveClass(/focused/);
  expect(await page.evaluate(() => !!document.activeElement?.closest('section[aria-label="Files"]'))).toBe(true);
  await open(page);
  await page.keyboard.press('2');
  await expect(win(page, 'Terminal')).toHaveClass(/focused/);
  await expect(prompt(page)).toBeFocused();
  await expect(prompt(page)).toHaveValue(''); // the digit was not typed into it
  await open(page);
  await page.keyboard.press('Delete');
  await expect(cards(page)).toHaveCount(1);
  await expect(win(page, 'Terminal')).toHaveCount(0);
  await expect(current(page)).toBeFocused();
  await page.keyboard.press('Delete');
  await expect(ov(page)).toContainText('No open windows');
  await expect(ov(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ov(page)).toHaveCount(0);
});

test('minimized windows sit apart; showing one restores it, Esc leaves it minimized', async ({ page }) => {
  await win(page, 'Terminal').getByRole('button', { name: 'Minimize Terminal' }).click();
  await open(page);
  await expect(ov(page)).toContainText('2 windows · 1 minimized');
  const tray = ov(page).locator('.ov-card.min');
  await expect(tray).toHaveAccessibleName('Terminal, window 2, minimized');
  await page.keyboard.press('Escape');
  await expect(win(page, 'Terminal')).toHaveAttribute('aria-hidden', 'true');
  await open(page);
  await page.keyboard.press('ArrowDown');
  await expect(tray).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(win(page, 'Terminal')).not.toHaveAttribute('aria-hidden', 'true');
  await expect(prompt(page)).toBeFocused();
});

test('with the mouse: the bar icon, a click shows, × closes, the background goes back', async ({ page }) => {
  const icon = page.getByRole('button', { name: 'Overview', exact: true });
  await icon.click();
  await expect(ov(page)).toBeVisible();
  await icon.click();
  await expect(ov(page)).toHaveCount(0);
  await icon.click();
  await page.mouse.click(20, 860);
  await expect(ov(page)).toHaveCount(0);
  await icon.click();
  await ov(page).getByRole('button', { name: 'Files, window 1' }).hover();
  await ov(page).getByRole('button', { name: 'Close Files' }).click();
  await expect(cards(page)).toHaveCount(1);
  await ov(page).getByRole('button', { name: /^Terminal, window 1/ }).click();
  await expect(ov(page)).toHaveCount(0);
  await expect(win(page, 'Terminal')).toHaveClass(/focused/);
});

test('more than eight windows: a denser grid that follows the selection; Ctrl+K from here', async ({ page }) => {
  await newWindows(page, 12);
  await open(page);
  await expect(ov(page)).toContainText('14 windows');
  await expect(cards(page)).toHaveCount(14); // still all on one screen
  await page.keyboard.press('Escape');
  await newWindows(page, 8);
  await open(page);
  await expect(ov(page)).toContainText('22 windows');
  await expect(ov(page)).toContainText(/rows \d–\d of \d/);
  await expect(current(page)).toBeInViewport();
  await page.keyboard.press('Home');
  await expect(current(page)).toHaveAccessibleName('Files, window 1');
  await expect(current(page)).toBeInViewport();
  await page.keyboard.press('End');
  await expect(current(page)).toHaveAccessibleName('Terminal'); // past nine there are no numbers
  await expect(current(page)).toBeInViewport();
  await page.keyboard.press('9');
  await expect(ov(page)).toHaveCount(0);
  await open(page);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('combobox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('section.win.focused').getByRole('textbox', { name: 'Command' })).toBeFocused();
});

test('Search opens it, and Escape then goes back to where the keyboard was', async ({ page }) => {
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('> overview');
  await page.keyboard.press('Enter');
  await expect(ov(page)).toBeVisible();
  await expect(current(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(prompt(page)).toBeFocused();
});

test('no windows at all', async ({ page }) => {
  await page.keyboard.press('Alt+w');
  await page.keyboard.press('Alt+w');
  await expect(page.locator('section.win')).toHaveCount(0);
  await open(page);
  await expect(ov(page)).toContainText('No open windows');
  expect(await serious(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(ov(page)).toHaveCount(0);
});

test('reduced motion: the windows are in their cards at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(prompt(page)).toBeFocused();
  await page.waitForTimeout(300);
  await open(page);
  await page.waitForTimeout(60);
  const at = await frames(page);
  await page.waitForTimeout(400);
  expect(await frames(page)).toEqual(at); // nothing travelled or grew
  await page.keyboard.press('Escape');
});

test('no serious accessibility violations; the Dock icons keep their shape', async ({ page }) => {
  const icons = await page.locator('.dock-app').evaluateAll((els) => els.map((e) => { const r = e.querySelector('svg')!.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  expect(icons).toEqual(icons.map(() => [24, 24])); // the Kage Guard tile used to squash its icon
  await win(page, 'Files').getByRole('button', { name: 'Minimize Files' }).click();
  await open(page);
  await page.waitForTimeout(600);
  expect(await serious(page)).toEqual([]);
});
