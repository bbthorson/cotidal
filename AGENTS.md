# Agent Context: Cotidal

How the code is laid out and the rules it keeps. Product reasoning is in
`docs/`; each file opens with front matter (`summary`, `read_when`), so read
those first (`head -5 docs/*.md`) and open a doc only when its `read_when`
matches the task. Each topic has one home: link to it, don't repeat it.

## Rendering

Every page but a bar's site is the map and its card, or for settings and forms
the card alone (`PlainPage.astro`) (`MapScreen.tsx`;
`docs/design-system.md`, One kind of page). A page with no script renders it from `MapPage.astro`, on
the server with no directive, so there is one copy of the map.

- **`/` is the one address, in two renderings** (`src/pages/index.astro`).
  The app (`AppScreen.astro`) is a React island (`client:load`, never
  `client:only`, so it server-renders). The front door (`FrontDoor.astro`)
  is its state for someone with nothing on the map, and ships no script: no
  session, no presence cookie (`src/lib/device-presence.ts`: the device says
  it holds a coordinate, never what it is) and no parameter. Its button is `/how-it-works`, a made-up
  bar's menu as a bar prints it. The server decides, so nothing
  flashes (`tests/front-door.spec.ts`). There is no `/map`.
- **No client JavaScript** on the front door, `/drinks/<slug>`,
  `/p/<handle>` and the other static pages. Never add an island to the
  front door: `tests/landing-static.spec.ts` fails.
- `/sign-in` is the one place to sign in: a plain form post that works with JavaScript off, enhanced by
  `<bsky-sign-in>` (no React). Sign-in (`@bbthorson/atproto-cf-auth`) is
  content-negotiated at `/api/auth/atproto/login`: JSON in, JSON out for
  `<bsky-sign-in>`; form-encoded in, 303 out for the plain form (including `signUp=1`).
  Don't break the second path.
- A stranger's first two questions are asked over a menu, the answers covering the map (`useFirstGuess`, `?guess=1`;
  `docs/design-system.md`, A first guess).
  The questions are also a page (`/questions`, `Questions.tsx`, the one other React
  island): a first visit places a coordinate, a later one asks three more and adds them
  (`with-answers.ts`; `docs/design-system.md`, The questions). Link to it with
  `questionsFrom` or `questionsForDrink`, which say where it finishes. Rating a pour is in the card
  (`RatePanel.tsx`, `useRateSheet`; `?rate=<drink>` or `?draft=1&…` opens it
  once; a new trigger calls `open()` and does not navigate). The URL contract
  is `docs/design-system.md`, Rating a pour. Rating several drinks you already
  know, from memory, is a state of the card (`KnownDrinks.tsx`,
  `useKnownDrinks`, `?known=1`); the reveal opens the map's picks first
  (`?placed=1`), whose button asks for a couple.
- The app bar's right end is server truth (`accountFor`): a member's menu
  (`menuFor`), or one link (`signInLinkFor`), Sign in for a guest and Account
  on a prerendered page. Sign out asks first when a quiz is unsaved (`/sign-out`)
  and lands on `/?signed_out=1`, where
  `useAccountOnDevice` clears the device's palate but keeps remembered accounts.
