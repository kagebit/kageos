import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const win = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);
const dock = (page: Page, name: string) => page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: new RegExp(`^${name}`) });
const serious = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

test('open, drag, minimize, restore, and the layout survives a reload', async ({ page }) => {
  await page.goto('/');
  // open from the Dock
  await dock(page, 'Notes').click();
  await expect(win(page, 'Notes')).toBeVisible();
  await win(page, 'Notes').getByRole('button', { name: 'Close Notes' }).click();
  await expect(win(page, 'Notes')).toHaveCount(0);

  // drag the Terminal by its title bar
  const bar = win(page, 'Terminal').locator('.titlebar');
  const before = (await bar.boundingBox())!;
  await page.mouse.move(before.x + 300, before.y + 18);
  await page.mouse.down();
  await page.mouse.move(before.x + 500, before.y + 158, { steps: 12 });
  await page.mouse.up();
  const after = (await bar.boundingBox())!;
  expect(Math.round(after.x - before.x)).toBe(200);
  expect(Math.round(after.y - before.y)).toBe(140);

  // minimize, then restore from the Dock
  await win(page, 'Terminal').getByRole('button', { name: 'Minimize Terminal' }).click();
  await expect(win(page, 'Terminal')).toHaveAttribute('aria-hidden', 'true');
  await dock(page, 'Terminal').click();
  await expect(win(page, 'Terminal')).not.toHaveAttribute('aria-hidden', 'true');
  await page.waitForTimeout(500); // spring + debounced save

  await page.reload();
  // the window opens with a spring: compare once it has settled
  await expect.poll(async () => {
    const r = (await win(page, 'Terminal').locator('.titlebar').boundingBox())!;
    return [Math.round(r.x), Math.round(r.y)];
  }).toEqual([Math.round(after.x), Math.round(after.y)]);
});

test('the desktop has no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(800);
  expect(await serious(page)).toEqual([]);
});

test('About shows the policies', async ({ page }) => {
  await page.goto('/');
  await dock(page, 'About').click();
  await expect(win(page, 'About').getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy/');
});

test('a click on the title bar of a maximized window leaves it maximized; a double-click restores it', async ({ page }) => {
  await page.goto('/');
  const t = win(page, 'Terminal');
  await t.getByRole('button', { name: 'Maximize Terminal' }).click();
  await expect(t.getByRole('button', { name: 'Restore Terminal' })).toBeVisible();
  const bar = t.locator('.titlebar');
  await bar.click({ position: { x: 400, y: 18 } });
  await expect(t.getByRole('button', { name: 'Restore Terminal' })).toBeVisible();
  await bar.dblclick({ position: { x: 400, y: 18 } });
  await expect(t.getByRole('button', { name: 'Maximize Terminal' })).toBeVisible();
});
