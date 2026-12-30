import { test, expect } from '@playwright/test';
import { appPath } from './app-path';

/**
 * One kind of page (docs/design-system.md): every page a person visits is the
 * map and its card (`MapScreen`), or the card alone for settings and forms, the app bar at the top. Before, the
 * header took each page's content width and sat somewhere different on nearly
 * every route, and footers were pasted per page and missing from three; then
 * there were two templates with the bar in two places. These hold it to one.
 */
const routes = ['/', '/drinks/20th-century', '/?region=deep', '/bars', '/mcp', '/sign-in', appPath];
/** Settings and forms: the card with no map (`PlainPage`). */
const plain = ['/mcp', '/sign-in'];

test('Layout: every page is the map and its card, or the card alone, with the app bar in the same place', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let reference: { x: number; y: number; width: number } | null = null;
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator('.map-card'), route).toBeVisible();
    await expect(page.locator('.map-plane'), route).toHaveCount(plain.includes(route) ? 0 : 1);
    const box = await page.locator('.map-top-bar').first().boundingBox();
    expect(box, `no app bar on ${route}`).not.toBeNull();
    const { x, y, width } = box!;
    reference ??= { x, y, width };
    expect({ x, y, width }, `the app bar moved on ${route}`).toEqual(reference);
  }
  // The address nobody visits on purpose is the same page.
  expect((await page.goto('/nowhere'))?.status()).toBe(404);
  await expect(page.locator('.map-plane').first()).toBeVisible();
});

test('Layout: one main landmark on every route, and one site footer on every route but the app screens', async ({ page }) => {
  // The map is the app and has no footer.
  const appScreens = [appPath, '/?region=deep'];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator('main'), route).toHaveCount(1);
    await expect(page.locator('footer'), route).toHaveCount(appScreens.includes(route) ? 0 : 1);
    // The sign-in page is where the one link goes, so it has none.
    await expect(page.getByRole('navigation', { name: 'Main navigation' }), route).toHaveCount(route === '/sign-in' ? 0 : 1);
  }
});

test('Layout: a page with little on it has its footer at the bottom of the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1400 });
  // Not found is on the map, and says little.
  await page.goto('/nowhere');
  const [card, footer] = [(await page.locator('.map-card').boundingBox())!, (await page.locator('footer').boundingBox())!];
  const text = (await page.locator('.map-card h1').first().boundingBox())!;
  expect(footer.y - text.y).toBeGreaterThan(500);
  expect(card.y + card.height - (footer.y + footer.height)).toBeLessThan(120);
});

test('the map is the full width of an upright phone, on every page and however short the screen', async ({ page }) => {
  // A tall phone, one with the browser's bars out, and the smallest with them out.
  for (const [width, height] of [[390, 844], [390, 664], [375, 553]]) {
    await page.setViewportSize({ width, height });
    for (const path of ['/', '/?type=wine', '/?drink=negroni', '/?venue=174rich.test', '/drinks/negroni', '/p/deep.test', '/questions']) {
      await page.goto(path);
      const map = (await page.locator('.map-plane').first().boundingBox())!;
      expect([map.x, map.width], `${path} at ${width}×${height}`).toEqual([0, width]);
    }
  }
});

test('a title is whole above the button on the first screen of the smallest phones', async ({ page }) => {
  for (const [width, height] of [[375, 553], [360, 560]]) {
    await page.setViewportSize({ width, height });
    for (const path of ['/', '/bars', '/?known=1', '/?drink=negroni', '/?venue=174rich.test', '/p/deep.test']) {
      await page.goto(path);
      const title = (await page.locator('.map-card h1').first().boundingBox())!;
      // The front door has no button: its title is whole above the edge of the screen.
      const edge = path === '/' ? height : (await page.locator('.map-card .card-foot').first().boundingBox())!.y;
      expect(title.y + title.height, `${path} at ${width}×${height}`).toBeLessThanOrEqual(edge);
    }
  }
});
