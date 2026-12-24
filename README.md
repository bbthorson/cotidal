# Cotidal

Every palate has a coordinate. Cotidal finds yours, then tells you
what to order.

## What it does

Two axes, **rich to crisp** and **savory to sweet**, make a map of taste. A
short adaptive quiz lays a first hill on it; every drink you rate raises or
lowers the ground around that drink, so your taste becomes terrain, and the
drinks on your high ground are what you should be drinking.

Guests can take the quiz, work with a typed or pasted menu and log pours on
this device. Signed-in quiz answers and ordinary pours are written to **your
own** AT Protocol repository, not ours. An eligible pour can instead be
shared with a claimed bar. See [the data model](docs/data-model.md#what-stays-on-the-device)
for what is saved and who can see it.

## Stack

| | |
|---|---|
| Framework | [Astro 7](https://astro.build/), server output |
| Hosting | [Cloudflare Workers](https://developers.cloudflare.com/workers/) (`@astrojs/cloudflare`) |
| UI | [React 19](https://react.dev/), an island on `/` for the interactive map and one on `/questions`; the guest front door at the same address is script-free. [Tailwind 4](https://tailwindcss.com/). |
| Identity | [AT Protocol](https://atproto.com/) OAuth (`@bbthorson/atproto-cf-auth`) |
| Drink data | `src/lib/drinks/data.ts` (positions on the map), `src/content/drinks/` and `src/content/regions/` (prose) |
| Model | [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) through [AI Gateway](https://developers.cloudflare.com/ai-gateway/), at the edges only ([docs/generation.md](docs/generation.md)) |

Cloudflare Workers Builds releases the production Worker from `main`.
[GitHub CI](.github/workflows/ci.yml) checks code and runs tests; it does not
deploy. See the [operations runbook](docs/operations.md) before testing with
a signed-in account, releasing or rolling back.

The routes, and what each promises, are in [docs/routes.md](docs/routes.md).
How the code is laid out is in [AGENTS.md](AGENTS.md).

## Getting started

From the checkout root, use the Node version in [`.nvmrc`](.nvmrc) and the
npm version in [`package.json`](package.json) (`packageManager`). With `nvm`
and the current pins, a fresh checkout looks like this:

```bash
nvm install
nvm use
npm install --global npm@11.20.0
node --version
npm --version
npm ci
npm run dev
```

Open `http://127.0.0.1:9002`. The signed-out app and the fixture tests need
no Cloudflare account, credentials, AT Protocol account or model key. Keep
the adapter local. For local OAuth testing only, copy
[`.dev.vars.example`](.dev.vars.example) to the gitignored `.dev.vars`, use
a fresh local-only `SESSION_SECRET` (at least 32 random characters), and open
the exact `127.0.0.1` origin rather than `localhost`. `ATPROTO_ENABLED` is
already set in the base Worker config; restart after changing local vars.
Test with a disposable AT Protocol identity, not your usual account. Do not
copy production secrets or test real account writes from a local checkout.

### Scripts

```bash
npm run build      # production build
npm run lint       # ESLint, including the token and copy rules
npm run typecheck  # lexicons + astro check + tsc
npm run lexicons   # validate lexicon schemas against Zod and the reference parser
npm run knip       # unused files, dependencies and exports
npm run check      # lint + typecheck + knip
npm test           # unit tests, then a production build and browser tests
npm run test:unit  # logic tests (Vitest, tests/unit): no server, seconds
npm run test:e2e   # build, then pages and routes (Playwright) against the preview
npm run images     # regenerate icons and share cards in public/ (after a build)
```

For the first browser run, install Playwright's Chromium with
`npx playwright install chromium` (`npx playwright install --with-deps chromium`
on a supported Linux CI image that needs system libraries). To run the same
checks as GitHub CI: `npm run check` and `npm test`. For one file, use
`npm run test:unit -- tests/unit/drink-content.test.ts` or
`npm run test:e2e -- tests/landing-static.spec.ts`. The `test:e2e` script
sets `CI=1` so Playwright uses `npm run preview` after building. A bare
`npx playwright test` without `CI` runs against the dev server, where
React's development build on workerd has server-rendering failures.

The suite needs no model key: nothing in the quiz calls a model, and model
boundaries are mocked. In sandboxes without a matching browser, set
`PLAYWRIGHT_CHROMIUM_PATH` and `PLAYWRIGHT_NO_SANDBOX`; set
`PLAYWRIGHT_SKIP_WEBSERVER` to test against a server you started yourself.

**Running the suite from an AI coding agent:** Astro 7 detects agent
environments and starts `astro dev` and `astro preview` in the *background*.
Playwright waits for a long-lived process, so it sees the server exit
immediately and reports "webServer exited early". Setting
`ASTRO_DEV_BACKGROUND` and `ASTRO_PREVIEW_BACKGROUND` (to any value) turns that
detection off:

```bash
ASTRO_DEV_BACKGROUND=1 ASTRO_PREVIEW_BACKGROUND=1 npm run test:e2e
```

In Claude Code on the web, `.claude/hooks/session-start.sh` sets both. This
does not affect CI or a normal terminal, where no agent is detected.

## Docs

Each doc opens with front matter saying what it covers and when to read it,
and each topic lives in one of them. Start with [AGENTS.md](AGENTS.md) before
changing code.

- Building: [design-system](docs/design-system.md),
  [generation](docs/generation.md), [sensory-science](docs/sensory-science.md)
- Product: [brand](docs/brand.md), [routes](docs/routes.md),
  [map-first](docs/map-first.md), [coasters](docs/coasters.md)
- Records and network: [data-model](docs/data-model.md),
  [lexicon-adoption](docs/lexicon-adoption.md), [mcp](docs/mcp.md),
  [drink-sources](docs/drink-sources.md)
- Operating: [preview, release and rollback](docs/operations.md),
  [AT Protocol rollout checks](docs/atproto-rollout.md)

## License

Private
