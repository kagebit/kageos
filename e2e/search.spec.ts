// Search, entirely by keyboard, with the focus given back.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const win = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);
const prompt = (page: Page) => win(page, 'Terminal').getByRole('textbox', { name: 'Command' });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Search' });
const field = (page: Page) => page.getByRole('combobox', { name: 'Search apps, files and actions' });
const selected = (page: Page) => panel(page).locator('[role="option"][aria-selected="true"]');
const serious = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
async function open(page: Page, query = '') {
  await page.keyboard.press('Control+k');
  await expect(field(page)).toBeFocused();
  if (query) await field(page).fill(query);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(prompt(page)).toBeFocused();
});

test('opens with Ctrl+K, Ctrl+Space and the menu bar; Esc closes and gives the keyboard back', async ({ page }) => {
  await prompt(page).fill('half typed');
  await open(page);
  await expect(panel(page)).toContainText('Recent');
  await expect(panel(page)).toContainText('Suggested');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(prompt(page)).toBeFocused();
  await page.keyboard.press('Control+Space');
  await expect(field(page)).toBeFocused();
  await page.keyboard.press('Control+k'); // the same shortcut closes
  await expect(prompt(page)).toBeFocused();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(field(page)).toBeFocused();
  await page.mouse.click(60, 600); // outside
  await expect(panel(page)).toHaveCount(0);
  await expect(prompt(page)).toBeFocused();
  await expect(prompt(page)).toHaveValue('half typed');
});

test('arrows and Tab move, Enter opens a file in Notes, Ctrl+Enter shows it in Files', async ({ page }) => {
  await open(page, 'no');
  await expect(selected(page)).toContainText('Notes');
  await page.keyboard.press('ArrowDown');
  await expect(selected(page)).toContainText('notes/');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp'); // around the top
  await expect(selected(page)).toContainText('New note');
  await page.keyboard.press('Tab');
  await expect(selected(page)).toContainText('Notes');
  await page.keyboard.press('Tab');
  await expect(selected(page)).toContainText('notes/');
  await page.keyboard.press('Shift+Tab');
  await expect(selected(page)).toContainText('Notes');
  await expect(field(page)).toBeFocused();

  await field(page).fill('welcome.md');
  await expect(panel(page).getByRole('complementary', { name: 'Preview' })).toContainText('Kage watches the doors');
  await page.keyboard.press('Enter');
  await expect(panel(page)).toHaveCount(0);
  const text = win(page, 'Notes').getByRole('textbox', { name: 'Text of welcome.md' });
  await expect(text).toBeFocused();
  await expect(text).toHaveValue(/Kage watches the doors/);

  await open(page, 'kage.md');
  await page.keyboard.press('Control+Enter');
  await expect(win(page, 'Files').getByRole('button', { name: 'File kage.md' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => !!document.activeElement?.closest('section[aria-label="Files"]'))).toBe(true);
});

test('an app by name; ">" is only actions; Backspace leaves them', async ({ page }) => {
  await open(page, 'monit');
  await page.keyboard.press('Enter');
  await expect(win(page, 'Activity Monitor')).toBeVisible();
  await open(page);
  await page.keyboard.type('> new term');
  await expect(panel(page)).toContainText('leave actions');
  await expect(panel(page).getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(win(page, 'Terminal')).toHaveCount(2);
  await expect(win(page, 'Terminal').last().getByRole('textbox', { name: 'Command' })).toBeFocused();
  await open(page, '>');
  await page.keyboard.press('Backspace');
  await expect(panel(page)).toContainText('Suggested');
});

test('no results: Enter creates the note; the other row only types the grep command', async ({ page }) => {
  await open(page, 'shopping');
  await expect(panel(page)).toContainText('Nothing on this disk matches “shopping”.');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(prompt(page)).toBeFocused();
  await expect(prompt(page)).toHaveValue('grep -r -i -n -- "shopping" ~');
  await expect(win(page, 'Terminal').getByRole('log').locator('.term-line.cmd')).toHaveCount(0); // typed, not run
  await open(page, 'shopping');
  await page.keyboard.press('Enter');
  await expect(win(page, 'Notes').getByRole('textbox', { name: 'Text of shopping.md' })).toBeFocused();
});

test('the destructive action only opens the confirmation in Settings, with Cancel focused', async ({ page }) => {
  await prompt(page).fill('touch keep.txt');
  await prompt(page).press('Enter');
  await open(page, 'reset');
  await expect(selected(page)).toContainText('asks first, in Settings');
  await page.keyboard.press('Enter');
  const s = win(page, 'Settings');
  await expect(s.getByRole('alertdialog')).toContainText('Erase every file');
  await expect(s.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter'); // cancels
  await open(page, 'keep.txt');
  await expect(selected(page)).toContainText('keep.txt');
});

test('window shortcuts do nothing while it is open', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Alt+w');
  await page.keyboard.press('Alt+m');
  await page.keyboard.press('Escape');
  await expect(page.locator('section.win:not([aria-hidden])')).toHaveCount(2);
  await expect(prompt(page)).toBeFocused();
});

test('replaying the intro from Search gives the keyboard back afterwards', async ({ page }) => {
  await open(page, 'replay');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Starting kageOS' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(prompt(page)).toBeFocused();
});

test('no serious accessibility violations in any state, and no request outside the site', async ({ page, baseURL }) => {
  const outside: string[] = [], csp: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(baseURL!)) outside.push(r.url()); });
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
  await open(page);
  await page.waitForTimeout(300);
  for (const q of ['', 'no', '> win', 'reset', 'shopping', '> zzzz', '~']) {
    await field(page).fill(q);
    expect(await serious(page), q).toEqual([]);
  }
  expect(outside).toEqual([]);
  expect(csp).toEqual([]);
});
