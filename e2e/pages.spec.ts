import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const serious = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
const PATHS = ['/privacy/', '/terms/', '/trademarks/', '/third-party/', '/cookies/', '/es/privacidad/', '/es/terminos/', '/es/marcas/', '/es/terceros/', '/es/cookies/'];

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('shows "best on desktop" with Kage, accessible, and lets you in anyway', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('kageOS is best on desktop.');
    expect(await page.locator('section[aria-label="Terminal"]').count()).toBe(0); // the desktop is not mounted
    expect(await serious(page)).toEqual([]);
    await page.getByRole('button', { name: 'Español' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('kageOS se disfruta en ordenador.');
    await page.getByRole('button', { name: 'Entrar igualmente' }).click();
    await expect(page.locator('section[aria-label="Terminal"]')).toBeVisible();
  });

  test('?lang=es opens the gate in Spanish', async ({ page }) => {
    await page.goto('/?lang=es');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('kageOS se disfruta en ordenador.');
  });
});

test('policy pages: both languages, privacy contact & hosting, no serious accessibility violations, no CSP errors', async ({ page }) => {
  const csp: string[] = [];
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
  for (const path of PATHS) {
    await page.goto(path);
    await expect(page.locator('h1'), path).toBeVisible();
    await expect(page.locator('.kit-draft'), path).toHaveCount(0);
    if (path.includes('privac')) {
      await expect(page.locator('main'), path).toContainText('kagebit.factoid863@aleeas.com');
      await expect(page.locator('main'), path).toContainText('Cloudflare Pages');
    }
    expect(await page.evaluate(() => document.documentElement.lang), path).toBe(path.startsWith('/es/') ? 'es' : 'en');
    expect(await serious(page), path).toEqual([]);
  }
  expect(csp).toEqual([]);
});
