import { expect, test } from '@playwright/test';

for (const mobile of [false, true]) {
  test(`project gallery filters, details and back navigation (${mobile ? 'phone' : 'Linux'})`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/desktop/projects');
    const catalog = page.getByRole('region', { name: 'Project library' });
    await expect(catalog.getByRole('status')).toHaveText('8 projects');
    await catalog.getByRole('button', { name: 'Systems', exact: true }).click();
    await expect(catalog.getByRole('status')).toHaveText('2 projects');
    await catalog.getByRole('searchbox').fill('C++23');
    await expect(catalog.getByRole('status')).toHaveText('1 project');
    await catalog.getByRole('link', { name: mobile ? 'HTTP Server' : 'Explore HTTP Server', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'HTTP Server', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'What you can do' }).getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('link', { name: 'Explore the code' })).toHaveAttribute(
      'href',
      'https://github.com/golba98/HTTP-Server',
    );
    await (mobile ? page.getByRole('region', { name: 'Projects', exact: true }) : page)
      .getByRole('button', { name: mobile ? 'Projects' : 'Back', exact: true })
      .click();
    await expect(catalog.getByRole('searchbox')).toHaveValue('C++23');
    await expect(catalog.getByRole('button', { name: 'Systems', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await catalog.getByRole('searchbox').fill('no-matching-project');
    await expect(catalog.getByRole('status')).toHaveText('0 projects');
    await catalog.getByRole('button', { name: 'Clear filters' }).click();
    await expect(catalog.getByRole('status')).toHaveText('8 projects');
    await page.screenshot({ path: `.private/interface-review/verified-gallery-${mobile ? 'phone' : 'desktop'}.png` });
    if (mobile) {
      await page.setViewportSize({ width: 320, height: 568 });
      const bounds = await catalog.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }
  });

  test(`system search opens and reopens the exact project (${mobile ? 'phone' : 'Linux'})`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/desktop');
    const launchSearch = async () => {
      if (mobile) await page.getByRole('button', { name: 'Search', exact: true }).click();
      else await page.getByRole('button', { name: 'Activities', exact: true }).click();
    };
    const searchName = mobile ? 'Search apps and projects' : 'Search apps, projects and files';
    for (let attempt = 0; attempt < 2; attempt++) {
      await launchSearch();
      const search = page.getByRole('searchbox', { name: searchName });
      await search.fill('SyncroEdit');
      await expect(
        page.getByRole('region', { name: 'Project results' }).getByRole('button', { name: /^SyncroEdit/ }),
      ).toBeVisible();
      await page.screenshot({ path: `.private/interface-review/search-${mobile ? 'phone' : 'desktop'}.png` });
      await search.press('Enter');
      await expect(page.getByRole('heading', { name: 'SyncroEdit', exact: true })).toBeVisible();
      await (mobile ? page.getByRole('region', { name: 'Projects', exact: true }) : page)
        .getByRole('button', { name: mobile ? 'Projects' : 'Back', exact: true })
        .click();
      await expect(page.getByRole('heading', { name: 'Project library' })).toBeVisible();
      if (mobile) await page.getByRole('button', { name: 'Home', exact: true }).click();
    }
    await launchSearch();
    const search = page.getByRole('searchbox', { name: searchName });
    await search.fill('no-matching-project');
    await expect(
      page.getByRole('dialog', { name: mobile ? 'Search' : 'Activities', exact: true }).getByRole('status'),
    ).toContainText(mobile ? 'No apps or projects' : 'No results');
    // On the desktop the first Escape clears the search, as GNOME's does.
    if (!mobile) await search.press('Escape');
    await search.press('Escape');
    await expect(page.getByRole('dialog', { name: mobile ? 'Search' : 'Activities', exact: true })).toHaveCount(0);
    if (!mobile) {
      await page
        .getByRole('navigation', { name: 'Views' })
        .locator('xpath=ancestor::header')
        .click({ button: 'right', position: { x: 60, y: 20 } });
      await page.getByRole('menuitem', { name: /^Minimise/ }).click();
      await expect(page.getByRole('heading', { name: 'Project library' })).not.toBeVisible();
      await page.keyboard.press('/');
      const running = page.getByRole('region', { name: 'Open windows' });
      await expect(running.getByRole('button', { name: /^Projects/ })).toContainText('Minimized');
      await running.getByRole('button', { name: /^Projects/ }).click();
      await expect(page.getByRole('heading', { name: 'Project library' })).toBeVisible();
    }
  });
}

for (const phone of [false, true]) {
  test(`closing project search returns keyboard focus to the launcher (${phone ? 'phone' : 'desktop'})`, async ({
    page,
  }) => {
    if (phone) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/desktop');
    const launcher = page.getByRole('button', { name: phone ? 'Search' : 'Activities', exact: true });
    await launcher.focus();
    await launcher.press('Enter');
    await expect(page.getByRole('searchbox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();
  });
}
