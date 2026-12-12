import { expect, test, type Page } from '@playwright/test';

const shell = (page: Page) => page.locator('[data-desktop-scheme]');
const token = (page: Page, name: string) =>
  shell(page).evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop).trim(), name);
const activities = (page: Page) => page.getByRole('button', { name: 'Activities', exact: true });
const clock = (page: Page) => page.locator('header').getByRole('button', { name: /\d\d:\d\d/ });

async function openQuickSettings(page: Page) {
  await page.getByRole('button', { name: 'System menu' }).click();
  const panel = page.getByRole('dialog', { name: 'Quick Settings' });
  await expect(panel).toBeVisible();
  return panel;
}

async function lock(page: Page) {
  const panel = await openQuickSettings(page);
  await panel.getByRole('button', { name: 'Lock', exact: true }).click();
  const screen = page.getByRole('dialog', { name: 'Lock screen' });
  await expect(screen).toBeVisible();
  return screen;
}

test('Dark Style switches the desktop to the light style and is remembered', async ({ page }) => {
  await page.goto('/#/desktop/about');
  await expect(shell(page)).toHaveAttribute('data-desktop-scheme', 'dark');
  const panel = await openQuickSettings(page);
  const darkStyle = panel.getByRole('button', { name: /^Dark Style/ });
  await expect(darkStyle).toHaveAttribute('aria-pressed', 'true');
  await darkStyle.click();
  await expect(shell(page)).toHaveAttribute('data-desktop-scheme', 'light');
  await expect(darkStyle).toHaveAttribute('aria-pressed', 'false');
  expect(await token(page, '--desk-window')).toBe('#fafafb');
  // My black top bar stays black in the light style.
  await expect(page.locator('header[data-black="true"]')).toHaveCSS('background-color', 'rgb(0, 0, 0)');

  await page.reload();
  await expect(shell(page)).toHaveAttribute('data-desktop-scheme', 'light');
  expect(await page.evaluate(() => localStorage.getItem('desktop-color-scheme'))).toBe('light');
  await (await openQuickSettings(page)).getByRole('button', { name: /^Dark Style/ }).click();
  await expect(shell(page)).toHaveAttribute('data-desktop-scheme', 'dark');
});

test('Activities searches apps, projects and files', async ({ page }) => {
  await page.goto('/#/desktop');
  await activities(page).click();
  const overview = page.getByRole('dialog', { name: 'Activities' });
  const search = overview.getByRole('searchbox', { name: 'Search apps, projects and files' });
  await expect(search).toBeFocused();

  await search.fill('term');
  await expect(
    overview.getByRole('region', { name: 'App results' }).getByRole('button', { name: /^Terminal/ }),
  ).toBeVisible();
  await search.fill('syncro');
  await expect(
    overview.getByRole('region', { name: 'Project results' }).getByRole('button', { name: /^SyncroEdit/ }),
  ).toBeVisible();
  await search.fill('education');
  const file = overview.getByRole('region', { name: 'File results' }).getByRole('button', { name: /^education\.txt/ });
  await expect(file).toBeVisible();
  await file.click();
  await expect(overview).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Preview of education.txt' })).toBeVisible();

  // Escape clears the search first, then closes Activities.
  await activities(page).click();
  await search.fill('nothing-matches-this');
  await expect(overview.getByRole('status')).toContainText('No results');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await search.press('Escape');
  await expect(overview).toHaveCount(0);
});

