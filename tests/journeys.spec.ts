import { expect, test, type Locator, type Page } from '@playwright/test';
import { a11y, compass, explore, moved, pour } from '../src/lib/copy';
import { MAX_QUESTIONS } from '../src/lib/palate/belief-state';
import { GUESS_QUESTIONS } from '../src/lib/palate/question-step';
import { COORDINATE_COOKIE } from '../src/lib/device-presence';
import { appPath } from './app-path';

/**
 * What people come for, and what it may cost them (docs/routes.md). The other
 * specs say how a screen behaves; these say that someone gets what they wanted.
 *
 * No journey says which way to go. `follow` does only what the screen asks:
 * answer the question, score the drink, or press the one main button. So a
 * journey fails when that button stops leading to what the person came for,
 * when getting there takes more than it may, or when it asks them to sign in
 * or for where they are.
 *
 * Change a `wants` or a `within` only when what is promised changes, never to
 * make a longer way pass.
 */
interface Journey {
  who: string;
  wants: string;
  from: string;
  /** What the device already holds. */
  has?: Record<string, unknown>;
  /** What they have when they are done, as it is on the screen. */
  done: (page: Page) => Locator;
  /** What must be true by then that the screen does not show. */
  kept?: (page: Page) => Promise<void>;
  /** What they give the drink in front of them, when the journey is about one they had. */
  score?: number;
  within: { taps: number; questions: number };
}

const taste = { user_profile: { x: -5, y: -5, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} } };
const menu = ['Negroni', 'Mojito', 'Paloma', 'Last Word'];
const menuLink = `/?menu=1&bar=Attaboy&${menu.map((d) => `item=${encodeURIComponent(d)}`).join('&')}`;
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

const having = (page: Page) => page.getByTestId('menu-list').getByText(compass.atMenu.having);
const ownMap = (page: Page) => page.getByTestId('home-list').getByRole('listitem').first();
const pours = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('guest_pours') ?? '[]'));

/** The friend is still on the map with them, and both tastes put the list in order. */
const stillTogether = async (page: Page) => {
  await expect(page.getByTestId('people-count')).toHaveText('1');
  await expect(page.getByText(/^Ranked for you and @/)).toBeVisible();
};

const journeys: Journey[] = [
  {
    who: 'a stranger at a bar, with its menu open',
    wants: 'to know what to have',
    from: menuLink,
    done: having,
    within: { taps: 4, questions: GUESS_QUESTIONS },
  },
  {
    who: 'someone who has used it before, at a bar with its menu open',
    wants: 'to know what to have',
    from: menuLink,
    has: taste,
    done: having,
    within: { taps: 1, questions: 0 },
  },
  {
    who: 'a stranger on the home page',
    wants: 'to see what this does for a menu',
    from: '/',
    done: (page) => page.getByTestId('first-guess'),
    within: { taps: 4, questions: GUESS_QUESTIONS },
  },
  {
    who: 'a stranger on the home page',
    wants: 'a map of their own taste, with something to try next',
    from: '/',
    done: ownMap,
    // The questions, and four buttons: two to reach them, one to go on past the first guess, one from the reveal.
    within: { taps: MAX_QUESTIONS + 4, questions: MAX_QUESTIONS },
  },
  {
    who: 'a stranger reading about a drink they found in a search',
    wants: 'to know whether it is for them',
    from: '/drinks/negroni',
    done: (page) => page.getByRole('region', { name: explore.cardLabel }).getByTestId('comparison'),
    within: { taps: MAX_QUESTIONS + 2, questions: MAX_QUESTIONS },
  },
  {
    who: 'a stranger sent a friend’s map',
    wants: 'to choose one drink for the two of them',
    from: '/p/deep.test',
    done: (page) => page.getByTestId('waiting-pick'),
    kept: stillTogether,
    within: { taps: 4, questions: GUESS_QUESTIONS },
  },
  {
    who: 'someone with a taste of their own, sent a friend’s map',
    wants: 'to choose one drink for the two of them',
    from: '/p/surf.test',
    has: taste,
    done: (page) => page.getByTestId('waiting-pick'),
    kept: stillTogether,
    within: { taps: 2, questions: 0 },
  },
  {
    who: 'someone who picked a drink a while ago',
    wants: 'to say how it was, and see what that changed',
    from: appPath,
    has: { ...taste, open_order: { drink: 'Negroni', bar: 'Attaboy', pickedAt: minutesAgo(40) } },
    score: 8,
    done: (page) => page.getByRole('button', { name: moved.back }),
    kept: async (page) => expect(await pours(page)).toMatchObject([{ drink: { name: 'Negroni' }, rating: { hedonic: 8 } }]),
    within: { taps: 1, questions: 0 },
  },
  {
    who: 'someone finishing a drink at a bar',
    wants: 'to know what to have next, now that they have had it',
    from: '/?resume=1',
    has: {
      ...taste,
      open_bar: { name: 'Attaboy', lines: menu, openedAt: minutesAgo(40) },
      open_order: { drink: 'Negroni', bar: 'Attaboy', pickedAt: minutesAgo(30) },
    },
    score: 2,
    done: (page) => page.getByTestId('bar-reranked'),
    kept: async (page) => expect(await pours(page)).toHaveLength(1),
    within: { taps: 4, questions: 0 },
  },
];

