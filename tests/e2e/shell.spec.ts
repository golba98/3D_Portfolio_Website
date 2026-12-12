import { expect, test, type Page } from '@playwright/test';

const phoneShell = (page: Page) => page.locator('[data-phone-shell]');
const activitiesButton = (page: Page) => page.getByRole('button', { name: 'Activities', exact: true });
const activities = (page: Page) => page.getByRole('dialog', { name: 'Activities' });

async function launch(page: Page, query: string) {
  await activitiesButton(page).click();
  const search = page.getByRole('searchbox', { name: 'Search apps, projects and files' });
  await search.fill(query);
  await search.press('Enter');
}

test.describe('desktop', () => {
  test('search opens the app it names, and Back after closing a window steps past it', async ({ page }) => {
    await page.goto('/#/desktop');
    await launch(page, 'about');
    await expect(page).toHaveURL(/#\/desktop\/about$/);
    await launch(page, 'terminal');
    await expect(page).toHaveURL(/#\/desktop\/terminal$/);
    await page.getByRole('button', { name: 'Close Terminal', exact: true }).click();
    await expect(page).toHaveURL(/#\/desktop\/about$/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/desktop$/);
    await page.goForward();
    await expect(page).toHaveURL(/#\/desktop\/about$/);
    await expect(page.getByRole('region', { name: 'About', exact: true })).toBeVisible();
  });

  test('Super opens Activities on its own, but not as part of a click', async ({ page }) => {
    await page.goto('/#/desktop');
    await expect(activitiesButton(page)).toBeVisible();
    await page.keyboard.down('Meta');
    await page.mouse.click(720, 500);
    await page.keyboard.up('Meta');
    await expect(activities(page)).toHaveCount(0);
    await page.keyboard.press('Meta');
    await expect(activities(page)).toBeVisible();
  });

  test('Activities opens above a fullscreen window', async ({ page }) => {
    await page.goto('/#/desktop/about');
    await expect(page.getByRole('region', { name: 'About', exact: true })).toBeFocused();
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Fullscreen', exact: true }).click();
    await page.keyboard.press('/');
    // A click's hit test fails if the fullscreen window still covers the field.
    await page
      .getByRole('searchbox', { name: 'Search apps, projects and files' })
      .click({ trial: true, timeout: 5_000 });
  });
});

test.describe('phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('Home steps back to the home screen, so Back does not reopen the app', async ({ page }) => {
    await page.goto('/#/desktop');
    await page.getByRole('button', { name: 'About', exact: true }).first().click();
    await expect(page).toHaveURL(/#\/desktop\/about$/);
    const entries = await page.evaluate(() => history.length);
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await expect(page).toHaveURL(/#\/desktop$/);
    expect(await page.evaluate(() => history.length)).toBe(entries);
    await page.goForward();
    await expect(page).toHaveURL(/#\/desktop\/about$/);
  });

  test('the switcher opens on the newest app, and one Escape only closes it', async ({ page }) => {
    await page.goto('/#/desktop/about');
    await page.goto('/#/desktop/terminal');
    await page.getByRole('button', { name: 'Show open apps', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Switch to Terminal', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Open apps' })).toHaveCount(0);
    await expect(page).toHaveURL(/#\/desktop\/terminal$/);
  });

  test('one Escape closes Control Centre and leaves the app open', async ({ page }) => {
    await page.goto('/#/desktop/about');
    await page.getByRole('button', { name: /^Control Centre/ }).click();
    await expect(page.getByRole('dialog', { name: 'Control Centre' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Control Centre' })).toHaveCount(0);
    await expect(page).toHaveURL(/#\/desktop\/about$/);
  });

  test('Escape in the Terminal prompt leaves the prompt first, then the app', async ({ page }) => {
    await page.goto('/#/desktop/terminal');
    const prompt = page.getByRole('textbox', { name: /^Command input/ });
    await prompt.focus();
    await page.keyboard.press('Escape');
    await expect(prompt).not.toBeFocused();
    await expect(page).toHaveURL(/#\/desktop\/terminal$/);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/desktop$/);
  });
});

test.describe('touch screens', () => {
  test('a tablet keeps the desktop when its keyboard shrinks the page; a phone on its side is a phone', async ({
    browser,
  }) => {
    const tablet = await browser.newContext({
      hasTouch: true,
      viewport: { width: 1280, height: 450 },
      screen: { width: 1280, height: 800 },
    });
    const page = await tablet.newPage();
    await page.goto('/#/desktop');
    await expect(activitiesButton(page)).toBeVisible();
    await expect(phoneShell(page)).toHaveCount(0);
    await tablet.close();

    const phone = await browser.newContext({
      hasTouch: true,
      viewport: { width: 844, height: 390 },
      screen: { width: 844, height: 390 },
    });
    const sideways = await phone.newPage();
    await sideways.goto('/#/desktop');
    await expect(phoneShell(sideways)).toHaveCount(1);
    await phone.close();
  });

  test('turning a tablet round keeps its shell and the apps open in it', async ({ browser }) => {
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 744, height: 1133 } });
    const page = await context.newPage();
    await page.goto('/#/desktop/terminal');
    await expect(phoneShell(page)).toHaveCount(1);
    const prompt = page.getByRole('textbox', { name: /^Command input/ });
    await prompt.fill('neofetch');
    await page.setViewportSize({ width: 1133, height: 744 });
    await expect(phoneShell(page)).toHaveCount(1);
    await expect(prompt).toHaveValue('neofetch');
    await context.close();
  });
});
