// Window controls (brand B · Sello, 2026-12-12): monochrome icons on the right, minimize · maximize · close; close
// turns red only under the pointer or the keyboard, never by colour alone; 44 px targets on phones; shortcuts unchanged.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const term = (page: Page) => page.locator('section[aria-label="Terminal"]');
const prompt = (page: Page) => term(page).getByRole('textbox', { name: 'Command' });
const RED = 'rgb(255, 59, 92)';

test('on the right, in the order minimize, maximize, close, monochrome until asked', async ({ page }) => {
  await page.goto('/');
  await expect(prompt(page)).toBeFocused();
  const bar = await term(page).locator('.titlebar').boundingBox();
  const names = ['Minimize Terminal', 'Maximize Terminal', 'Close Terminal'];
  const boxes = [];
  for (const name of names) boxes.push((await term(page).getByRole('button', { name, exact: true }).boundingBox())!);
  expect(boxes[0].x).toBeLessThan(boxes[1].x);
  expect(boxes[1].x).toBeLessThan(boxes[2].x);
  expect(boxes[0].x).toBeGreaterThan(bar!.x + bar!.width / 2); // all three on the right half
  expect(bar!.x + bar!.width - (boxes[2].x + boxes[2].width)).toBeLessThan(12);
  // idle: no fill, the text colour; never red, amber or green
  const look = (name: string) => term(page).getByRole('button', { name, exact: true }).evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]);
  for (const name of names) {
    const [bg, fg] = await look(name);
    expect(bg, name).toBe('rgba(0, 0, 0, 0)');
    expect(fg, name).not.toBe(RED);
  }
  // close, hovered: red, with its icon and its name
  await term(page).getByRole('button', { name: 'Close Terminal' }).hover();
  await expect.poll(async () => (await look('Close Terminal'))[0]).toBe(RED);
  await expect(term(page).getByRole('button', { name: 'Close Terminal' }).locator('svg')).toHaveCount(1);
});

test('keyboard: Tab reaches the controls with a visible focus ring; the shortcuts still work', async ({ page }) => {
  await page.goto('/');
  await expect(prompt(page)).toBeFocused();
  const close = term(page).getByRole('button', { name: 'Close Terminal' });
  await close.focus();
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); // focus-visible comes from the keyboard
  await expect(close).toBeFocused();
  // polled: the background eases in over 120 ms
  await expect.poll(() => close.evaluate((e) => [getComputedStyle(e).outlineStyle, getComputedStyle(e).outlineWidth, getComputedStyle(e).backgroundColor])).toEqual(['solid', '2px', RED]);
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
    // the CSS size, before any open animation (scale) of the window: getBoundingClientRect includes it
    const sizes = await page.locator('.win .ctl').evaluateAll((bs) => bs.map((b) => [(b as HTMLElement).offsetWidth, (b as HTMLElement).offsetHeight]));
    expect(sizes.length).toBeGreaterThan(0);
    for (const [w, h] of sizes) { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); }
    // a new window opens whole on the screen, so its controls on the right are within reach
    await expect.poll(async () => { const b = (await term(page).getByRole('button', { name: 'Cerrar Terminal' }).or(term(page).getByRole('button', { name: 'Close Terminal' })).boundingBox())!; return b.x + b.width; }).toBeLessThanOrEqual(375);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});
