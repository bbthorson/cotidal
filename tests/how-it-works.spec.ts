import { test, expect } from '@playwright/test';
import { howItWorks, howPage, tasteNotes } from '../src/lib/copy';
import { COORDINATE_COOKIE } from '../src/lib/device-presence';
import { howItWorksHref, mapHref, sampleGuessHref } from '../src/lib/site-nav';

/**
 * How it works (`/how-it-works`): a made-up bar's menu as a bar prints it, the
 * way to the same menu ranked, and the public account of how answers and
 * ratings move a coordinate. That is only worth having if it is true, so its
 * numbers are held to the code's in tests/unit/how-it-works.test.ts.
 */

test('How it works: a menu that is hard to read, three steps under it, the whole account folded beneath, with no script and none of the code’s words', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', (res) => {
    if (res.request().resourceType() === 'script' && res.url().includes('/_astro/')) scripts.push(res.url());
  });
  await page.goto(howItWorksHref, { waitUntil: 'networkidle' });

  // The menu as a bar prints it: names, ingredients and prices, with no number, place or map of ours.
  await expect(page.getByRole('heading', { level: 1, name: howPage.title })).toBeVisible();
  const menu = page.getByTestId('printed-menu');
  await expect(menu.getByRole('listitem')).toHaveCount(8);
  await expect(menu.getByRole('listitem').first()).toHaveText(/^Low Tide\$17Mezcal, fino sherry, dry vermouth, saline$/);
  await expect(menu.getByText(howPage.madeUp)).toBeVisible();
  await expect(page.locator('.map-plane')).toHaveCount(0);

  const account = page.getByTestId('how-it-works');
  await expect(account.getByRole('heading', { level: 2, name: howPage.stepsTitle })).toBeVisible();
  // Three steps and the trust line first; the whole account folded beneath, there to open.
  for (const step of howPage.steps) await expect(account.getByRole('heading', { level: 3, name: step.title })).toBeVisible();
  await expect(account.getByText(howPage.noModel, { exact: true })).toBeVisible();
  const whole = account.locator('details');
  await expect(whole).not.toHaveAttribute('open');
  await expect(account.getByText(howItWorks.lede, { exact: true })).toBeHidden();
  await whole.locator('summary').click();
  await expect(account.getByText(howItWorks.lede, { exact: true })).toBeVisible();
  for (const section of howItWorks.sections) {
    await expect(account.getByRole('heading', { level: 3, name: section.title })).toBeAttached();
    for (const p of section.paragraphs) await expect(account.getByText(p, { exact: true })).toBeAttached();
  }
  // The taste science the questions say a line of, all of it, each paper a tap away.
  const science = page.getByTestId('taste-science');
  for (const note of tasteNotes) await expect(science.getByText(note.text, { exact: true })).toBeVisible();
  await science.locator('summary').click();
  for (const { url } of tasteNotes.flatMap((n) => n.sources)) await expect(science.locator(`a[href="${url}"]`)).toBeVisible();
  expect(scripts).toHaveLength(0);

  // docs/brand.md, Vocabulary: internal names stay internal.
  const body = (await account.innerText()).toLowerCase();
  for (const word of ['calibrat', 'latent', 'triangulat', 'kalman', 'posterior', 'verified', 'forever']) {
    expect(body, word).not.toContain(word);
  }
});

test('How it works: its button asks a stranger the questions over that menu, and opens the map of someone who has one', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(howItWorksHref);
  const button = page.getByTestId('card-foot').getByRole('link');
  await expect(button).toHaveText(howPage.cta);
  await expect(button).toHaveAttribute('href', sampleGuessHref);
  await expect(button).toBeInViewport({ ratio: 1 });

  await page.context().addCookies([{ name: COORDINATE_COOKIE, value: '1', url: baseURL! }]);
  await page.goto(howItWorksHref);
  await expect(button).toHaveText(howPage.memberCta);
  await expect(button).toHaveAttribute('href', mapHref);
});
