import { test, expect, type CDPSession, type Page } from '@playwright/test';

/**
 * On a phone a swipe up puts the browser's own bar away before it moves the
 * card, and the bar comes back only once the card is all the way down
 * (`.map-screen`, globals.css). A headless browser has no such bar, so the
 * page is made as much taller than the screen as one would make it.
 */
const BAR = 60;

const at = (page: Page) =>
  page.evaluate(() => ({ page: Math.round(scrollY), card: Math.round(document.querySelector('.map-screen')!.scrollTop) }));

async function swipe(page: Page, touch: CDPSession, by: number) {
  const from = by < 0 ? 700 : 250;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
  await send('touchStart', from);
  for (let i = 1; i <= 8; i++) {
    await send('touchMove', from + (by * i) / 8);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(60);
  await send('touchEnd', from + by);
  await page.waitForTimeout(250);
}

// A page with no script, and the app.
for (const path of ['/drinks/negroni', '/?drink=negroni']) {
  test(`On a phone the browser's bar goes before the card moves, and returns once the card is down: ${path}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const touch = await context.newCDPSession(page);
    await page.goto(path);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    // With no bar to put away, the first swipe is the card's.
    await swipe(page, touch, -200);
    expect((await at(page)).card).toBeGreaterThan(100);
    await swipe(page, touch, 400);
    expect(await at(page)).toEqual({ page: 0, card: 0 });

    await page.addStyleTag({ content: `.min-h-lvh { min-height: calc(100lvh + ${BAR}px) !important }` });
    await swipe(page, touch, -200);
    expect(await at(page)).toEqual({ page: BAR, card: 0 });
    await swipe(page, touch, -200);
    await swipe(page, touch, -200);
    const up = await at(page);
    expect(up.page).toBe(BAR);
    expect(up.card).toBeGreaterThan(300);

    // Down: part of the way leaves the bar away; so does all the way, until the next pull.
    await swipe(page, touch, 100);
    const partly = await at(page);
    expect(partly.page).toBe(BAR);
    expect(partly.card).toBeLessThan(up.card);
    await swipe(page, touch, 500);
    expect(await at(page)).toEqual({ page: BAR, card: 0 });
    await swipe(page, touch, 300);
    expect(await at(page)).toEqual({ page: 0, card: 0 });

    // A card raised for a form, with the bar still out, can be pushed down.
    await page.evaluate(() => document.querySelector('.map-screen')!.scrollTo(0, 200));
    await swipe(page, touch, 400);
    expect((await at(page)).card).toBe(0);
    await context.close();
  });
}
