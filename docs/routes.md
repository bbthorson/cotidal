---
summary: Which routes exist, what each promises, who it works for cold, and why the roadmap runs in its order.
read_when: Adding or promoting a route, deciding what a stranger sees, or reordering the roadmap.
---

# Routes

How a route looks and sounds is `docs/brand.md`; this is which routes exist
and why.

## The front door asks one thing

`/` is the map in action, a made-up palate gaining ratings and labelled as a
sample, and a card that says what this is. Its one button is **See how it
works**. Sign in is in the app bar, there on every page for whoever is coming
back, and is never a second button: a stranger has nothing to keep yet. Two
quiet links go to a real menu (`/?menu=1`) and to the map as it is.

**How it works shows the problem before the answer** (`/how-it-works`). It is a
made-up bar's menu as a bar prints it: names, ingredients and prices, nothing of
ours and no map. The menu is written to be hard to read (`sample-bar.ts`), since
names and ingredients say little of taste, and that is what we are for. Its button
opens the same menu in the app with two questions about flavor over it
([A first guess](design-system.md#a-first-guess)), and there every drink says how
it tastes. Reading the two one after the other is the argument.

Under that menu are three steps and one trust line (only your answers and ratings
move your point; no AI model does), with the whole account folded beneath them
for whoever wants the rules.

**There are two ways in, and they meet at a first guess.**

| | From a bar's menu | From the home page |
|---|---|---|
| They want | A drink now | To see what this is, or to map their taste |
| First | That bar's menu, to read; two questions are offered, never forced | The map in action, then a made-up bar's menu that is hard to read |
| After two answers | The menu, ranked, and a pick, said to be a first guess | The same, on the sample |
| Then | Pick it, or answer a few more | Use a real menu, or keep building the map |

**It is the front door only for a stranger.** The front door and the app
were one page in two states, so they share one address. Whether there is a
taste to draw decides: a member has one (the session says so), and so does a
guest whose device holds a coordinate (a presence-only cookie,
`src/lib/device-presence.ts`, since the coordinate itself never leaves the
device). Anyone else, arriving with no parameter, gets the front door; any
parameter (`?drink=`, `?q=`) is a question for the app. The server
decides, so nothing flashes and a stranger's page stays script-free.

Signing in keeps your taste across devices and makes your public map
available. You can take the quiz, log on this device, and type or paste a
menu without an account or location permission. Reading a menu photo
requires sign-in. [Public MCP](mcp.md) can read published data and draft a
link without signing in; its separate member connector is staged, not live.

**Candidate features are routes, not front-door tiles.** A front door with six
equal choices is a portal, not an argument. Routes live in the footer until
one earns promotion.

## The screens

| Screen | For | Reached from |
|---|---|---|
| **The map** (`/`) | Everything: your terrain, every drink, and the card (search, your menu, a bar's menu, a drink, your pours) | Header, Menu, the front door |
| **Rating** (in the card) | One pour, rated | A drink's rating row, a waiting pick, a chat's draft link |
| **How it works** (`/how-it-works`) | A menu that is hard to read, then what we do about it; the whole account of how answers and ratings count | The front door's button, the foot of Your pours |
| **The questions** (`/questions`) | Placing the coordinate; later, adding to it | A first guess, a drink's page, the foot of your list, Reset your taste |
| **Your link** (`/p/<handle>`) | What a friend sees; choosing a drink for both of you; comparing | Menu (Your pours), a link someone sent |
| **Reset your taste** (`/reset`; a guest's in the card, `/?pours=reset`) | Changing or clearing what the map is drawn from ([design](design-system.md#reset-your-taste)) | The foot of Your pours |
| **Connections** (`/connections`) | What can use the account: assistants, posting, Cotidal's own access | Menu |
| **A drink's page** (`/drinks/<slug>`) | SEO/AEO and a link to send; not in the navigation | Search, links |
| **For bars** (`/bars`, `/v/<handle>`) | What a bar gets, and claiming one; once claimed, its dashboard ([design](design-system.md#one-row-that-opens)); a claimed bar's menu as pins | Footer |
| **A bar's site** (`/bars/<handle>`) | The same records as the bar's own page, for its guests ([design](design-system.md#the-bars-site)). `/bars/174rich.test` is a made-up one | The bar gives it out; `/v/<handle>`; the example from `/bars` |
| **Shared with your bar** (`/bars/shared`, `?bar=<handle>` for staff) | What patrons shared with a bar, read fresh; members only | `/bars#space`, the link a bar sends its staff |

## Destinations and gated actions

| | Works cold? | Routes |
|---|---|---|
| **Destination** | Yes: no account, location or camera | `/`, the map (a drink, a region), a drink's page, the questions, `/p/<handle>` |
| **Gated action** | No: needs an account, a place or people | Photograph a menu, claim a venue, compare with people you follow |

**A gated action is never the front door.** It fails for exactly the person
who just arrived. Reach it from inside, or from a link someone was sent.

## The reading path

A region is a way to narrow the drinks, so it is a filter on the map
(`/?region=<id>`), not a page, and the map is the list of drinks, so there
is no `/drinks`. A region's card has four parts from four places: what it is
(`src/content/regions/<id>.md`), what it says about you (one template in
`copy/`, describing what the product does and nothing more), its drinks (from
the map) and what they share (counted from their ingredient lists).

### Search and authored drinks

Use `/drinks/<slug>` as the canonical search page for an authored drink.
Greyhound and Negroni are the working examples: the route has a drink title,
summary, recipe and `Recipe` structured data in the initial HTML. Keep the
interactive `/?drink=<slug>` view. It can already render the same prose on
the server, as Greyhound does, but currently uses the generic map title and
home canonical rather than recipe metadata. A catalog-only drink has a map
point, not automatically a recipe page. Mexican Martini is an example: the
map view opens, but there is no authored `/drinks/mexican-martini/` route.

**Deployment check, Dec 20, 2026:** The Workers origin served `robots.txt`
and `sitemap.xml`. The robots sitemap URL and all 116 listed URLs (113 of
them drink pages) named `cotidal.app`, which returned NXDOMAIN on public
DNS at that check. The 113 are authored routes, not the full drink catalog.
Some configured social image URLs also name that domain. This is a public
routing and discovery check, not proof of what a search engine has indexed.

**Open:** choose the production host. Then check that robots, sitemap,
canonical and social URLs agree on it, with one successful, self-canonical
route per authored drink. Keep catalog-only map views and filtered feeds
out of the recipe sitemap. Do not create a page from a bare venue-and-drink
match; a distinct venue-confirmed offering needs a stable identity and
original content before it is a candidate for its own search page.

## The return visit

**Drink → log → the map changes.** That loop is why `/` is the one screen
and rating lives in its card. A guest pour is stored on the device, and so is
a guest's rating from memory; a member's is a public record. A
signed-in pour normally goes to the member's public repo. At a claimed bar
that accepts shared pours, the drinker can choose the bar instead; that is
not a public fallback or a feed post. See [record audiences](data-model.md#what-stays-on-the-device).

## The supply side

**A bar publishing its own menu to the protocol is the most valuable thing
this product offers a non-drinker**, and the cheapest, because the protocol
does the hard part: claiming is signing in as the bar, menus are signed posts, and
authority comes from the signing repo, so a patron's copy is a sighting and
the bar's is the menu. What a bar gets straight away is a site: most small bars
have none, or an Instagram page, so the claim asks for no domain. **A bar that claims itself in two years lights up
every old log at once**, because reconciliation happens in the app view
(`docs/data-model.md`). The business case: `docs/data-model.md`, Venues.

A patron can photograph a menu to get a recommendation, which publishes
nothing, then choose to post the photo to their Bluesky; a claimed bar can
show it on its page. [Finding photos by bar](map-first.md#where-a-bars-menu-comes-from)
is planned, and not required for a venue to publish its own menu.

## Friends

The first feature that genuinely needs identity, and the one that makes the
AT Protocol load-bearing: *your palate is comparable to your friends'* is a
reason to sign in; *your palate is portable* is not.

- **Discovery comes from the follow graph,** not a second graph built here:
  no invites, no address book.
- **A social surface with nobody on it is worse than none.** The first
  version is worth opening alone, with overlap as enrichment.
- **Compare maps, never rank palates** (`docs/data-model.md`).

**Built:** `/p/<handle>` (or `/p/<did>`) works cold: a stranger sees the
person's terrain and menu. A friend's link is mostly opened to choose something
together, so its button is **Find one for both of us**: the list for the two of
them, after two questions if the reader has no taste yet, ending in a drink to pick. A signed-in visitor
is compared with it (`compareTerrains`): shared top ten, where they part,
one for both. On your own link, people you follow who have a map are listed
to compare with. "Share to your feed" links by DID, since handles change and
posts are never rewritten. The copy field on your own map
prefers a currently verified handle. The permanent copy option, canonical
URL and printed codes still use the DID. DID URLs never redirect to a handle.

## The name

Cotidal lines join the points on a chart that share a phase, which is what
the product finds between two palates. The name, domain and NSID namespace
are one answer (`app.cotidal.*`, real once `cotidal.app` is registered).

## Build order

The roadmap is in `AGENTS.md`. Why its order:

- **Namespace first:** records signed under it spread and can't be renamed.
- **Menu capture and venue claim together:** two halves of one corpus.
- **Elicitation** once there are logged answers and pours to fit against.
- **Friends last:** an empty social surface is worse than none.

Every model route is already gated, metered and has a fallback
(`docs/generation.md`), which had to be true before any route was promoted.

## Account API responses

`GET /api/me` loads the member's map, latest quiz, recent pours and ratings
from memory in one request. `GET /api/me/pours` refreshes only the ledger. Both responses are
private and never cached by intermediaries:

| HTTP | `status` | What it means |
|---|---|---|
| 200 | `ok` | The read succeeded and returned account data. |
| 200 | `empty` | The read succeeded; the requested account data is absent. |
| 401 | `signed-out` | There is no verified browser session. |
| 503 | `unavailable` | The session couldn't be restored, or a required account read failed. This isn't evidence that the account is empty. |

The map keeps its last device copy on failure and does not migrate guest
drafts, pours or ratings from memory into an account until it can read the account successfully.
The `cotidal.account_api` event records a fixed route name, outcome, HTTP
status and optional failing section, for these reads and member writes. It
does not include identifiers, request URLs or bodies, cookies, or upstream
error contents. No logging sink or deployment setting is changed here.