- **An app screen is a hook, a view model, and a drawing.** Hooks in
  `src/hooks/` (`useMapScreen`, `useExplore`, `useBarView`, `useMenuReadings`, `useMemberData`, `useQuestions`, `useFirstGuess`, `useRatePour`,
  `useRemember`, `useKnownDrinks`, `usePourForm`, `useAccountOnDevice`) hold state and what a tap does; pure isomorphic
  view models in `src/lib/views/` (`home-view.ts`, `bar-view.ts`,
  `drink-view.ts`, `pours-view.ts`, `map-screen-view.ts`, `map-layers.ts`) shape data into
  screen views (shared across `/` and server pages); components only draw them.
  On `/`, `useMapScreen` is the whole screen: `useExplore` (`useTaste`, `useSearch`,
  `useOpenBar`), rating, and who else is on the map. `Explore.tsx` only lays it out; `ExploreCard`
  gives the card its screen and `MapFind` its search and filter. A new screen is a component of its own
  and a case in `ExploreCard`, and takes a `Pick<Explore, …>` of what it draws.
  Only `useMapHistory` adds to the browser's history on `/` (rules in `map-history.ts`;
  `docs/design-system.md`, Back): a tap sets state, never `pushState`.
  Every screen in the card is a `CardScreen`, which has a place for the title,
  the way out beside it, its one line, the search and filter (`CardFind`) and
  the one main button; a page's button is `MapPage`'s `action` slot
  (`docs/design-system.md`, The card's places). Home and an open bar are one
  screen whose title is the place, tapped to change it (`PlacePicker`).
  Rules are plain functions in `src/lib/<domain>/`, tested in `tests/unit/`.
  ESLint enforces the boundaries: `src/lib/` imports nothing from `hooks/` or
  `components/`, `src/lib/views/` stays pure (no React, no `device-store`, no
  `*.server.ts`), and `src/components/` cannot import ranking, terrain,
  comparison, tracking, or menu-audit modules at runtime.
- **Member API:** one bootstrap read, `GET /api/me` (`useMemberData`); writes
  at `POST /api/me/palate`, `/api/me/elicitation`, `/api/me/answers`, `/api/me/pours`, `/api/me/recollections`, `/api/me/photos`. A guest's
  palate is worked out on the device. Server pages call `src/lib/` directly
  (`src/lib/pages/*.server.ts`). Outside clients read through `/mcp`.
- **A bar's site** (`/bars/<handle>`, `BarSite.astro`) draws the records
  `/v/<handle>` reads (`readPublicVenue`) as the bar's own page, with its photo
  and color (`venue-look.ts`). `/bars` is the pitch
  (`BarPitch`) or, to a claimed bar, its dashboard (`BarDashboard`), which publishes them (`publishVenueAndMenu`),
  opening with what is saved. A bar needs no domain; until one is matched its
  site says so and is `noindex` (`docs/data-model.md`, Venues).
- **Staged, unwired capability:** venue analytics (`src/lib/drinks/venue-analytics.ts`)
  and the menu audit (`auditMenu`, `menu-audit.ts`), both for the bar, not its guests.

## Single sources of truth

The recurring failure here is a second, hand-kept copy that drifts from the
first, silently.

| Layer | Truth | Drift is caught by |
|---|---|---|
| Records | `src/lib/atproto/lexicons/*.json` | `npm run lexicons` |
| What a rating counts for | `src/lib/palate/ratings.ts` (`RATING_SD`, `settledOf`) | `tests/unit/ratings.test.ts` |
| Styling | `globals.css`: the tokens and their `@theme` | `npm run lint`: in classes (ESLint), arbitrary values, raw colours, opacity modifiers and Tailwind's own type sizes; in CSS (Stylelint), raw colours, sizes and faces off the scale, and widths for breakpoints |
| Interface copy | `src/lib/copy/` | `npm run lint`: words in JSX text or a literal `placeholder` / `aria-label` / `title` / `alt` are errors. Exceptions: quiz questions (`palate/discovery-questions.ts`, beside their scoring) and the drink and region prose |
| Taste science | `src/lib/copy/taste-notes.ts` (`docs/sensory-science.md`, Taste notes) | `tests/unit/taste-notes.test.ts` |
| Drink prose | `src/content/drinks/*.md` | `tests/unit/drink-content.test.ts` |
| Region prose | `src/content/regions/*.md` | `tests/unit/region-content.test.ts` |
| What the device keeps | `src/lib/device-store.ts`; what a kept value must be, `device-schema.ts` | `npm run lint`: nothing else touches `localStorage`, `sessionStorage` or `document.cookie` (`device-presence.ts`: `1` or absent, never what is kept); `tests/unit/device-store.test.ts` |
| What an error logs | `src/lib/log.ts` (`logError`) | `npm run lint`: no `console.error` on the server |
| Icons and share cards | `src/lib/mark.ts`, `src/pages/share/[card].astro`; `npm run images` writes `public/` | `tests/unit/mark.test.ts`, `tests/unit/share.test.ts` |

Add a field to a lexicon before using it, a token before styling with it,
and a string to `copy/` before rendering it. A new font size goes in
the `@theme` in `globals.css` **and** `FONT_SIZES` in `src/lib/utils.ts`.

## Key modules

### The map — `src/lib/drinks/data.ts`, `Explore.tsx`, `PalateMap.tsx`

A 2D plane: `x` Rich −10 → Crisp +10, `y` Savory −10 → Sweet +10. `/` is
the app's one screen: the map fixed as the background, never panning or
zooming (what changes is what is drawn), and one card for everything else.
Geometry, contours and label placement are plain functions (`map-draw.ts`), as are which marks a view draws, names and finds under a tap (`map-marks.ts`);
the map is an SVG in map units with HTML marks over it in percentages, so the
server draws it whole. There is one map: its base never changes, and only a taste and
the view's drinks go on it (`docs/design-system.md`, The one map). What each page's map draws
is one function a page in `src/lib/views/map-layers.ts`, passed whole as `PalateMap`'s `layers`; never build it in a page. The library is always larger than the map: a view
draws the staples or a filter's own drinks, with what to try next numbered over them, never all of them
(`drawnDrinks`, `src/lib/map/drawn.ts`). Screen and card behaviour: `docs/design-system.md`.

**The address** (`src/lib/map/map-url.ts`): the path picks the card, the
parameters pick what the map draws (`drink=`, `brand=`, `palate=`, `with=`, `region=`).
Read and write them only through `readMapView`, `viewHref` and `addressOf`. A drink is
checked by `drinkOf`, a person by the protocol's syntax; anything else is
dropped. `/?palate=` renders `/p/<handle>` (`Astro.rewrite`).

**Names to drinks:** only `matchDrink` (`src/lib/drinks/search.ts`) turns a
name into a drink, everywhere (pours, the form, menus, search, chat tools):
folded case and accents, the name without its parenthetical, or an alias. No
name may mean two drinks (`tests/unit/drink-match.test.ts`). A pour of an
unmatched drink is kept and moves nothing but its deviations.

**Slugs:** every drink in `drinkDatabase` has a `slug`; records store it
(`app.cotidal.defs#drinkSlug`) and read it back through `drinkOf` (slug, then
name). A slug never changes once a record points at it.

**Placement:** the first 94 drinks were placed by hand. A wine, beer, cider or
seltzer added since is placed from its style `profile` (body 1–5, residual sugar g/L,
structure 0–4) by `placeStyle`, fit to the hand-placed ones (`CALIBRATION`,
2.9 points RMS). Its `x`/`y` are computed, never typed
(`tests/unit/placement.test.ts`). Outside sources: `docs/drink-sources.md`.

**Bars** are a filter on the map, never a street map: `MenuView` in the card,
`addMenuLine` → `matchDrink`, ranked by `rankMenu`
(`src/lib/drinks/menu-rank.ts`) as numbered pins. `buildBarView` makes the one
list the card's rows and the map's pins are both drawn from. A drink the library does
not have is a `PlacedDrink` with an `estimate`, made only by `placeHouse`
(`house-drink.ts`) from its ingredients, the drinks it tastes like or its
style; it is ranked with the rest, held to less by `drinkHeight`, and always
said to be an estimate. A model may only name drinks of ours it tastes like
(`/api/menu/read`), never a coordinate: `docs/generation.md`, Placing any drink.
It may read a member's question into an `Ask` (`/api/ask`, `src/lib/drinks/ask.ts`); `fitsAsk` finds the drinks. Bars near you come from
OpenStreetMap through our server (`POST /api/nearby`, `src/lib/drinks/osm.server.ts`, `useNearby`). The one outside API the browser calls itself is Bluesky's handle search. "Pick this" saves a
`DrinkPick` on the device.

### Terrain — `src/lib/palate/terrain.ts`

Taste as ground, not a point: expected rating at every coordinate by
Gaussian-process regression, the quiz's point as a first hill and each
rating raising or lowering ground around its drink. Two liked areas are two
hills (`tests/unit/terrain.test.ts`). A rating is partly about the drink
itself (`DRINK_SD`) and carries less to another kind of drink (`KIN_ACROSS`).
Recomputed from quiz answers and ratings, never stored. Every height has an
`sd`, and `fog.ts` is the one reading of it, a share of the map, and
which drinks to ask about next; `evidenceAt` names the ratings behind it, and
`ratingEffect` (`rating-effect.ts`) what one rating did, for the message after it. Constants
are uncalibrated; `LENGTH` stays above placement's 2.9-point error.

**Ratings come from two records**, a pour and a recollection (a drink rated
from memory), and `ratings.ts` is the one place that tells them apart. Merge
them with `tasteRatings`, newest first, and pass that one list to the terrain
and the menus; ask `settledRatings` which rating speaks for a drink. What is
about occasions (the log, the track, the point, bars, feeds) takes pours
alone. Why: `docs/data-model.md`, Pours and recollections.

It ranks menus (`scoreDrinks`, `rankMenu`): by height in bands of
`HEIGHT_BAND`, and only within a band do `VibeTag`s sort
(`relevanceOf`, `src/lib/palate/scoring.ts`;
`tests/unit/relevance-score.test.ts`). A row says what put a drink there,
never a predicted score. `leanings` describes a taste in the axes' words,
never a region's name. Someone else's taste is read by `taste-reading.ts`;
comparing with a drink, a person or a region is one function (`compareWith`,
`compare.ts`). Still on the point: the reveal after the questions and the
region share cards.

### Point, track and EKF — `src/lib/palate/palate-state.ts`, `track.ts`

The point is not drawn on the map after the questions; the log and the track
say how far each pour took it. `applyPour` moves x/y by a capped
rule; a 5D EKF (`StateVector`: Rich-Crisp, Savory-Sweet, bitter, tannin,
complexity tolerance, in the order of `latentVector` in
`app.cotidal.palate.json`) learns the rest. An axis learns only if
`predictHedonic` reads it; drink-side inputs are derived from `Drink`
(`complexityDemand`), never stored. Volume drunk and hours since eating
(`PourContext`) normalise a rating on the device and are never in a record.
Maths: `docs/sensory-science.md`.

**The track is replayed, never stored** (`track.ts`): from the latest answers
through every pour since (`since` on their record) by `applyPour`. A replay that doesn't land where you are
answers `null` (`tests/unit/track.test.ts`).

### Elicitation — `question-step.ts`, `belief-state.ts`, `question-selector.ts`

An exact posterior over a half-point grid and over answerer noise
(`NOISE_LEVELS`). Each answer multiplies in `choiceProbs`, the one response
model, which the selector uses too; the posterior is recomputed from all
answers, so order doesn't matter. After the fixed openers the selector asks
the question with the most expected information about *position*
(`expectedGain`) plus `AVERSION_WEIGHT` per open aversion. `choiceTable`
speeds the hot loop; a test holds it equal to `choiceProbs`.

- **The server asks the questions.** `nextStep` (`question-step.ts`) takes every
  answer so far and says what to ask next or where they landed; `POST
  /api/questions` is that function for anyone, and keeps and logs nothing sent.
  `useDiscoveryQuiz` and `useFirstGuess` hold the answers, and `useQuestionSteps` fetches what
  follows each option ahead of the tap; hooks and components import only types from these modules
  (ESLint). The first question comes with the page.
- **Only the first two questions (`OPENER_IDS`) are fixed**, and the second asks Sour in place of Bitter
  of someone who just chose it (`insteadOf`). Never
  hard-code a path through the quiz in a test.
- Answers are kept as asked (`BeliefState.responses`) and written as one
  `app.cotidal.elicitation` per visit, never edited; the latest holds every answer in force, earlier visits' included; a guest's waits on the
  device until sign-in. Nudges are stored in tenths. `RESPONSE_MODEL` names
  the scoring model: change it when the model changes.
- The quiz's x/y variance becomes the starting covariance, and nothing in it
  calls a model.
- How it works (`/how-it-works`, `howItWorks` in `copy/`) is the public
  account of this; `tests/unit/how-it-works.test.ts` holds it to
  `GUESS_QUESTIONS`, `MIN_QUESTIONS`, `MAX_QUESTIONS`, `MAX_POUR_STEP` and the 7/3 rating
  thresholds. Change one, update the copy in the same commit.

### Drink and region prose — `src/content/`

Content collections (`src/content.config.ts`), drawn by `DrinkEntry` and
`RegionEntry`. A drink on the map opens its whole entry in the card
(fetched prerendered as `/drinks/<slug>.json`); `/drinks/<slug>` is a
script-free server-rendered map page with `Recipe` JSON-LD. With the
public pour pilot off, the drink CTA is `/questions?drink=<slug>`. There is no `/drinks` list. A region is a filter
on the map (`/?region=<id>`, `RegionPanel`), not a page.

- **Frontmatter carries no coordinates**: an entry joins `drinkDatabase` by
  `name`, exactly, including any parenthetical (`Daiquiri (Classic)`).
- **`documented` may not be empty**: what is attested is kept apart from
  what is only told (`claimed`), with `sources`.
- To add a drink entry: `src/content/drinks/<slug>.md`, `<slug>` the drink's
  slug; `family` is a closed enum in `content.config.ts`. Then
  `npm run typecheck` and `npm run test:unit -- tests/unit/drink-content.test.ts`.
- A region entry holds prose only; its name, axis and gloss are `quadrants`
  in `copy/`, its drinks come from the map, its shared ingredients from
  `src/lib/drinks/ingredients.ts`. Linked drinks must be placed in that
  region (the test fails otherwise). Nothing documented may be about the
  region itself, a Cotidal construct.
- Write from primary sources. Wikipedia is an index, not a source: its text
  is CC BY-SA, and close paraphrase would attach share-alike.

### AT Protocol — `src/lib/atproto/`

`lexicons/*.json` are authoritative; `records.ts` is their Zod. Sign-in is
`auth.ts`; a member's own records are read and written in one file a kind (`palate-repo.ts`, `pour-repo.ts`, `recollection-repo.ts`, `elicitation-repo.ts`); bar claiming `venue-verify.ts` /
`venue-publish.ts` / `venue-read.ts`, whose domain is checked to resolve to
its DID when it has one (Level 1).

- **Bindings come from `cloudflare:workers` via `src/lib/runtime.ts`,
  never `locals.runtime.env`**, whose getter throws in Astro v6+ (an
  optional chain doesn't help).
- **Sessions.** `bsky_sid` is an opaque id into a sealed server-side store;
  `oauthSession()` authorises, and anything billed or destructive gates on
  `restoredDid()`. `SESSION_SECRET` (Worker secret, 32+ chars) seals it;
  unset on Workers, sign-in is off. Session restores queue at one Durable
  Object per member (`AUTH_LOCK`, exported by `src/worker.ts`), because a
  refresh token works once. In dev use `http://127.0.0.1:9002`, not
  `localhost`.
- **Whether sign-in is on is a runtime answer:** `signInEnabled()` in
  `auth.ts` (`ATPROTO_ENABLED` under `[vars]` in `wrangler.toml`, plus
  `SESSION_SECRET`), passed to every island as a prop. Never read it from
  `import.meta.env` or in browser code (`tests/auth-endpoint.spec.ts`).
- **Reading other people** (`public-read.ts`, `public-taste.ts`): handle →
  DID → document (`@atproto/did`) → PDS → records, with no session, `https:`
  only, time-boxed, cached by repo revision. Unit tests fake `fetch`; route
  tests use `nobody.invalid`. **Made-up people** (`sample-people.ts`) are
  `.test` handles read with no network: `/?palate=deep.test`, `both.test`,
  `deep.test&with=surf.test`, `quiet.test`; and a bar, `/bars/174rich.test`. `publicMapPath` lives in
  `paths.ts` because the island links to it and must not import the server
  package.
- **`/mcp`** (`src/lib/mcp/`): the same reads as MCP tools, plain functions,
  descriptions in `copy/`. Logging from chat is a draft link,
  for a pour (`src/lib/pours/pour-draft.ts`) or for several drinks someone
  knows (`known-draft.ts`); neither carries a rating. Details: `docs/mcp.md`.
- **No floats in records.** Fractions are integer hundredths or tenths named
  for it (`xHundredths`, `dxTenths`); convert at the edge (`encodePalate`,
  `decodePalate`, `decodeCoordinates`). No lexicon may declare `number`.
- **Places are `community.lexicon.location.*`**, never our own (`location.ts`
  writes `.geo`), checked against the vendored files in
  `tests/fixtures/community-lexicon/` (copy again to update, never edit).
- **Zod says exactly what the lexicon says:** `lexString()` (UTF-8 bytes,
  graphemes, `@atproto/syntax` formats, never a look-alike regex),
  `lexInteger()` not `.int()`. `npm run lexicons` compares them field by
  field and parses with `parseLexiconDoc`;
  `tests/unit/lexicon-conformance.test.ts` runs both validators.
- **Every feed post goes through `createFeedPost`** (`feed-post.ts`). A menu
  photo is such a post with one more field, `app.cotidal.menuPhoto`
  (`menu-photo.server.ts`), and a bar shows it by reference
  (`venue-photos.server.ts`; `docs/map-first.md`, Where a bar's menu comes from).
- **Datetimes:** lenient on read, strict on write (`writtenDatetime`,
  `new Date().toISOString()`); compare as instants.
- **Objects nest by `ref`**, never inline `"type": "object"`; an open
  dictionary is `unknown`.
- **A record holds what its author said.** Untouched fields are absent, not
  defaulted; nothing inferred is stored in their name.
- **The browser loads `vocab.ts` and `elicitation-record.ts`, never
  `records.ts`** (type-only imports are fine).
- **Writes go through `logPour`** (`src/lib/pours/pours.server.ts`), which
  validates (`PourWriteSchema`) before anything is written; reads are parsed
  (`readPour`), not cast (`tests/unit/log-pour.test.ts`). Written
  vocabularies (`DEVIATIONS`, `CATA`) are `knownValues` ids; their words are
  in `copy/`.
- **Deleting is `removeRecords`** (`remove-records.ts`), for one rating off the log (`handleRemovePost`)
  or a reset (`/reset`, `handleResetPost`; a guest's is `/?pours=reset`,
  `resetGuest`). A pour takes what it did to the palate with it (`withoutPours`);
  when the track doesn't add up, the coordinate stays.
- **Records are never rewritten.** Reconciling an unclaimed reference to a
  later account is the app view's job.
- **Spaces** (`app.cotidal.bar`, `spaces.ts`): the beta is live (December 1,
  2026) and the released `@atproto/syntax`, `@atproto/lexicon` and
  `@atproto/oauth-scopes` know it; space URIs (`at:space/…`) are built and
  read by `@atproto/syntax`, never by a copy here. A claimed bar opens its
  space on `/bars` (signing in again for `VENUE_BAR_SCOPE`); a patron shares
  a pour into it through `logPour` (`shareWithBar`), never falling back to a
  public write; the bar adds and removes staff there too, and it and its
  staff read what was shared on `/bars/shared` (`space-read.server.ts`,
  through `@atproto/space`; nothing is kept). What is left is
  `docs/data-model.md`, Bars as spaces.

## Conventions

- **There are no members yet.** No redirects for moved pages, no read paths
  for old record shapes, no shims. Change it and update every link. This
  ends once real records or printed codes point at the site.
- Test the contract, not the path. Logic is Vitest in `tests/unit/` (no
  server, no browser); pages and routes are Playwright in `tests/*.spec.ts`
  against the preview build. Run the suite as CI does: `npm test`. Against
  `npm run dev`, about a third fails (React 19's dev build on workerd).
- What people come for is `tests/journeys.spec.ts`: who, what they want, and the
  most taps and questions it may take, never the way there (it only answers what is
  asked and presses the main button). A change that breaks one is a change to what we
  promise (`docs/routes.md`), so decide that first; don't raise the limit to pass.
- What someone signed in sees is `tests/practice/` (`npm run test:practice`; to
  look yourself, `npm run dev:practice`, then sign in as `deep.test` or
  `174rich.test`): the dev server with a made-up sign-in, never built
  (`docs/operations.md`, Practice accounts).
- Signing in for real, and what lands in the account, is `tests/account-server/`
  (`npm run test:accounts`): an account server on this machine, throwaway accounts
  (`docs/operations.md`, An account server of our own).
- What the screens look like is `tests/visual/` (`npm run test:visual`, needs
  Docker): screenshots compared pixel for pixel in Playwright's pinned
  image. A change you meant updates them (`-- --update-snapshots`); review
  the images in the same commit (`docs/operations.md`, Screenshots).
- Model routes are gated, metered, fall back deterministically and send
  `x-generation`; a new one inherits all four (`docs/generation.md`). Mock
  model boundaries: the suite passes with no API key, so it can't say a model works; `npm run eval:menu -- --mode photos`, `npm run eval:placing` and `npm run eval:ask` can.
- `npm run knip` fails on an unused file, dependency or export. Something only
  tests use passes it: delete it with its test unless a doc says it is staged.
- Install scripts are approved by name (`allowScripts` in `package.json`);
  review a new one with `npm install-scripts ls`.
- Held back on purpose: TypeScript 7 (typescript-eslint and `@astrojs/check`
  support below 6.1) and Vite+ (replaces `vite` under Astro; Oxlint skips
  `.astro` templates).
- `npm` is the package manager; `packageManager` pins the npm Workers Builds
  uses.
- In Claude Code on the web, `.claude/hooks/session-start.sh` installs
  dependencies and sets the env vars the suite needs.
- "Triangulation", "Calibration", "Architecture", "Context" are internal
  names; never in the interface (`docs/brand.md`).

## Roadmap

Open work only; the reasoning for the order is `docs/routes.md`.

1. **Namespace.** `app.cotidal.*` holds once `cotidal.app` is registered.
2. **Menu capture.** Typed, pasted and (members) photographed menus work.
   A photo can be posted, and a claimed bar can show it, credited. Next: index
   photos by bar, and decide a guest allowance (`docs/map-first.md`, Where a bar's
   menu comes from).
3. **Venue claim.** Claiming, a bar's site and Level 1 are built (`/bars`,
   `/bars/<handle>`, `/v/<handle>`). Next: the postcard check, which also lets
   a bar with no domain be found in search; the site on a bar's own domain; the bar confirming sightings, and aggregates from what
   patrons share (`docs/data-model.md`, Venues and Bars as spaces).
4. **Elicitation.** Swipes for breadth; fit `NOISE_LEVELS`,
   `EVIDENCE_SCALE` and `PAIR_NOISE_SCALE` from logged answers against
   pours. Never swipe on drink names: that measures familiarity.
5. **The Overlap.** Comparing two tastes is built (`compareTerrains`). Next:
   two people in the same bar, discovered through the existing follow graph,
   leading with disagreement. Coasters: a code worth handing out
   (`docs/coasters.md`).
