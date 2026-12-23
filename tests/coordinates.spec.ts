import { test, expect, type Page } from '@playwright/test';
import { area, compass, explore } from '../src/lib/copy';
import { drinkDatabase } from '../src/lib/drinks/data';
import { insideArea } from '../src/lib/map/area';

const profile = { x: 4, y: -2, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
const seed = (p: typeof profile) => localStorage.setItem('user_profile', JSON.stringify(p));

const card = (page: Page) => page.locator('.map-card');
const circle = (page: Page) => page.getByTestId('map-circle');
const control = (page: Page) => page.getByTestId('map-area');

test('Coordinates: a coordinate and a distance circle the map, and the list is what is inside, best for you first', async ({ page }) => {
  await page.addInitScript(seed, profile);
  await page.goto('/?q=');
  await expect(card(page).getByRole('heading', { name: compass.wheelhouseTitle })).toBeVisible();
  await expect(circle(page)).toHaveCount(0);
  await control(page).getByRole('button', { name: new RegExp(area.anywhere) }).click();
  await expect(circle(page)).toHaveCount(1);

  for (const [label, value] of [[area.x, '-6'], [area.y, '-4'], [area.distance, '2']] as const) {
    await control(page).getByRole('slider', { name: label }).fill(value);
  }
  await expect(circle(page)).toHaveAttribute('cx', '-6');
  await expect(circle(page)).toHaveAttribute('cy', '4');
  await expect(circle(page)).toHaveAttribute('r', '2');
  await expect(page).toHaveURL(/near=-6(,|%2C)-4(,|%2C)2/);
  await expect(card(page).getByRole('heading', { name: area.title })).toBeVisible();
  await expect(card(page).getByRole('heading', { name: compass.wheelhouseTitle })).toHaveCount(0);

  const inside = insideArea(drinkDatabase, { x: -6, y: -4, distance: 2 }, true);
  const rows = card(page).locator('ol > li');
  await expect(rows).toHaveCount(inside.length);
  await expect(card(page).getByText(area.order(true, 1, 1))).toBeVisible();
  await expect(page.locator('.map-region [data-map-control]')).toHaveCount(inside.length);

  // A reload has it still, and clearing it brings back the whole map.
  await page.reload();
  await expect(rows).toHaveCount(inside.length);
  await control(page).getByRole('button', { expanded: false }).click();
  await control(page).getByRole('button', { name: area.clear }).click();
  await expect(circle(page)).toHaveCount(0);
  await expect(card(page).getByRole('heading', { name: compass.wheelhouseTitle })).toBeVisible();
  await expect(page).not.toHaveURL(/near=/);
});

test('Coordinates: on a bar’s menu they narrow the rows and the pins together, still in order of taste', async ({ page }) => {
  await page.addInitScript(seed, profile);
  await page.goto('/?venue=174rich.test');
  const rows = page.getByTestId('menu-list').locator('> li');
  const pins = page.locator('.map-region [data-map-control]');
  await expect(rows.first()).toBeVisible();
  const all = await rows.count();
  await page.goto('/?venue=174rich.test&near=-5,-4,4');
  await expect(circle(page)).toHaveCount(1);
  await expect(card(page)).not.toContainText(area.menuNote);
  await expect(card(page).getByText(compass.atMenu.bestMatch)).toBeVisible();
  await expect.poll(() => rows.count()).toBeLessThan(all);
  expect(await rows.count()).toBeGreaterThan(0);
  await expect(pins).toHaveCount(await rows.count());
});

test('Coordinates: with no taste yet they still find drinks', async ({ page }) => {
  await page.goto('/?near=5,-5,3');
  await expect(card(page).getByRole('heading', { name: area.title })).toBeVisible();
  await expect(card(page).locator('ol > li').first()).toBeVisible();
  await expect(card(page).getByText(/^Nearest /)).toBeVisible();
  await expect(card(page).getByRole('link', { name: compass.findYours })).toBeVisible();
});

test('Coordinates: one drink has its own, which can’t be changed, and the way back returns to the circle', async ({ page }) => {
  await page.addInitScript(seed, profile);
  await page.goto('/?q=&near=-6,-4,3');
  await card(page).locator('ol > li button').first().click();
  await expect(card(page).locator('dl').first()).toContainText('·');
  await expect(control(page)).toHaveCount(0);
  await expect(circle(page)).toHaveCount(1);
  await card(page).getByRole('button', { name: new RegExp(explore.backToStart) }).click();
  await expect(card(page).getByRole('heading', { name: area.title })).toBeVisible();
});

test('One order: the way out, the title, its line, then the search and the coordinates, then the list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(seed, profile);
  await page.goto('/?venue=174rich.test');
  await expect(page.getByTestId('menu-list')).toBeVisible();
  const top = async (selector: string) => (await card(page).locator(selector).first().boundingBox())!.y;
  const tops = [await top('[data-way-out]'), await top('h1'), await top('h1 + p'), await top('#map-search'), await top('[data-testid=map-area]'), await top('[data-testid=menu-list]')];
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
});