test('Quick Settings tiles, sliders and Do Not Disturb', async ({ page }) => {
  await page.goto('/#/desktop');
  const panel = await openQuickSettings(page);
  const wifi = panel.getByRole('button', { name: /^Wi-Fi/ });
  await expect(wifi).toHaveAttribute('aria-pressed', 'false');
  await wifi.click();
  await expect(wifi).toHaveAttribute('aria-pressed', 'true');

  const volume = panel.getByRole('slider', { name: 'Volume' });
  await volume.focus();
  await page.keyboard.press('Home');
  await expect(volume).toHaveValue('0');
  await expect(panel.getByRole('button', { name: 'Unmute' })).toBeVisible();
  await page.keyboard.press('End');
  await expect(volume).toHaveValue('100');

  const brightness = panel.getByRole('slider', { name: 'Screen brightness' });
  await brightness.focus();
  await page.keyboard.press('PageDown');
  await expect(page.locator('[style*="--dim"]')).toBeAttached();

  await panel.getByRole('button', { name: /^Night Light/ }).click();
  await expect(page.locator('[data-night-light]')).toBeAttached();

  await panel.getByRole('button', { name: /^Do Not Disturb/ }).click();
  await expect(page.getByRole('img', { name: 'Do Not Disturb is on' })).toBeVisible();

  await panel.getByRole('button', { name: 'Power Off / Log Out' }).click();
  const power = panel.getByRole('menu', { name: 'Power Off' });
  await expect(power.getByRole('menuitem')).toHaveCount(2);

  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'System menu' })).toBeFocused();
});

test('the calendar opens on today and moves by keyboard', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 12, 10, 0));
  await page.goto('/#/desktop');
  await clock(page).click();
  const menu = page.getByRole('dialog', { name: 'Calendar and notifications' });
  await expect(menu.getByText('No Notifications')).toBeVisible();
  const today = menu.locator('[aria-current="date"]');
  await expect(today).toHaveText('12');
  await today.focus();
  await page.keyboard.press('ArrowRight');
  await expect(menu.getByRole('gridcell').getByRole('button', { name: /13/ }).first()).toBeFocused();
  await page.keyboard.press('PageDown');
  await expect(menu.getByText(/January/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(clock(page)).toBeFocused();
});

test('popovers trap focus until Escape returns it', async ({ page }) => {
  await page.goto('/#/desktop');
  for (const [open, name] of [
    [() => page.getByRole('button', { name: 'System menu' }).click(), 'Quick Settings'],
    [() => clock(page).click(), 'Calendar and notifications'],
  ] as const) {
    await open();
    const popover = page.getByRole('dialog', { name });
    await expect(popover).toBeVisible();
    for (const key of [...Array(24).fill('Tab'), ...Array(6).fill('Shift+Tab')]) {
      await page.keyboard.press(key);
      expect(await popover.evaluate((el) => el.contains(document.activeElement)), `${name}: ${key}`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
  }
});

test('every shell control is reachable by keyboard with a visible focus ring', async ({ page }) => {
  await page.goto('/#/desktop');
  await expect(page.getByRole('link', { name: 'View projects' })).toBeVisible();
  const stops: string[] = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      const ring = (style.outlineStyle !== 'none' && style.outlineWidth !== '0px') || style.boxShadow !== 'none';
      return {
        name: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '',
        ring,
        visible: el.matches(':focus-visible'),
      };
    });
    if (!stop || stops.includes(stop.name)) break;
    expect(stop.visible && stop.ring, `focus ring on ${stop.name}`).toBe(true);
    stops.push(stop.name);
  }
  expect(stops).toEqual(expect.arrayContaining(['Activities', 'Places', 'System menu', 'View projects']));
  expect(stops.some((name) => /\d\d:\d\d/.test(name))).toBe(true);

  // The dock is one tab stop; arrows move along it and Enter opens the app.
  const dock = page.getByRole('toolbar', { name: 'Favourites' });
  await dock.getByRole('button').first().focus();
  await page.keyboard.press('ArrowRight');
  const second = dock.getByRole('button').nth(1);
  await expect(second).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(second).toHaveAttribute('data-running', 'true');

  // Activities by keyboard: Super-like "/" opens it with the search focused.
  await page.keyboard.press('Escape');
  await activities(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('searchbox', { name: 'Search apps, projects and files' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Activities' })).toHaveCount(0);
});

test.describe('lock screen', () => {
  test('locks from Quick Settings and unlocks with any key', async ({ page }) => {
    await page.goto('/#/desktop');
    const screen = await lock(page);
    await expect(screen.getByText(/\d\d:\d\d/)).toBeVisible();
    await expect(page.locator('[inert]').first()).toBeAttached();
    await page.keyboard.press('a');
    await expect(screen).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'View projects' })).toBeFocused();
  });

  test('unlocks with a click', async ({ page }) => {
    await page.goto('/#/desktop');
    const screen = await lock(page);
    await page.mouse.click(400, 300);
    await expect(screen).toHaveCount(0);
  });

  test('unlocks with a swipe up on a touch screen', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, hasTouch: true });
    const page = await context.newPage();
    await page.goto('/#/desktop');
    const screen = await lock(page);
    await expect(screen.getByText(/to unlock/)).toBeAttached();
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 720, y }] });
    // A short, slow drag springs back.
    await touch('touchStart', 800);
    await touch('touchMove', 790);
    await page.waitForTimeout(60);
    await touch('touchMove', 770);
    await page.waitForTimeout(300);
    await touch('touchEnd', 770);
    await page.waitForTimeout(400);
    await expect(screen).toBeVisible();
    // A long one unlocks.
    await touch('touchStart', 800);
    for (let y = 770; y >= 380; y -= 30) await touch('touchMove', y);
    await touch('touchEnd', 380);
    await expect(screen).toHaveCount(0);
    await context.close();
  });

  test('keeps to a fade, with the hint at once, under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/desktop');
    const screen = await lock(page);
    const hint = screen.getByText(/to unlock/);
    await expect.poll(() => hint.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    await page.keyboard.press('Enter');
    await expect(screen).toHaveCount(0);
  });

  test('is the first thing the monitor shows when entering from the room', async ({ page }) => {
    test.setTimeout(process.env.CI ? 600_000 : 240_000);
    await page.goto('/');
    await page.getByRole('button', { name: 'Portfolio', exact: true }).click();
    await page.getByRole('button', { name: 'Enter monitor' }).click({ timeout: 120_000 });
    const screen = page.getByRole('dialog', { name: 'Lock screen' });
    await expect(screen).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('Enter');
    await expect(screen).toHaveCount(0);
    await expect(activities(page)).toBeVisible();
  });
});

