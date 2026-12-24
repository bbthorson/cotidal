import { test, expect, type Page } from '@playwright/test';
import { compass, explore, pour, publicMap, recollection } from '../src/lib/copy';

const GUEST_PALATE = { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false };

/**
 * The card's places (docs/design-system.md): on every screen the way out, the
 * title and the one main button are where they were on the last one. A screen about a place (anywhere, a bar)
 * opens on its title instead, which is the way to another.
 */
const APP = [
  { name: 'anywhere', path: '/?q=', seeded: true, place: true, wayOut: null, action: compass.atMenu.start },
  { name: 'a stranger', path: '/?q=', seeded: false, wayOut: null, action: compass.findYours },
  { name: 'a bar', path: '/?venue=174rich.test', seeded: true, place: true, wayOut: null, action: /^Pick / },
  { name: 'a bar, to a stranger', path: '/?venue=174rich.test', seeded: false, place: true, wayOut: null, action: compass.atMenu.findMine },
  { name: 'a drink', path: '/?drink=negroni', seeded: true, wayOut: explore.backToStart, action: 'Pick this' },
  { name: 'a region', path: '/?region=surf', seeded: true, wayOut: explore.backToStart, action: null },
  { name: 'drinks you know', path: '/?known=1', seeded: true, wayOut: explore.backToStart, action: null },
];

async function places(page: Page) {
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]') && document.fonts.status === 'loaded');
  return page.evaluate(() => {
    const card = document.querySelector('.map-card')!;
    const top = card.getBoundingClientRect().top;
    const box = (el: Element | null) => el?.getBoundingClientRect();
    const title = card.querySelector('h1')!;
    return {
      line: card.querySelector('[data-card-line]') && Math.round(box(card.querySelector('[data-card-line]'))!.top - top),
      title: { top: Math.round(box(title)!.top - top), left: Math.round(box(title)!.left), size: getComputedStyle(title).fontSize },
    };
  });
}

/** The button is on screen, at its foot, wherever the card is scrolled. */
async function pinned(page: Page) {
  const foot = (await page.getByTestId('card-foot').boundingBox())!;
  expect(Math.round(foot.y + foot.height)).toBe(page.viewportSize()!.height);
}

test('every screen of the app keeps the way out, the title and the button in one place', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.addInitScript((p) => {
    if (new URLSearchParams(location.search).has('stranger')) localStorage.clear();
    else localStorage.setItem('user_profile', JSON.stringify(p));
  }, GUEST_PALATE);

  const seen = { place: [], screen: [] } as Record<'place' | 'screen', Awaited<ReturnType<typeof places>>[]>;
  for (const screen of APP) {
    await test.step(screen.name, async () => {
      await page.goto(screen.path + (screen.seeded ? '' : '&stranger=1'));
      const card = page.locator('.map-card');
      if (screen.wayOut) await expect(card.locator('[data-way-out]')).toHaveText(`← ${screen.wayOut}`);
      if (screen.action) {
        await expect(page.getByTestId('card-foot').locator('.btn-primary')).toHaveText(screen.action);
        await pinned(page);
        await page.mouse.wheel(0, 300);
        await pinned(page);
        await page.evaluate(() => document.querySelector('.map-screen')!.scrollTo(0, 0));
      }
      await expect(card.locator('.btn-primary')).toHaveCount(screen.action ? 1 : 0);
      await expect(card.getByTestId('place-title')).toHaveCount('place' in screen ? 1 : 0);
      seen['place' in screen ? 'place' : 'screen'].push(await places(page));
    });
  }
  for (const same of Object.values(seen)) for (const at of same) expect(at).toEqual(same[0]);
});

test('rating names the screen it goes back to, with Log it at the foot', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), GUEST_PALATE);
  await page.goto('/?drink=negroni');
  await page.getByRole('button', { name: recollection.sources.pour }).click();
  await page.getByRole('button', { name: pour.moreDetail }).click();
  await expect(page.locator('[data-way-out]')).toHaveText('← Negroni');
  await expect(page.getByTestId('card-foot').getByRole('button', { name: 'Log it' })).toBeVisible();
  await pinned(page);
  await page.locator('[data-way-out]').click();
  await expect(page.getByRole('heading', { name: 'Negroni', exact: true, level: 1 })).toBeVisible();
});

test('the pages with no script open on the title, with their button at the foot', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const tops: number[] = [];
  for (const path of ['/', '/drinks/negroni', '/v/174rich.test', '/p/deep.test', '/bars', '/nowhere-at-all']) {
    await page.goto(path);
    await expect(page.getByTestId('card-foot').locator('.btn-primary')).toHaveCount(1);
    await pinned(page);
    tops.push((await places(page)).title.top);
  }
  expect(new Set(tops).size).toBe(1);
  await page.goto('/p/deep.test');
  await expect(page.getByTestId('card-foot')).toContainText(publicMap.guestCta);
});

test('a page of settings or forms is the card alone, under the same bar, and centered on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mcp');
  await expect(page.locator('.map-region')).toHaveCount(0);
  const box = async (at: string) => (await page.locator(at).boundingBox())!;
  const bar = await box('.map-top-bar');
  expect((await box('.map-card')).y).toBe(bar.y + bar.height);

  await page.setViewportSize({ width: 1280, height: 600 });
  const card = await box('.map-card');
  expect(card.x + card.width / 2).toBe(640);
  // Longer than the window, it scrolls on its own, to its end.
  expect(card.y + card.height).toBeLessThanOrEqual(600);
  await page.locator('.card-body').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(page.locator('footer')).toBeInViewport();
});