/** What the screen is asking, so a tap can be seen to have been answered. */
const asking = (page: Page) =>
  page.evaluate(() => {
    const words = (selector: string) => [...document.querySelectorAll(selector)].map((el) => el.textContent).join('|');
    return [location.pathname, words('h1, [data-testid="guess-question"]'), words('.card-foot'), words('[role="radio"][aria-checked="true"]')].join('\n');
  });

/** Do what each screen asks until `done` is there, and say what it took. */
async function follow(page: Page, { done, score, within }: Journey) {
  const took = { taps: 0, questions: 0 };
  const plate = page.getByRole('group', { name: a11y.answerOptions }).getByRole('button').first();
  const cell = page.getByRole('radiogroup', { name: pour.ratingLabel }).getByRole('radio', { name: new RegExp(`^${score}:`) });
  const button = page.getByTestId('card-foot').locator('.btn-primary, .btn-reveal');
  const there = done(page).first();

  for (;;) {
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    await expect(there.or(plate).or(button).first(), `a way on from ${new URL(page.url()).pathname}, after ${took.taps} taps`).toBeVisible();
    if (await there.isVisible()) return took;
    expect(took.taps, `taps without getting there, now at “${await page.locator('h1').first().textContent()}”`).toBeLessThan(within.taps);

    const before = await asking(page);
    const unscored = score !== undefined && (await cell.isVisible()) && !(await cell.isChecked());
    const question = await plate.isVisible();
    await (question ? plate : unscored ? cell : button).click();
    took.taps++;
    if (question) took.questions++;
    // A page being left has no answer to give, so ask again of the next.
    await expect(async () => expect(await asking(page)).not.toBe(before)).toPass({ timeout: 10_000 });
  }
}

for (const journey of journeys) {
  test(`${journey.who} wants ${journey.wants}`, async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const asked: string[] = [];
    page.on('framenavigated', (frame) => void (new URL(frame.url()).pathname === '/sign-in' && asked.push('to sign in')));
    await context.exposeFunction('askedWhere', () => void asked.push('where they are'));
    // A device with a taste on it tells the server so.
    if (journey.has && 'user_profile' in journey.has) await context.addCookies([{ name: COORDINATE_COOKIE, value: '1', url: baseURL! }]);
    await context.addInitScript((has) => {
      const ask = () => void (window as unknown as { askedWhere: () => void }).askedWhere();
      Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: ask, watchPosition: ask, clearWatch: () => {} } });
      if (sessionStorage.getItem('seeded')) return;
      for (const [key, value] of Object.entries(has)) localStorage.setItem(key, JSON.stringify(value));
      sessionStorage.setItem('seeded', '1');
    }, journey.has ?? {});

    await page.goto(journey.from);
    const took = await follow(page, journey);
    test.info().annotations.push({ type: 'took', description: `${took.taps} taps, ${took.questions} questions` });
    expect(took.questions, 'questions asked').toBeLessThanOrEqual(journey.within.questions);
    expect(asked, 'asked for on the way').toEqual([]);
    await journey.kept?.(page);
  });
}
