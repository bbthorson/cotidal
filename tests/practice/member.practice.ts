import { expect, test, type Page } from '@playwright/test';
import { accountRead, barDashboard, barPublish, barSpace, coldState, explore, nav, pour, settings } from '../../src/lib/copy';
import { samplePerson } from '../../src/lib/atproto/sample-people';

/** What someone signed in sees, as a made-up member and a made-up bar (`auth.ts`). */

test.beforeEach(async ({ page }) => {
  // Nobody made up is on Bluesky: don't ask it.
  await page.route('https://**', (route) => route.abort());
});

async function signInAs(page: Page, handle: string, then: string) {
  await page.goto('/sign-in', { waitUntil: 'networkidle' });
  await page.locator('input[name="handle"]').fill(handle);
  await page.locator('input[name="handle"]').press('Enter');
  await page.waitForURL((url) => url.pathname !== '/sign-in');
  await page.goto(then, { waitUntil: 'networkidle' });
}

test('a member’s map holds what their account does, and a new rating joins it', async ({ page }) => {
  await signInAs(page, 'deep.test', '/?q=');
  const card = page.getByRole('region', { name: explore.cardLabel });
  await expect(page.getByText(accountRead.retry)).toHaveCount(0);
  await expect(card.getByText(explore.ratedMark('Manhattan', 9))).toBeVisible();

  await page.goto('/?rate=Mojito', { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: /^8:/ }).click();
  await page.getByText(pour.atHome, { exact: true }).click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/pours') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Log it' }).click();
  expect((await saved).status()).toBe(200);
  const { pours } = await (await page.request.get('/api/me')).json();
  expect(pours[0]).toMatchObject({ drink: { name: 'Mojito' }, rating: { hedonic: 8 } });
  expect(pours).toHaveLength(6);

  // Theirs are on their own link, from the menu or the address a guest's are at.
  const yours = `/p/deep.test#yours`;
  await page.locator('header summary').click();
  await expect(page.locator('header').getByRole('navigation').getByRole('link')).toHaveText([explore.yoursTitle, nav.map, nav.howItWorks, nav.settings]);
  await expect(page.locator('header').getByRole('link', { name: explore.yoursTitle })).toHaveAttribute('href', yours);
  await page.goto('/?pours=1');
  await expect(page).toHaveURL(new RegExp(`${yours}$`));
  await expect(page.getByTestId('self-pours')).toContainText('Mojito');
});

test('a member with nothing yet is not spoken to as a guest', async ({ page }) => {
  await signInAs(page, 'quiet.test', '/');
  const card = page.getByRole('region', { name: explore.cardLabel });
  await expect(card.getByRole('heading', { name: coldState.title })).toBeVisible();
  await expect(card.getByRole('button', { name: coldState.memberCta })).toBeVisible();
  await expect(card.getByText(coldState.guestNote)).toHaveCount(0);
  await expect(card.getByRole('button', { name: coldState.signInCta, exact: true })).toHaveCount(0);
});

test('a claimed bar changes its menu, takes shared pours and adds staff', async ({ page }) => {
  await signInAs(page, '174rich.test', '/bars');
  await expect(page.getByRole('heading', { name: '174 Rich' })).toBeVisible();
  const menu = page.getByTestId('edit-menu');
  await expect(menu).toContainText(barDashboard.menuNote(8, false));

  await menu.locator('summary').click();
  await menu.locator('[name="menuLines"]').fill('Negroni $14\nMartini $15');
  await menu.getByRole('button', { name: barPublish.submit }).click();
  await expect(page.getByText(barDashboard.menuNote(2, false))).toBeVisible();

  // Asked for one more permission first, then it opens.
  await page.goto('/bars');
  const accept = page.getByRole('button', { name: barSpace.submit });
  await accept.click();
  await expect(page).toHaveURL(/\/bars/);
  await accept.click();
  await expect(page.getByText(barSpace.opened)).toBeVisible();

  const staff = page.getByTestId('edit-staff');
  // By DID: a real bar can't put a `.test` handle on its staff.
  await page.locator('[name="staff"]').fill(samplePerson('deep.test')!.person.did);
  await staff.getByRole('button', { name: barSpace.addStaff }).click();
  await expect(page.getByTestId('bar-staff')).toContainText('deep.test');
  await page.getByTestId('bar-staff').getByRole('button', { name: barSpace.removeStaff }).click();
  await expect(page.getByText(barSpace.noStaff)).toBeVisible();
});

test('an account claims a bar, and gets its dashboard', async ({ page }) => {
  await signInAs(page, 'quiet.test', '/bars');
  await page.locator('[name="name"]').fill('The Quiet Room');
  await page.locator('[name="menuLines"]').fill('Negroni $14');
  await page.getByRole('button', { name: barPublish.submit }).click();
  await page.goto('/bars');
  await expect(page.getByRole('heading', { name: 'The Quiet Room' })).toBeVisible();
  await expect(page.getByTestId('edit-menu')).toContainText(barDashboard.menuNote(1, false));
});

test('settings names the account, and signing out ends it', async ({ page }) => {
  await signInAs(page, 'deep.test', '/settings');
  await expect(page.getByTestId('settings-account').getByText('@deep.test')).toBeVisible();
  await page.getByRole('button', { name: settings.signOutAction, exact: true }).click();
  await page.waitForURL(/signed_out|\/$/);
  expect(await (await page.request.get('/api/auth/atproto/session')).json()).toEqual({ authenticated: false });
});
