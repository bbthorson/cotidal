import { expect, test, type Page } from '@playwright/test';
import { firstGuess, goAnywhere } from './app-path';
import { a11y, answered, compass, reveal } from '../src/lib/copy';

const viewport = { width: 390, height: 844 };
const profile = { x:4, y:-2, dislikesSmoke:false, dislikesBitter:false, dislikesAnise:false, vibeTags:{} };
async function finishQuiz(page: Page) {
  const answers = page.getByRole('group', { name: a11y.answerOptions });
  const mark = page.getByText(reveal.eyebrow);
  for (let n = 0; n < 10 && !(await mark.isVisible()); n++) {
    const heading = await page.getByRole('heading', { level: 1 }).textContent();
    await answers.getByRole('button').first().click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(heading ?? '');
  }
  await expect(mark).toBeVisible();
}

test('Menu-first: guest pastes before taking the quiz and returns to the same menu', async ({ page }) => {
  await page.setViewportSize(viewport);
  const nearRequests: string[] = [];
  page.on('request', r => { if (/\/api\/nearby/i.test(r.url())) nearRequests.push(r.url()); });
  await page.goto('/?q=');
  // Up, not just painted: the page shows before the island answers.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByRole('button', { name: compass.atMenu.start }).click();
  await page.getByLabel(compass.atMenu.barLabel).fill('Sample bar');
  await page.getByRole('button', { name: compass.atMenu.pasteToggle }).click();
  await page.getByLabel(compass.atMenu.pasteLabel).fill('Last Word\nNegroni\nHouse Special');
  await page.getByRole('button', { name: compass.atMenu.pasteAdd }).click();
  await expect(page.getByRole('button', { name: compass.atMenu.photoNeedsAccount })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pick / })).toHaveCount(0);
  // The two questions are asked over the menu; a few more finish on their own page and lead back.
  await page.getByRole('button', { name: compass.atMenu.findMine }).click();
  await firstGuess(page);
  await expect(page.getByRole('button', { name: /^Pick / })).toBeVisible();
  await page.getByRole('link', { name: answered.more }).click();
  await expect(page.getByText('3 of about 8')).toBeVisible();
  await finishQuiz(page);
  await page.getByRole('button', { name: compass.atMenu.resume }).click();
  await expect(page.getByRole('heading', { name: 'Sample bar', level: 1 })).toBeVisible();
  await expect(page.getByText(compass.atMenu.unplaced, { exact: true })).toBeVisible();
  await expect(page.getByTestId('menu-list').getByRole('button', { name: /House Special/ })).toHaveCount(0);
  // The map stays on top, as on every screen, with the bar's name in sight under it.
  // The card glides back to the top as the questions close, so it is asked until it settles.
  await expect(async () => {
    const map = (await page.locator('.map-region').boundingBox())!;
    const title = (await page.getByRole('heading', { name: 'Sample bar', level: 1 }).boundingBox())!;
    expect(map.y + map.height).toBeLessThan(title.y);
    expect(title.y + title.height).toBeLessThan(viewport.height);
  }).toPass({ timeout: 5000 });
  expect(nearRequests).toEqual([]);
});

test('Menu-first: reveal goes directly to entry and the returning map has the same action', async ({ page }) => {
  await page.goto('/questions');
  await finishQuiz(page);
  await page.getByRole('button', { name: compass.atMenu.start }).click();
  await expect(page.getByLabel(compass.atMenu.addLabel)).toBeVisible();
  await goAnywhere(page);
  await expect(page.getByRole('button', { name: compass.atMenu.start })).toBeVisible();
  await page.getByRole('button', { name: compass.atMenu.start }).click();
  await expect(page.getByLabel(compass.atMenu.addLabel)).toBeVisible();
});

test('Menu-first: omit the pick when no menu item can be ranked', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto('/?menu=1&item=House+Special');
  await expect(page.getByText(compass.atMenu.unplaced, { exact: true })).toBeVisible();
  await expect(page.getByText(compass.atMenu.noMatches)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pick / })).toHaveCount(0);
});
