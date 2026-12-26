import { test, expect, type Page } from '@playwright/test';
import { appPath, openSearch } from './app-path';
import { compass, known, moved, recollection } from '../src/lib/copy';

/** A drink opened as a brand (`brand=`): the card, the address and what one tap keeps all say whose it is. */

const profile = { x: 4, y: 3, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
const whiteClaw = { name: 'White Claw', slug: 'hard-seltzer', producer: { name: 'White Claw', domain: 'whiteclaw.com' } };
const kept = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]').map((r: { drink: object }) => r.drink), key);
const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

test.beforeEach(({ page }) => page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile));

test('found by its brand, it opens as that brand, through a reload and Back, and one tap keeps it', async ({ page }) => {
  await page.goto(appPath);
  await expect(page.getByTestId('home-list')).toBeVisible();
  await (await openSearch(page)).fill('white claw');
  await page.locator('[data-result]').first().click();
  await expect(title(page, 'White Claw')).toBeVisible();
  await expect(page).toHaveURL(/[?&]drink=hard-seltzer&brand=white-claw$/);

  await page.reload();
  await expect(title(page, 'White Claw')).toBeVisible();
  // Another drink from its card is not that brand's; Back is the brand again.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByRole('button', { name: /^Gin Rickey/ }).last().click();
  await expect(page).not.toHaveURL(/brand=/);
  await page.goBack();
  await expect(title(page, 'White Claw')).toBeVisible();

  const rating = page.getByTestId('drink-rating');
  await rating.getByRole('radio', { name: /^7:/ }).click();
  await expect(rating.getByRole('status')).toContainText(recollection.noted);
  expect(await kept(page, 'guest_recollections')).toEqual([whiteClaw]);

  await rating.getByRole('button', { name: recollection.sources.pour }).click();
  await rating.getByRole('radio', { name: /^8:/ }).click();
  await expect(page.getByRole('button', { name: moved.back })).toBeVisible();
  expect(await kept(page, 'guest_pours')).toEqual([whiteClaw]);
  // Done is back on the brand's card.
  await page.getByRole('button', { name: moved.back }).click();
  await expect(title(page, 'White Claw')).toBeVisible();
});

test('the server draws the brand, and a made-up one is only the drink', async ({ request }) => {
  const heading = async (brand: string) => /<h1[^>]*>(.*?)<\/h1>/s.exec(await (await request.get(`/?drink=hard-seltzer&brand=${brand}`)).text())?.[1].replace(/<[^>]*>/g, '');
  expect(await heading('white-claw')).toBe('White Claw');
  expect(await heading('best-seltzer-ever')).toBe('Hard Seltzer');
});

test('a brand on a bar’s menu is picked and rated as printed', async ({ page }) => {
  await page.goto('/?menu=1&bar=Attaboy&item=White%20Claw&item=Guinness');
  const row = page.getByTestId('menu-list').getByRole('button', { name: /White Claw/ }).first();
  await row.click();
  await page.getByRole('button', { name: compass.atMenu.pick('White Claw') }).click();
  await expect(page.getByText(compass.atMenu.having)).toBeVisible();
  await page.getByRole('button', { name: compass.atMenu.rate('White Claw') }).click();
  await page.getByRole('radio', { name: /^8:/ }).click();
  await page.getByRole('button', { name: 'Log it' }).click();
  await expect(page.getByRole('button', { name: moved.back })).toBeVisible();
  expect(await kept(page, 'guest_pours')).toEqual([whiteClaw]);
});

test('two brands of one kind are two lines on a menu, and the one opened is the one rated', async ({ page }) => {
  await page.goto('/?menu=1&bar=Attaboy&item=White%20Claw&item=Truly&item=Guinness');
  const list = page.getByTestId('menu-list');
  await expect(list.getByRole('button', { name: /White Claw/ })).toBeVisible();
  await list.getByRole('button', { name: /Truly/ }).click();
  await expect(list.getByRole('button', { name: compass.atMenu.aboutBrand('Truly') })).toBeVisible();
  await page.getByRole('button', { name: compass.atMenu.pick('Truly') }).click();
  await expect(list.locator('li', { hasText: 'Truly' })).toContainText(compass.atMenu.having);
  await expect(list.locator('li', { hasText: 'White Claw' })).not.toContainText(compass.atMenu.having);
  await page.getByRole('button', { name: compass.atMenu.rate('Truly') }).click();
  await page.getByRole('radio', { name: /^8:/ }).click();
  await page.getByRole('button', { name: 'Log it' }).click();
  await page.getByRole('button', { name: moved.back }).click();
  // Back on the menu, the score is Truly's alone.
  await expect(list.getByRole('button', { name: /Truly · 8/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /White Claw · 8/ })).toHaveCount(0);
  expect(await kept(page, 'guest_pours')).toEqual([{ name: 'Truly', slug: 'hard-seltzer', producer: { name: 'Truly', domain: 'trulyhardseltzer.com' } }]);
});

test('a brand found in Drinks you already know is listed and kept as that brand', async ({ page }) => {
  await page.goto('/?known=1');
  const card = page.getByTestId('known-drinks');
  await expect(card.getByRole('listitem').first()).toBeVisible();
  const find = async (brand: string) => {
    await (await openSearch(page)).fill(brand);
    await page.locator('[data-result]').first().click();
  };
  await find('truly');
  await card.getByRole('radio', { name: /^3:/ }).click();
  // Another maker's takes the row, without the score that was not for it.
  await find('white claw');
  await expect(card.getByRole('button', { name: /Truly/ })).toHaveCount(0);
  await expect(card.getByRole('button', { name: known.save(1) })).toHaveCount(0);
  await card.getByRole('radio', { name: /^7:/ }).click();
  await card.getByRole('button', { name: known.save(1) }).click();
  await expect(card).toHaveCount(0);
  expect(await kept(page, 'guest_recollections')).toEqual([whiteClaw]);
});

test('two wines of one style are two lines on a menu, picked and kept as printed', async ({ page }) => {
  await page.goto('/?menu=1&bar=Attaboy&item=Lambrusco%20di%20Sorbara&item=Lambrusco%20Grasparossa');
  const list = page.getByTestId('menu-list');
  await expect(list.getByRole('button', { name: /Lambrusco di Sorbara/ })).toBeVisible();
  await list.getByRole('button', { name: /Lambrusco Grasparossa/ }).click();
  await page.getByRole('button', { name: compass.atMenu.pick('Lambrusco Grasparossa') }).click();
  await page.getByRole('button', { name: compass.atMenu.rate('Lambrusco Grasparossa') }).click();
  await page.getByRole('radio', { name: /^8:/ }).click();
  await page.getByRole('button', { name: 'Log it' }).click();
  await page.getByRole('button', { name: moved.back }).click();
  await expect(list.getByRole('button', { name: /Lambrusco Grasparossa · 8/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /Sorbara · 8/ })).toHaveCount(0);
  expect(await kept(page, 'guest_pours')).toEqual([{ name: 'Lambrusco Grasparossa', slug: 'lambrusco' }]);
});
