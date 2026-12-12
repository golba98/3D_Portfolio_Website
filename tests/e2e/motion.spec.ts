import { expect, test, type Page } from '@playwright/test';

interface Sample {
  t: number;
  /** Layout geometry: left, top, width, height as computed, unaffected by transforms. */
  layout: string;
  transform: string;
  opacity: number;
  rect: { x: number; y: number; width: number; height: number };
}

type Rect = Sample['rect'];

const about = (page: Page) => page.getByRole('region', { name: 'About', exact: true });
const ABOUT = 'section[aria-label="About"]';

/** Samples the About window every frame while `act` runs and for `ms` after it. */
async function record(page: Page, act: () => Promise<unknown>, ms = 900): Promise<Sample[]> {
  await page.evaluate((selector) => {
    const element = document.querySelector<HTMLElement>(selector)!;
    const samples: Sample[] = [];
    const start = performance.now();
    const run = { samples, stop: false };
    (window as unknown as { __motion: typeof run }).__motion = run;
    const tick = () => {
      if (run.stop) return;
      const style = getComputedStyle(element);
      const { x, y, width, height } = element.getBoundingClientRect();
      samples.push({
        t: performance.now() - start,
        layout: [style.left, style.top, style.width, style.height].join(' '),
        transform: style.transform,
        opacity: Number(style.opacity),
        rect: { x, y, width, height },
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, ABOUT);
  await act();
  await page.waitForTimeout(ms);
  return page.evaluate(() => {
    const run = (window as unknown as { __motion: { samples: Sample[]; stop: boolean } }).__motion;
    run.stop = true;
    return run.samples;
  });
}

const distinct = (samples: Sample[], key: 'layout' | 'transform') => new Set(samples.map((s) => s[key])).size;
const centre = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const near = (a: Rect, b: Rect, within: number) =>
  Math.abs(a.x - b.x) <= within &&
  Math.abs(a.y - b.y) <= within &&
  Math.abs(a.width - b.width) <= within &&
  Math.abs(a.height - b.height) <= within;
const last = (samples: Sample[]) => samples[samples.length - 1]!;

/** Fastest the window's box moved, in px per ms. */
const peakSpeed = (samples: Sample[]) => {
  let peak = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const [a, b] = [samples[i - 1]!, samples[i]!];
    const travel = Math.max(
      Math.abs(b.rect.x - a.rect.x),
      Math.abs(b.rect.y - a.rect.y),
      Math.abs(b.rect.width - a.rect.width),
      Math.abs(b.rect.height - a.rect.height),
    );
    peak = Math.max(peak, travel / Math.max(b.t - a.t, 1));
  }
  return peak;
};

async function windowMenu(page: Page, item: string) {
  await about(page).focus();
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

async function openAbout(page: Page) {
  await page.goto('/#/desktop/about');
  await expect(about(page)).toBeFocused();
  // Let the opening flight finish.
  await expect.poll(() => about(page).evaluate((el) => getComputedStyle(el).transform)).toBe('none');
}

test.describe('window motion', () => {
  test('maximise, tile and restore animate a transform; the layout changes once', async ({ page }) => {
    await openAbout(page);
    const start = await about(page).boundingBox();

    const maximise = await record(page, () => page.getByRole('button', { name: /^Maximise About/ }).click());
    expect(distinct(maximise, 'layout')).toBeLessThanOrEqual(2);
    expect(distinct(maximise, 'transform')).toBeGreaterThan(3);
    expect(last(maximise).transform).toBe('none');
    expect(last(maximise).rect.width).toBeGreaterThan(start!.width);

    const tile = await record(page, () => windowMenu(page, 'Tile Left'));
    expect(distinct(tile, 'layout')).toBeLessThanOrEqual(2);
    expect(distinct(tile, 'transform')).toBeGreaterThan(3);
    expect(last(tile).transform).toBe('none');
    expect(last(tile).rect.x).toBe(0);

    const restore = await record(page, () => windowMenu(page, 'Restore'));
    expect(distinct(restore, 'layout')).toBeLessThanOrEqual(2);
    expect(last(restore).transform).toBe('none');
    expect(near(last(restore).rect, start!, 1)).toBe(true);
  });

  test('a move interrupted half way turns round without jumping', async ({ page }) => {
    await openAbout(page);
    const start = await about(page).boundingBox();
    const plain = await record(page, () => page.getByRole('button', { name: /^Maximise About/ }).click());
    await windowMenu(page, 'Restore');
    await expect.poll(() => about(page).evaluate((el) => getComputedStyle(el).transform)).toBe('none');

    const interrupted = await record(page, async () => {
      await page.getByRole('button', { name: /^Maximise About/ }).click();
      await page.waitForTimeout(110);
      // Mid-flight the button is still moving, so press it without waiting for it to settle.
      await page.getByRole('button', { name: /^Restore About/ }).dispatchEvent('click');
    });
    expect(peakSpeed(interrupted)).toBeLessThanOrEqual(peakSpeed(plain) * 1.5);
    expect(last(interrupted).transform).toBe('none');
    expect(near(last(interrupted).rect, start!, 1)).toBe(true);
  });

  test('minimise flies to the dock icon, and the window comes back from it', async ({ page }) => {
    await openAbout(page);
    const start = await about(page).boundingBox();
    const icon = (await page.locator('[data-launch-app="about"] img').boundingBox())!;

    const minimise = await record(page, () => page.locator('[data-launch-app="about"]').click());
    expect(distinct(minimise, 'layout')).toBe(1);
    const end = last(minimise);
    expect(end.opacity).toBe(0);
    const { x, y } = centre(end.rect);
    expect(Math.abs(x - centre(icon).x)).toBeLessThan(icon.width / 2);
    expect(Math.abs(y - centre(icon).y)).toBeLessThan(icon.height);
    expect(end.rect.width).toBeLessThan(start!.width / 4);

    const restore = await record(page, () => page.locator('[data-launch-app="about"]').click());
    const first = restore.find((s) => s.opacity > 0)!;
    expect(first.rect.width).toBeLessThan(start!.width / 2);
    expect(last(restore).opacity).toBe(1);
    expect(near(last(restore).rect, start!, 1)).toBe(true);
  });

  test('Activities moves the window into its slot and back', async ({ page }) => {
    await openAbout(page);
    const start = await about(page).boundingBox();

    const open = await record(page, () => page.getByRole('button', { name: 'Activities', exact: true }).click());
    expect(distinct(open, 'layout')).toBe(1);
    const thumb = (await page
      .getByRole('region', { name: 'Open windows' })
      .getByRole('button', { name: /About/ })
      .locator('span')
      .first()
      .boundingBox())!;
    const inSlot = last(open).rect;
    expect(near(inSlot, thumb, 2)).toBe(true);

    const close = await record(page, () => page.keyboard.press('Escape'));
    expect(distinct(close, 'layout')).toBe(1);
    expect(last(close).transform).toBe('none');
    expect(near(last(close).rect, start!, 1)).toBe(true);
  });

  test('launching from the dock grows the window out of the icon and bounces the icon', async ({ page }) => {
    await page.goto('/#/desktop');
    const icon = page.locator('[data-launch-app="about"] img');
    await expect(icon).toBeVisible();
    await page.locator('[data-launch-app="about"]').click();
    await expect(about(page)).toBeVisible();
    expect(await icon.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
  });
});

test.describe('reduced motion', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  test('windows change place at once and minimise by fading', async ({ page }) => {
    await page.goto('/#/desktop/about');
    await expect(about(page)).toBeFocused();
    await page.waitForTimeout(300);

    const maximise = await record(page, () => page.getByRole('button', { name: /^Maximise About/ }).click(), 400);
    expect(distinct(maximise, 'transform')).toBe(1);
    expect(last(maximise).transform).toBe('none');

    // The maximised window has hidden the dock, so minimise from the window menu.
    const minimise = await record(page, () => windowMenu(page, 'Minimise'), 400);
    expect(distinct(minimise, 'transform')).toBe(1);
    expect(last(minimise).opacity).toBe(0);
    const fading = minimise.findIndex((s) => s.opacity < 1);
    const gone = minimise.findIndex((s) => s.opacity === 0);
    expect(minimise[gone]!.t - minimise[fading - 1]!.t).toBeLessThan(250);
  });
});
