---
summary: How to test locally, prepare an isolated signed-in Worker, release from main, read production's logs and roll back safely.
read_when: Seeing or testing what someone signed in sees, running or updating the screenshot tests, preparing a preview, changing OAuth or a Worker binding, releasing, logging an error, or responding to a failed deployment.
---

# Cotidal operations

## Start local

Use the pinned tools and fixture checks in [Getting started](../README.md#getting-started).
With no local secrets, the app runs signed out and does not call a billed model
for the tests. With `remoteBindings: false` in the [Astro config](../astro.config.mjs),
local Cloudflare resources are simulated. Do not turn on remote bindings to fix a
local failure. Workers AI bindings are always remote, including in local
development; the fixture suite mocks model calls. Avoid invoking model
features during a credential-free check. Run the browser tests against the
built preview, not the dev server.

## Screenshots

`npm run test:visual` builds, starts the preview and compares the main
screens (`tests/visual/screens.visual.ts`) on a phone, the first
screen of a short one (375×553, the smallest with its browser's bars out) and a desktop with the
images in `tests/visual/__screenshots__/`. Pixels depend on the browser build
and the system drawing them, so the browser runs in Playwright's own image at
the version in `package-lock.json` (`scripts/visual.sh`, Docker), on any
machine and in CI, and any colour difference fails. The fonts are served by
the site, so nothing on the network changes a pixel.

A difference is either a change you meant or a regression. Open the report
(`npx playwright show-report`) to see expected, actual and diff. For a
change you meant, run `npm run test:visual -- --update-snapshots`, look at
the new images and commit them with the change. Upgrading Playwright changes
the browser, so it updates every image: do that in its own commit.

## Practice accounts

`npm run dev:practice` runs the site on `localhost:9003` with a made-up
sign-in, so the signed-in screens can be seen and tested with no real account
and no real writes. Go to `/sign-in` and type a handle; there is no password.

| Handle | Shows |
|---|---|
| `deep.test`, `surf.test`, `both.test` | A member with a taste and a log |
| `quiet.test` | A member with nothing yet, or a bar about to claim |
| `174rich.test` | A claimed bar's dashboard at `/bars` |

They are the people in `src/lib/atproto/sample-people.ts`. What you change is
kept in memory for that sign-in only: signing in again, or restarting, starts
over. Public pages (`/bars/174rich.test`, `/?palate=deep.test`) keep showing the
original records (so `/p/quiet.test` stays a 404 after a pour), and reading pours shared with a bar (`/bars/shared`) needs
real servers, so it says it can't. Add staff by DID: a `.test` handle is refused
there, as on the real site. Real sign-in and saved records are the next section's;
a deployed Worker still needs the isolated preview after it. Reading a menu photo asks
the real model if this machine is signed in to Cloudflare, so leave it alone.

The sign-in is `tests/practice/`, swapped in by its Astro config. Nothing in
`src/` knows about it, and that config refuses to build, so it can't be
deployed. `npm run test:practice` runs its tests, as CI does.

## An account server of our own

`npm run test:accounts` signs in for real with no real account. It starts AT
Protocol's own account server and account directory on this machine
(`tests/account-server/server.mjs`), makes a throwaway account for each test
(`accounts.mjs`), and runs the dev server with the site's own sign-in sent
there (`network.ts`). A test types the password, gives permission, logs a pour
and reads the record back from the account. Everything is deleted at the end.

Use it for what a practice account can't show: sign-in, permission, and what
is written. It is not Bluesky: a feed post is kept on that server and shown
nowhere, and a server's own rules may differ. The account server's address
is under `.zz`, which does not exist, and the test's browser can reach nothing
else outside this machine. The server's packages have their own `package.json`
there, so the site never depends on them; the site's config refuses to build.
CI runs it as a job of its own.

## Isolated signed-in preview

The checked-in [`wrangler.toml`](../wrangler.toml) targets the `cotidal` Worker;
it does not declare a staging environment. This runbook is a checklist for
setting one up, not evidence that a preview or its resources already exist.

1. With the operator's approval, choose a separate staging Worker and HTTPS
   origin. A Wrangler environment with explicitly separate resources is one
   way to set it up. A branch preview is usable only after checking its actual
   binding map. A Cloudflare **Version URL** alone is not isolation: it uses
   production resources ([Version URLs][version-urls]). Put no production
   route or custom domain on the preview. Use its actual HTTPS origin for
   browser sign-in and for assistant endpoints.
2. Create and verify a staging-only `ATPROTO_SESSIONS` KV namespace,
   `AUTH_LOCK` Durable Object in the staging Worker and staging-only
   `SESSION_SECRET` (at least 32 random characters). Set `ATPROTO_ENABLED`
   explicitly in the staging environment; leave production unchanged.
   Do not copy production resource IDs, secrets,
   migration state, test data from production, or an AI Gateway. Leave the AI binding and
   model credentials out of an auth-only staging environment. If a test needs billed
   inference, use an explicitly approved staging-only setup and limits.
   [Wrangler environments][environments] do not inherit bindings or vars.
3. For member MCP specifically, add a **separate staging** `OAUTH_KV`.
   Public `/mcp` works without it. A confidential-client key, if used, must
   also be staging-only and stored as a Worker secret. Do not add `ATPROTO_DB`
   just to test the connector; any D1 migration is separate and needs its own
   staging database and compatibility check. See [MCP](mcp.md#staged-member-connector-mcpme).
4. Check the origin and resources again, then use disposable AT Protocol
   accounts and synthetic content. Worker isolation does not isolate a real
   AT Protocol repository: never test writes with a real account or venue.
   Check guest and signed-in paths, sign-in, account read and device sign-out.
   For member MCP: public `/mcp` still lists read and draft tools; enabled
   `/mcp/me` challenges anonymous access; deny grants, test read-only and
   explicit write scopes, verify what is written and where, and verify that
   revoked credentials stop working. Device sign-out is not assistant
   revocation. Revoke test grants and remove disposable records afterward.
   Use [the AT Protocol rollout checks](atproto-rollout.md) before any
   scope or permission-set change.

## Release from `main`

1. Check the PR's GitHub CI jobs, including the built browser suite. GitHub
   does not deploy. [`wrangler.toml`](../wrangler.toml) names `cotidal` and
   describes the Workers Builds production branch. Before an approved
   release, confirm the actual branch, Worker and active bindings in
   Cloudflare, and record the currently serving version ID and known-good
   Git SHA. Check for a migration or an external write that cannot be rolled
   back with code.
2. Merge only with release approval. Follow the matching SHA in Workers
   Builds and then **Deployments**. A passing GitHub check or build alone
   does not establish that the new version is serving. If the build fails
   before deployment, confirm the previous version is still serving before
   considering rollback. Do not deploy from a review branch.
3. Check the new serving version and smoke-test the front door, guest quiz,
   local menu entry and public MCP in a fresh browser or MCP client. The
   expected member status is `404` while the member connector is disabled.
   Keep account, permission, billed model and PDS write checks in staging
   unless the operator has separately approved a production check.

## Logs

Production keeps what the server logs for seven days (`[observability]` in
`wrangler.toml`): Cloudflare dashboard, Workers, `cotidal`, Observability.
The events are:

| Event | Says |
|---|---|
| `cotidal.error` | What failed, the kind of error and where in the code |
| `cotidal.menu_ocr` | One photo read: outcome, time, tokens, the provider's error code |
| `cotidal.menu_reading` | One reading of the lines we could not place (`docs/generation.md`, Placing any drink), the same way |
| `cotidal.ask` | One question in the search read (`docs/generation.md`, Asking in your own words), the same way |
| `cotidal.account_api` | One member request: route, outcome, status |

Log an error only with `logError` (`src/lib/log.ts`; lint refuses
`console.error`). It leaves out the message, which can quote a handle, a
record or part of a key. Requests themselves are not logged. Cloudflare may
attach the address to an event, without its parameters; a path such as
`/p/<handle>` still names whose map was open. A crash nothing caught is logged
by the platform as it is, message included.

## Roll back

1. Record the bad version/SHA, the last known-good version and the failing
   behavior. Check if the bad release already changed a binding, Durable
   Object class, D1 state, grant or AT Protocol record. Do not delete or
   recreate production resources to force a rollback.
2. With operator approval, use **Workers & Pages → cotidal → Deployments**,
   open the known-good version's menu and choose **Rollback**. Cloudflare
   directs 100% of traffic to that version. See [Cloudflare's rollback
   guide][rollback] for retention and binding limits. If the version is
   unavailable or incompatible with current resources, stop and use a
   reviewed forward fix; do not guess at a resource or data migration.
3. Confirm the active version and repeat the release smoke checks. Check
   actual config and data separately: Worker rollback does not undo KV, D1
   or AT Protocol writes, or revoke grants. If access has to be revoked, use
   the relevant explicit revocation path. Follow up with a reviewed revert
   or fix on `main` so the next Git-triggered release does not reintroduce
   the bad code.

[version-urls]: https://developers.cloudflare.com/workers/configuration/previews/
[environments]: https://developers.cloudflare.com/workers/wrangler/environments/
[rollback]: https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/
