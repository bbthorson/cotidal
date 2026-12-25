import { test, expect } from '@playwright/test';
import { asking } from '../../src/lib/copy';
import { appPath, openSearch } from '../app-path';

test('a guest who types what they want is asked to sign in for it', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (r) => r.url().includes('/api/ask') && sent.push(r.url()));
  await page.goto(appPath);
  const search = await openSearch(page);
  await search.fill('not too sweet');
  await expect(page.getByTestId('ask-sign-in').getByRole('link', { name: asking.signIn })).toHaveAttribute('href', '/sign-in');
  await expect(page.getByTestId('ask')).toHaveCount(0);
  await search.press('Enter');
  expect(sent).toEqual([]);
});
