// macOS-style traffic-light window controls on the left: close (red) · minimize (amber) · maximize (green).
// Glyphs reveal on hover/focus (always visible on touch); 44 px targets on phones; shortcuts unchanged.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const term = (page: Page) => page.locator('section[aria-label="Terminal"]');
const prompt = (page: Page) => term(page).getByRole('textbox', { name: 'Command' });
const RED = 'rgb(255, 59, 92)';

test('on the left, in macOS order close · minimize · maximize, with traffic-light dots and hover glyphs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // measure the window settled, not mid open animation
  await page.goto('/');
  await expect(prompt(page)).toBeFocused();
  const bar = await term(page).locator('.titlebar').boundingBox();
  const names = ['Close Terminal', 'Minimize Terminal', 'Maximize Terminal'];
  const boxes = [];
  for (const name of names) boxes.push((await term(page).getByRole('button', { name, exact: true }).boundingBox())!);
  expect(boxes[0].x).toBeLessThan(boxes[1].x);
  expect(boxes[1].x).toBeLessThan(boxes[2].x);
  expect(boxes[2].x + boxes[2].width).toBeLessThan(bar!.x + bar!.width / 2); // all three on the left half
  expect(boxes[0].x - bar!.x).toBeLessThan(18);
  // focused: three distinct coloured circular dots (red, amber, green)
  const dotBg = (name: string) => term(page).getByRole('button', { name, exact: true }).locator('.ctl-dot').evaluate((e) => getComputedStyle(e).backgroundColor);
  const closeBg = await dotBg('Close Terminal');
  const minBg = await dotBg('Minimize Terminal');
  const maxBg = await dotBg('Maximize Terminal');
  expect(closeBg).toBe(RED);
  expect(new Set([closeBg, minBg, maxBg]).size).toBe(3);
  // hovering the traffic-light group reveals all three SVG glyphs
  await term(page).getByRole('button', { name: 'Close Terminal' }).hover();
  for (const name of names) {
    const svg = term(page).getByRole('button', { name, exact: true }).locator('svg');
    await expect(svg).toHaveCount(1);
    await expect.poll(() => svg.evaluate((e) => Number(getComputedStyle(e).opacity))).toBe(1);
  }
});

test('keyboard: Tab reaches the controls with a visible focus ring; the shortcuts still work', async ({ page }) => {
  await page.goto('/');
  await expect(prompt(page)).toBeFocused();
  const close = term(page).getByRole('button', { name: 'Close Terminal' });
  await close.focus();
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); // focus-visible from keyboard
  await expect(close).toBeFocused();
  await expect.poll(() => close.evaluate((e) => [getComputedStyle(e).outlineStyle, getComputedStyle(e).outlineWidth])).toEqual(['solid', '2px']);
  await expect.poll(() => close.locator('svg').evaluate((e) => Number(getComputedStyle(e).opacity))).toBe(1);
  expect((await new AxeBuilder({ page }).include('section[aria-label="Terminal"] .titlebar').analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await prompt(page).focus();
  await page.keyboard.press('Alt+m'); // minimize
  await expect(term(page)).toHaveAttribute('aria-hidden', 'true');
});

test('buttons minimize, maximize and restore, and close', async ({ page }) => {
  await page.goto('/');
  await expect(prompt(page)).toBeFocused();
  await term(page).getByRole('button', { name: 'Maximize Terminal' }).click();
  await expect(term(page).getByRole('button', { name: 'Restore Terminal' })).toBeVisible();
  await term(page).getByRole('button', { name: 'Restore Terminal' }).click();
  await expect(term(page).getByRole('button', { name: 'Maximize Terminal' })).toBeVisible();
  await term(page).getByRole('button', { name: 'Close Terminal' }).click();
  await expect(page.locator('section[aria-label="Terminal"]')).toHaveCount(0);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('after «enter anyway», every control is a 44 px target and nothing pokes past the screen', async ({ page }) => {
    await page.goto('/?lang=es');
    await page.getByRole('button', { name: 'Entrar igualmente' }).click();
    await expect(term(page)).toBeVisible();
    const sizes = await page.locator('.win .ctl').evaluateAll((bs) => bs.map((b) => [(b as HTMLElement).offsetWidth, (b as HTMLElement).offsetHeight]));
    expect(sizes.length).toBeGreaterThan(0);
    for (const [w, h] of sizes) { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); }
    await expect.poll(async () => { const b = (await term(page).getByRole('button', { name: 'Close Terminal' }).boundingBox())!; return b.x; }).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});
