import { expect, test } from '@playwright/test';
import { profile } from '../../src/data/profile';
import { projects } from '../../src/data/projects';

const installProject = projects.find((project) => project.npm)!;

for (const action of [
  { app: 'contact', button: 'Copy email address', text: profile.email },
  {
    app: 'projects',
    button: 'Copy install command',
    text: installProject.npm!.install,
    projectTitle: installProject.title,
  },
]) {
  test(`${action.button}: repeated copies keep the toast until the latest timeout`, async ({ page }) => {
    await page.addInitScript(() => {
      let copiedText = '';
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text: string) => {
            copiedText = text;
          },
          readText: async () => copiedText,
        },
      });
    });

    await page.goto(`/#/desktop/${action.app}`);
    if (action.projectTitle) {
      await page.getByRole('link', { name: `Explore ${action.projectTitle}`, exact: true }).click();
    }
    const button = page.getByRole('button', { name: action.button });
    await expect(button).toBeVisible();
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));

    // A desktop window confirms with a toast, which stays until the latest copy's timeout.
    const toast = page.getByRole('status').filter({ hasText: 'Copied to clipboard' });
    await button.click();
    await expect(toast).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(action.text);

    const dismiss = page.getByRole('button', { name: 'Dismiss' });
    await page.clock.runFor(1200);
    await button.click();
    await page.clock.runFor(3000);
    await expect(toast).toBeVisible();
    await expect(dismiss).toHaveCount(1);
    // Past the latest timeout no toast is left live (the leaving ones are hidden while they slide away).
    await page.clock.runFor(1500);
    await expect(dismiss).toHaveCount(0);
  });
}
