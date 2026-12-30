import { test, expect, type Page } from '@playwright/test';

/**
 * What the main screens look like, pixel for pixel, on a phone, the first
 * screen of a short one, and a desktop (playwright.visual.config.ts). Behaviour is the other specs' business: these
 * catch what no assertion names, such as a default ring, radius, shadow or
 * border changing under a Tailwind upgrade. A difference is either a change
 * you meant (update the images and review them) or a regression.
 *
 * Every state is reached by its address and a seeded device, never by taps,
 * so a shot does not depend on how a flow gets there.
 */

const profile = { x: 4, y: -2, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };

const seed = (p: typeof profile) => localStorage.setItem('user_profile', JSON.stringify(p));

/** Settled: the island hydrated, the fonts in, nothing still loading. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await page.evaluate(() => document.fonts.ready);
}

interface Shot {
  name: string;
  path: string;
  seeded?: boolean;
  fullPage?: boolean;
}

const shots: Shot[] = [
  // Script-free pages
  { name: 'front-door', path: '/', fullPage: true },
  { name: 'how-it-works', path: '/how-it-works', fullPage: true },
  { name: 'drink-page', path: '/drinks/negroni', fullPage: true },
  { name: 'public-map', path: '/?palate=deep.test' },
  { name: 'compare', path: '/?palate=deep.test&with=surf.test' },
  { name: 'sign-in', path: '/sign-in', fullPage: true },
  { name: 'bar-site', path: '/bars/174rich.test', fullPage: true },
  { name: 'for-bars', path: '/bars', fullPage: true },
  { name: 'chat-assistants', path: '/mcp', fullPage: true },
  // The app, as a stranger and with a coordinate on the device
  { name: 'quiz', path: '/questions' },
  { name: 'app-home', path: '/?q=', seeded: true },
  { name: 'app-placed', path: '/?placed=1', seeded: true },
  { name: 'app-people', path: '/?table=surf.test,deep.test', seeded: true },
  { name: 'pours', path: '/?pours=1', seeded: true },
  { name: 'reset', path: '/?pours=reset', seeded: true },
  { name: 'known-drinks', path: '/?known=1', seeded: true },
  { name: 'drink-card', path: '/?drink=negroni', seeded: true },
  { name: 'drink-new', path: '/?drink=negroni' },
  { name: 'region', path: '/?region=surf', seeded: true },
  {
    name: 'bar-menu',
    path: '/?menu=1&bar=Attaboy&item=Last%20Word&item=Negroni&item=Daiquiri%20(Classic)&item=House%20Special',
    seeded: true,
  },
  { name: 'bar-open', path: '/?venue=174rich.test' },
  { name: 'bar-asking', path: '/?venue=174rich.test&guess=1' },
  { name: 'bar-ranked', path: '/?venue=174rich.test', seeded: true },
  { name: 'rate', path: '/?rate=negroni', seeded: true },
];

for (const shot of shots) {
  test(shot.name, async ({ page }, { project }) => {
    // All of a page is on the taller phone already: a short one's question is what its first screen holds.
    const fullPage = !!shot.fullPage && project.name !== 'phone-short';
    if (shot.seeded) await page.addInitScript(seed, profile);
    await page.goto(shot.path);
    await settle(page);
    // The card scrolls inside the screen on a phone: laid out whole, so a full page is all of it.
    if (fullPage) await page.addStyleTag({ content: '@media (width < 64rem) { .map-screen { animation: none !important; position: static !important; height: auto !important; overflow: visible !important } }' });
    await expect(page).toHaveScreenshot(`${shot.name}.png`, { fullPage });
  });
}