test.describe('customisation flags', () => {
  test.skip(process.env.PORTFOLIO_PREVIEW === '1', '?stock only exists in development builds');

  test('my setup is the default', async ({ page }) => {
    await page.goto('/#/desktop/terminal');
    await expect(shell(page)).toHaveAttribute('data-wallpaper', 'mine');
    await expect(page.getByRole('navigation', { name: 'Dock' })).toBeAttached();
    await expect(page.locator('header[data-black="true"]')).toBeVisible();
    await expect(page.locator('[data-chrome="kitty"]').first()).toBeVisible();
    expect(await token(page, '--desk-accent')).toBe('#7bdff4');
    await expect(page.getByRole('button', { name: 'Maximise Terminal' })).toBeVisible();
  });

  test('?stock puts every flag back to stock GNOME', async ({ page }) => {
    await page.goto('/?stock#/desktop/terminal');
    await expect(shell(page)).toHaveAttribute('data-wallpaper', 'stock');
    await expect(page.getByRole('navigation', { name: 'Dock' })).toHaveCount(0);
    await expect(page.locator('header[data-black="false"]')).toBeVisible();
    await expect(page.locator('[data-chrome="kitty"]')).toHaveCount(0);
    expect(await token(page, '--desk-accent')).toBe('#81d0ff');
    await expect(page.getByRole('button', { name: 'Maximise Terminal' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Places' })).toHaveCount(0);
    // Without Dash to Dock the dash only shows in Activities.
    await activities(page).click();
    await expect(page.getByRole('navigation', { name: 'Dock' })).toBeVisible();
  });

  test('?stock=accent changes only that flag', async ({ page }) => {
    await page.goto('/?stock=accent#/desktop');
    expect(await token(page, '--desk-accent')).toBe('#81d0ff');
    await expect(page.getByRole('navigation', { name: 'Dock' })).toBeAttached();
    await expect(shell(page)).toHaveAttribute('data-wallpaper', 'mine');
  });
});
