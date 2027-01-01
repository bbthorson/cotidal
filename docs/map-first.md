---
summary: The decisions behind the map (fixed background, one card, taste as terrain, the URL vocabulary, comparing) and the open design for menu sightings.
read_when: Changing what the map draws, its URL parameters, how a taste or comparison is described, or menu capture beyond the device.
---

# Map first

Decisions made with the owner. How the map and card look and behave today is
`docs/design-system.md`; the code is `AGENTS.md`.

## Decided

1. **The map is the background and never moves.** What changes is what is
   drawn on it. No panning, no camera flights; zoom can wait.
2. **One map, no views to switch:** your terrain, your pours (filled at 7+,
   rating beside the name), what you rated from memory (a fine ring), and a chosen set of other drinks as rings
   (below, What the map draws).
3. **One card for everything else**, including rating. No dialogs.
4. **A menu is the bar's only once the bar publishes it** (below).
5. **A bar is a filter on the map, found by name**, never a street map.
6. **Taste is terrain, not a point** (below).
7. **The map is every page's layout**, drawn by the server with no script.
8. **There is one map** ([design-system.md](design-system.md#the-one-map)): the
   same base on every screen, with a taste and the view's drinks on it. A page
   with nothing of yours draws no terrain, never one that isn't yours: hills
   behind a Negroni would read as a verdict.
9. **The questions are a page on the same map** (`/questions`), since people
   come back to them; the map draws the ground their answers make.

Why: the product's answer is a place ("which way and how far"), a bar's menu
reads best as pins, and even a chosen set of drinks can only be named with
the whole width of a phone.

## What the map draws

**The library always holds more drinks than the map shows.** Density is
never solved by holding the library back: a view draws its own drinks, chosen
by one function (`drawnDrinks`, `src/lib/map/drawn.ts`;
`tests/unit/map-drawn.test.ts`).

- **Nothing to filter by:** the staples (`STAPLE_SLUGS`), the drinks most
  people know or would be asked about, spread over all four regions and
  every kind of drink, no two at one point. A drink is a staple for being
  ordered, not for being good.
- **A filter** draws its drinks instead of the staples: a search while it
  finds drinks (by name, alias or what is in them, so "mezcal" draws every
  mezcal drink), a region, a drink type, the edge of what you know
  (`lens=explore`), a comparison (`with=`, a table): where the two part,
  the one for both, and the table's picks (`comparedDrinks`; on `/` and
  on `/?palate=…&with=…` alike). One that holds more than
  `MAX_MARKS` keeps its staples first, then its highest on your ground
  (`capMarks`).
- **What to try next** is numbered over whatever would be drawn without it: the
  staples, or a filter's drinks.
- **A bar's menu** draws its pins and nothing else.
- **Always, whatever the filter:** the open drink, your pours, and the drinks
  a view names (a drink's neighbours, your menu).

A drink not drawn is not drawn at all, not faded: a speck still crowds. It
is one search away, and opening it draws it.

Still open: search on every map page (only the app has it); a drink tapped on
a static page's map going to its page; `?palate=` on a drink's page (needs
per-request rendering, cached at the edge).

## The map's address

**The path picks the card; the parameters pick what the map draws.** The path
is what is indexed and is canonical (`Base`'s `canonical`); parameters only
change the drawing. Read and written only by `src/lib/map/map-url.ts`
(`tests/unit/map-url.test.ts`).

| Parameter | The map draws |
|---|---|
| *(none)* | Yours: your account, or this device |
| `drink=<slug>` | That drink marked, its card open |
| `brand=<slug>` | With `drink=`, that card opened as one of its brands (`drink=hard-seltzer&brand=white-claw`), which a rating keeps |
| `palate=<handle or DID>` | Someone else's terrain, read-only |
| `with=<handle or DID>` | A second taste as terracotta contours, to compare, and to choose a drink together |
| `region=<id>` | That region's drinks, named in the card |
| `pours=1` | Yours, with a guest's pours in the card; a member goes to their own link |

They combine (`/?palate=alice.bsky.social&drink=negroni`). A person's
canonical path is `/p/<handle>` by verified handle, else `/p/<did>`; printed
codes use the DID. Values are checked, never guessed; anything else is
dropped. Someone else's palate never writes to your device, and you rate only
on your own map.

A taste is computed from its author's records (latest quiz, up to
`MAX_POURS` pours), never stored: the record holds what they said, and the
terrain improves when the model does.

## Your taste as terrain

Why not a point: someone who rates ten drinks 9, half in the Deep and half in
the Surf, ends near (0.7, 0.0) under `applyPour`, nearest to Hazy IPA, with
every drink they loved 8–11 points away. The terrain keeps two hilltops,
(−6.5, −6.5) and (7, 5.5), ranks every 9 above Hazy IPA, and keeps the
questions' hill at (1, 0) because nothing contradicts it.

**What a screen says about a drink** is the reason, not a score: "near your
Negroni (9)" (`evidenceAt`), or "near where your answers put you"; which way
and how far are measured from the nearest hilltop. A person is described by
which ways their hills lean, never by one region; the regions name parts of
the map.

Tunings so far: a rating is partly about the drink itself, so one dislike
sinks that drink, not its corner (a heavy-tailed reading didn't help); and a
rating carries less to another kind of drink. A drink
rated from memory shapes the ground more gently than a pour
(`docs/data-model.md`, Pours and recollections), and its reason says so: "near
your Negroni (9, from memory)".

**Fog is what we don't know** (`src/lib/palate/fog.ts`). It is the
terrain's own uncertainty, not a second model: clear where a pour has been,
thick where nothing rated is near. The questions place a hill but clear
nothing, so a new map starts all fog. It is not drawn: broken lines over the
guesses covered most of a new map and made it hard to read, and faint ground
already says it. On screen it is "filled in", never "fog". The same measure
picks which drinks to ask about (`mostTelling`), so the ones offered are the
ones that clear the most, and gives the share of the map that is clear,
counted where there are drinks. In a simulation, eight of the drinks offered,
rated from memory, clear about 37%, and twenty-four about 67%.

Still to decide: a drawing for the track as the ground changing; whether
answers that disagree are broad taste rather than noise; and whether old
pours should fade.

## Comparing

A drink is a point, a person a set of points and a region a quarter of the
map, so comparing with any of them is one function (`compareWith`, `src/lib/palate/compare.ts`; `Comparison.tsx`),
saying three things from the taste's nearest hill:

- **Which way** to the drink, to the person's highest hill, or to the region's
  nearest edge (`wayTo`).
- **Whether it is reached for:** at `REACH_FOR` or higher and not avoided;
  for a person, how many of their top ten are shared; for a region, how many
  of your top ten are in it.
- **What is behind it:** the taste's own ratings.

A person adds where the two part (`compareTerrains`): what each would reach
for that the other wouldn't (at least a point higher on their ground), and
one for both. Two people who agree get no invented contrast. A height decides
"reached for" and is never shown. `/p`, `/?palate=` and the chat tools'
`compare_palates` all say the same. Signed in, someone else's map is read from
yours (**On your map**); otherwise the second person is read from the first.

## Where a bar's menu comes from

Built: anyone can type or paste a menu, and signed-in members can scan a
menu photo (`POST /api/menu/capture`). The person reviews what was read;
the working menu stays on the device. After a scan, **Post this photo** puts
it on their Bluesky. A claimed bar can publish its own menu, and show
patrons' photos of it. Not built: finding photos by bar, or drawing a
patron's photo as pins for anyone else.

| State | What exists | On the map |
|---|---|---|
| No known menu | Nothing | Empty, so on a phone the card comes up over it, with ways to add the menu |
| From patrons' photos | Posts carrying `app.cotidal.menuPhoto`: the photo, the bar, the drinks read off it | Planned: pins, not confirmed |
| Confirmed | The venue's own `app.cotidal.menu`, signed by the DID its domain proves | Pins, confirmed |

- **A photo is an ordinary Bluesky post** (`menu-photo.server.ts`), the
  photographer's own, with one more field saying whose menu it is and what
  they agreed to. Not a second record beside the post: two would drift, and
  this way deleting the post withdraws the photo everywhere.
- **Scanning is private; posting is its own step** (`PostPhoto.tsx`), which
  says the photo becomes public and that the bar may show it
  (`venueMayShow`). The browser re-encodes the photo first, which drops the
  location a phone writes into it.
- **Credit by default.** The bar's page says "Photo by @handle", linking the
  post, unless the photographer unticked it (`creditAuthor`). The post is
  public under their account either way.
- **The bar chooses, one photo at a time** (`/bars#photos`,
  `venue-photos.server.ts`): it pastes the post's link, and its venue record
  keeps a `strongRef` in `menuPhotos`, never a copy. Each time the page is
  drawn the post is read again and must be the version approved, posted for
  this bar. A bar with an account is tagged in the post, so Bluesky tells it.
- **Other listings get a link, not the photo.** A bar uploading a patron's
  photo to Google would carry the bar's name, so `/bars` suggests linking its
  site (Google's menu link, OpenStreetMap's `website:menu`), and the
  photographer is offered Google Maps to upload it themselves.
- **Confirming is publishing.** The bar publishes its own menu; nothing
  anyone else wrote is edited.
- **A model can transcribe or classify, not make a map coordinate.** The
  person checks the lines before saving, and placement is deterministic.
  See [generation](generation.md) for the signed-in model path and fallback.
- **A guest can't scan a photo:** the capture API requires a member session.
  Typing and pasting do not use that photo allowance.
- **The index** of photos by bar, not built, is a cache of public records (D1 or KV
  for Cotidal's own writes; the firehose for other apps'), never the source.
- **Which bar:** a typed name is only `venueRef.entity.name`; with a
  position (bars near you) the photo also carries `venueRef.address` as
  `community.lexicon.location.geo`, and the bar's confirmation settles it. A bar may show a photo
  posted for its account or, where none was named, for its name.

Open question: should guests get a photo allowance?
