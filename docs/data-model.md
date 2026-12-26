---
summary: The entities and every app.cotidal.* record, unclaimed references and reconciliation, menus as signed posts, why ratings never attach to people, the namespace; venues (what bars get, claiming at two levels, the commercial model); and bars as atproto Spaces (app.cotidal.bar, what is built, what is left to wire).
read_when: Adding or changing a lexicon or record; referencing a venue, maker or recipe; working on /bars, /v/<handle> or venue verification; touching spaces.ts or sharing a pour with a bar.
---

# Data model

Schemas: `src/lib/atproto/lexicons/`, checked by `npm run lexicons`. Worked
examples: `docs/lexicon-adoption.md`.

## The entities

| Entity | Has an account? | What it is |
|---|---|---|
| **Rater** | Yes | The person drinking (`palate`) |
| **Drink** (a Negroni) | **Never** | Folklore: a slug in an open catalog |
| **Recipe** (a Penicillin spec) | Eventually | The authored, ownable work |
| **Producer** (a cidery) | Eventually | Whoever makes what is sold under their name |
| **Venue** | Eventually | A business, which owns a domain |
| **Maker** | Eventually | A person who poured it |
| **Pour** | No: it *is* the log | This drink, this bar, this night |

No account may own a drink category: that would be a land grab. What a
creator claims is their **spec**. Two bars' Negronis are two
`app.cotidal.recipe` records in two repos, never an NSID per bar; that both
are Negronis is `slug: "negroni"` (`app.cotidal.defs#drinkSlug`, shared by
recipe and pour). The family is derived, never stored. Where an author gave
no slug, the app may recognise a spec by its build, but that inference stays
in the app, never in their record.

## Referencing what has no account yet

Every non-rater entity uses `app.cotidal.defs#entityRef`:

```jsonc
{
  "name": "Attaboy",            // always written
  "domain": "attaboy.nyc",      // the reconciliation key
  "did": "did:plc:…",           // only once claimed
  "uri": "at://did:plc:…/…"     // only once claimed
}
```

**Never write a reference you can't write today.** The weak half is always
there; the strong half appears when it exists ([the hybrid of the
authoritative and unauthoritative patterns][refs]). Reconciliation happens
**in the app view, never by rewriting records**: they are signed by their
authors. The app view maps `domain → DID` at read time, so a bar that joins
in two years lights up every old log at once. Handle-as-domain is the proof:
publishing `app.cotidal.venue` at rkey `self` under `attaboy.nyc` *is* the
claim.

**A producer is named the same way** (`drinkRef.producer`), for a drink sold
under its maker's name. The slug still says what kind of drink it is; the
producer says whose. The pour form asks **Who makes it** of anything but a
cocktail the map knows, filled in when the drink's name begins with a producer
in `src/lib/drinks/producers.ts`, so the record holds a name the drinker saw
and could change. The listed domain goes with that name. Logged from chat, a brand
keeps the words it was named in and brings its producer (`loggedName`). A
one-tap rating, from memory or as a pour, keeps the brand on the card it was
tapped on (`brand=` in the address) and its producer. A drink picked from a
bar's menu keeps the name it is printed under there, a brand or not ("Lambrusco
di Sorbara"), beside its slug. It is still one drink on the map: ratings under
every name count for its kind.

## Borrowed vocabulary

Places are `community.lexicon.location.*` (`address`, `geo`, `fsq`,
`hthree`), so other apps agree which place is meant. We reference that
namespace; we can't define in it (it belongs to the Lexicon Community).
Nothing comparable exists for menus, drinks or reviews yet; a general review
primitive is worth proposing upstream.

## Menus are posts

- **Never edited, only re-published,** so history is free.
- **Authority is the signing repo, not a field.** A menu in the venue's repo
  is its menu; in a patron's, a sighting. There is no `official` flag to
  forge. The current app reads the claimed venue's menu. A patron's photo is a
  [post with a field on it](map-first.md#where-a-bars-menu-comes-from), not a
  menu record; consensus across sightings is planned.
- **Sightings are evidence:** `capture` says how one was obtained, and
  agreement across observers is the confidence signal.

## Ratings attach to works, never people

A rating describes **the drink**. `#credit` has exactly two fields,
`entity` and `role`: there is nowhere to score a person. A maker's portfolio
is a pull, computed from their recipes' reception. **Count adoption, not
average approval:** "poured at 12 bars, reordered by 61%" is a credential,
"3.1 ★" a humiliation (`wouldOrderAgain` exists for this). Aggregate at the
recipe, across every bar: one bad pour has a dozen causes that aren't the
recipe or the person.

> Public repo ratings could be used by a third party to build the
> leaderboard we decline to build. Our lexicons have no person-score field
> and our app view ranks no humans. That is a commitment.

## What stays on the device

The palate carries a 5D preference state and its uncertainty
(`docs/sensory-science.md`). How much someone drank and how long since they
ate normalise a rating on the device and are never in a record. Guests keep
their pours, what they rated from memory and their finished questions' answers
on the device. While the questions run, the answers so far go to
`POST /api/questions`, for a guest and a member alike, which works out the next one and
keeps nothing. With sign-in, an ordinary pour is published to
the member's public repo; a pour the drinker chooses to share with an
eligible bar goes to its permissioned Space instead. [Bars as spaces](#bars-as-spaces)
explains who can read it. Posting to a feed is a separate action.

## Namespace

`app.cotidal.*`, real once `cotidal.app` is registered. If the domain ends up
elsewhere, rename the lexicon files and the constants in `records.ts`;
`npm run lexicons` enforces one namespace, so a rename can't half-happen.

## Records

Every record Cotidal defines. Other docs link here rather than repeat it.

| NSID | Key | Holder | Purpose |
|---|---|---|---|
| `app.cotidal.palate` | `self` | Rater | Coordinates, 5D state and covariance, aversions, vibe tags (hundredths) |
| `app.cotidal.pour` | tid | Rater | A check-in: 9-point hedonic and gLMS ratings, CATA notes, what was served |
| `app.cotidal.recollection` | tid | Rater | How they remember liking a drink, with no occasion ([Pours and recollections](#pours-and-recollections)) |
| `app.cotidal.elicitation` | tid | Rater | Every answer in force, kept to place the coordinate and refit the response model later. Answering more writes a new record with the earlier answers in it; `since` is when ratings start to count on top of them |
| `app.cotidal.menu` | tid | Venue or patron | An immutable menu snapshot |
| `app.cotidal.recipe` | tid | Author | An authored spec: technique, credits, stimulus |
| `app.cotidal.venue` | `self` | Venue | A bar's details, its site's look, and its current menu |
| `app.cotidal.maker` | `self` | Maker | A professional profile linking recipes |
| `app.cotidal.bar` | space, `self` | Venue (authority) | A claimed bar's permissioned space (Bars as spaces, below) |
| `app.cotidal.defs` | — | — | `entityRef`, `venueRef`, `drinkSlug`, `drinkRef`, `stimulus`, `credit`, `price` |

### Pours and recollections

A pour is one drink, drunk once. A drink rated from memory is an opinion, so
it is a record of its own rather than a flag on a pour: a pour always means
something was poured, and the log, the track, bar figures, public feeds and
bar spaces never have to ask. Both use the same rating
(`app.cotidal.pour#rating`), so they can be compared.

- **The score is never changed.** An 8 from memory is an 8. What is lower is
  how firmly it is held: `RATING_SD` (`src/lib/palate/ratings.ts`), 1 for a
  pour and 2 for a memory. Remembered as a 9 and then rated 4, a drink stands
  at about 5.
- **One opinion per drink.** A newer recollection stands in place of the
  older one (`currentRecollections`), which is not edited. A pour speaks for
  the drink over any memory of it (`settledOf`), and the memory stays, as
  weaker evidence.
- **It shapes the ground, not the point.** Terrain, menus, comparisons and
  reasons read it; `applyPour`, the coordinate and the track do not.
- **Always public** in a member's repository, like an ordinary pour. It is
  never shared with a bar, because it says nothing about one.

The 2 is a judgment, not a measurement. Drinks remembered and later poured
are what will measure it.

### Removing ratings and resetting

A member can delete one pour, or one drink rated from memory, from the log on
their own link, and more at once on `/reset`: their memories, their pours, or
everything Cotidal keeps about their taste. Nothing else of theirs is deleted.

- **The palate goes back with a pour.** The palate record holds what the pours
  did, so the track is replayed without it (`withoutPours`) and the palate
  and the deletion are one commit. What it switched on in "what you avoid"
  goes too, unless the questions or another pour said the same.
- **Never a guess.** A pour from before the latest questions moved nothing
  that is left, and a track that doesn't add up can't be replayed. The pour is
  deleted, the coordinate stays, and the page says so. With every pour gone
  the answers alone say where someone is, so then it need not add up.
- **A drink rated from memory goes with every older memory of it**, or one of
  those would speak for the drink again. No coordinate moves.
- **Changing what you avoid** edits the palate's `aversions` and nothing else.
- **Clearing everything** deletes every pour, recollection, set of answers and
  the palate. The bar records of someone who runs one are not about taste and
  stay. A long log takes several commits (200 deletions each), the palate in
  the last, so one that fails partway can be tried again.
- **Nothing on the device brings it back.** Once an account has its own palate,
  pours or memories, a guest's still waiting on the device are dropped
  (`useMemberData`), and a palate gone from the account goes from the device.
- **A pour shared with a bar** is deleted from that bar's space first. The bar
  may have read it already.
- **A Bluesky post of a pour stays**: the pour has no reference to its post, and
  the page says so before anything is deleted.
- **It asks for delete** on these four records (`app.cotidal.authTaste`);
  today's broad sign-in already has it, and so does the bar-space scope.

A guest's is the same on the device (`guestWithout`, `resetGuest`).

## Venues

The supply side: why a bar publishes to an open sensory protocol rather than
renting from Yelp, Google Maps, Untappd or a QR portal. Examples:
`docs/lexicon-adoption.md`; a bar's private space: Bars as spaces, below.

### The problem

Gatekeepers charge bars to defend their own brand searches and reduce craft
drinks to star ratings about the coat check. Menus rot in PDFs, photo uploads
and proprietary QR systems. Bars that invent modern classics get no
attribution for the thousands of bars that pour them. Reaching followers
means paying to boost posts.

### What a bar gets

1. **A site.** Many bars have no website, or an Instagram page. A claim gives
   one at `/bars/<handle>`: menu with prices, hours, address, links, a photo
   and a color (`look`), all drawn from the bar's record, so any other site
   can draw it too. How it looks: [design-system.md](design-system.md#the-bars-site).
2. **The menu as a canonical publication.** Publishing writes a signed,
   immutable `app.cotidal.menu` to the venue's repo; it can render on the
   bar's own domain and syndicates across the network. The app view places
   each drink on the map through `matchDrink`: the bar asserts no
   coordinates. It can show patrons' photos of the menu beside it, credited.
3. **Palate intelligence.** Aggregated, anonymous patron tastes: who the
   audience is ("52% of your logged patrons sit in The Deep; 15% of your list
   does"), unmet demand, and reorder rates (`wouldOrderAgain`) instead of
   stars. Patrons share pours with the bar alone through its space.
4. **Proof of influence.** With `recipe`, `maker` and `venue` records, a
   bar sees where its specs are poured ("34 bars, 8 cities, 1,100 pours"),
   verifiable reach for sponsorships and allocations.
5. **Direct reach.** A bar is its own AT Protocol account; menu drops and
   guest shifts reach patrons who follow it, with no ad tax.

Standard.site pairs with this: `site.standard.publication` (served at
`/.well-known/site.standard.publication`) for the bar's site, and
`site.standard.document` for a menu release or announcement.

### Publishing

`/bars` opens with what the bar has saved (`readOwnBar`) and writes back only
what changed (`publishVenueAndMenu`): an unchanged menu keeps its snapshot, an
emptied field comes off, and whatever the form doesn't show stays. The form
carries the record's version, so it can't save over a change made since. A
menu line may carry a price, in the currency of the bar's country
(`menu-price.ts`), and `## Section` starts a section. The photo is made
smaller, and loses its location, before it is uploaded (`venue-look.server.ts`).

### Verification

**Level 0, built: an account says it is the bar.** A venue record at `self` is
a claim, and needs no domain. Until one is matched, the bar's site names the
account behind it, says Cotidal hasn't checked it, and is kept out of search
engines, so a stranger can't pass for a bar there.

**Level 1, built: the domain matches the DID** (`venue-verify.ts`). The
bar's website domain resolves to its DID, as its handle (DNS
`_atproto.<domain>` or `/.well-known/atproto-did`) or via CNAME to
Cotidal's edge. `/bars` checks a website against the signed-in DID before
saving it. Every sighting and pour that named the domain reconciles to it. Later:
the edge serves the bar's Standard.site publication, and its site at its own
domain.

**Level 2, later: a postcard.** A domain proves the website, not the street
address. A postcard with a one-time code proves the claimant is at it.

### Commercial model

- **Free:** the claim, a site at a Cotidal address, syndication, the sighting view.
- **Pro ($49–99/mo):** palate analytics, menu engineering, POS sync, 86'd
  toggles.
- **Undecided:** the bar's site on its own domain.
- **Groups:** multi-venue reporting, recipe syndication tracking, sponsorship
  analytics.

## Bars as spaces

Code: `src/lib/atproto/spaces.ts`; the space type:
`src/lib/atproto/lexicons/app.cotidal.bar.json`.

### Why

Everything Cotidal writes is public, which is wrong for what a bar most wants:
*what did you think of the drink you just had here?* atproto Spaces
([proposal 0016][proposal]) give an authorization and sync boundary with an
authority DID and a member policy, while records stay in each author's repo.
The patron keeps their record, the bar reads it, nobody else does.

Spaces are **access control, not confidentiality**: the patron's PDS and the
bar's host can read it. Never say "private" or "encrypted"; say "shared with
<bar> only" (in `copy/`).

### The shape

| | |
|---|---|
| Space type | `app.cotidal.bar` (`"type": "space"`, `collections: [app.cotidal.pour]`) |
| Authority | The venue's DID (holder of `app.cotidal.venue` at `self`) |
| Key | `self`: one claimed venue, one space |
| Ref | `at:space/{venueDid}/app.cotidal.bar/self` (`barSpace()`) |
| A shared pour | `…/self/{patronDid}/app.cotidal.pour/{rkey}` (`barPourUri()`) |
| Policy | `com.atproto.memberspace.policy`: `publicWrite`, not `publicRead` (`BAR_SPACE_POLICY`) |

- **Only a claimed venue has a space.** A space is named by its authority's
  DID, so one Cotidal held for a bar could never become the bar's. Before a
  claim, a pour is public or stays on the device.
- **The ref is derived** (`candidateBarSpace`), never stored.
- **A shared pour is an ordinary pour, written once,** to the space instead
  of the public repo, through the same `logPour`, and only if its `venue`
  names that bar (`pourBelongsInBarSpace`).
- **Patrons write, staff read.** `publicWrite` lets any patron share; without
  `publicRead` patrons can't read each other. Staff are members with read and
  write (`BAR_STAFF_MEMBER`). No `allowedApps`, so a POS can read it too.
- **A baseline `memberspace`**, which every PDS supports, so no Cotidal
  service sits in the access path.
- **Menus and specs stay public:** publishing them is the point. Staff-only
  specs would be a second space type.
- **References run from the space to the public, never back.**
- **One collection to start;** add another to the lexicon first.

### Built

Spaces have been in public beta since December 1, 2026, and the released
`@atproto/*` packages know them.

- `app.cotidal.bar.json`, parsed by `@atproto/lexicon` with every other
  lexicon in `npm run lexicons`, which also checks each collection a space
  lists is a record here.
- `spaces.ts`: refs and URIs built and read by `@atproto/syntax`
  (`SpaceRef`, `parseAtUriString`), with authority and author held to DIDs;
  the policy; the staff entry; OAuth scopes for patron, venue and staff.
- `tests/unit/spaces.test.ts` holds URIs to `@atproto/syntax` and scopes to
  `@atproto/oauth-scopes` (a patron may share and read their own pours, never
  the whole space; a venue manages only its own). The beta changed the URI
  shape from the alpha's `at://{did}/space/…` to `at:space/{did}/…`; this
  test is where a change like that shows up.
- **Space scopes at sign-in** (`auth.ts`): every sign-in asks for
  `atproto transition:generic` and, as a conditional scope,
  `PATRON_BAR_SCOPE`. A PDS without spaces may refuse a space scope with
  `invalid_scope`; `@bbthorson/atproto-cf-auth` then asks again without it,
  so it never costs a sign-in. Members signed in before this, or whose PDS
  refused it, hold no space grant: read it from the session's scope
  (`space-grants.ts`, which asks `@atproto/oauth-scopes`).
- **The venue opens its space** (`bar-space.server.ts`, `/bars#space`):
  `createSpace` with `BAR_SPACE_POLICY`, then `sharedPours: true` on its
  `app.cotidal.venue`, in that order, so no patron is offered a space that
  isn't there. It needs `VENUE_BAR_SCOPE`, which no sign-in asks for: the
  first time, the bar signs in again with it (`extraScopes` /
  `authorize({ extraScope })` in `@bbthorson/atproto-cf-auth`). Publishing
  the claim form again keeps `sharedPours`.
- **Patrons share a pour** (`logPour`, `shareWithBar`): offered in the rating
  sheet only at a bar opened from its page (`/?venue=<handle>`, which carries
  its DID) whose venue says `sharedPours`. The pour names the bar's DID in
  `venue.entity.did`; `logPour` checks `pourBelongsInBarSpace` and the
  patron's grant before anything is written, writes the pour with
  `com.atproto.space.createRecord` *before* the palate (the bar's host is the
  likelier refusal), and on `SpaceNotFound` refuses rather than writing it
  in public. A patron can't call `getSpace`, so that refusal is the
  existence check. The palate still moves: it says where a taste stands,
  never which pours moved it. A shared pour is never cross-posted.
- **Own pours include shared ones** (`getPours`: `listSpaces`, then
  `listRecords` in each bar space), so the map and the track move by every
  pour.

- **Staff** (`bar-space.server.ts`, `/bars#space`): once the space is open,
  the bar lists its staff (`com.atproto.memberspace.listMembers`), adds
  someone by handle (`putMembers` with `BAR_STAFF_MEMBER`) and removes them
  (`removeMembers`), behind `VENUE_BAR_SCOPE` (`manage=update`). A grant may
  come back with `authority` resolved to the bar's DID, so `space-grants.ts`
  reads both forms. The bar is the authority, never listed as staff.

- **Reads for the venue and its staff** (`space-read.server.ts`,
  `/bars/shared`): the reader's own server issues a one-use delegation token
  (`getDelegationToken`); the bar's server exchanges it for a credential
  bound to a P-256 key made for that one read (`authorizeSpaceSync`), and
  refuses anyone its member list doesn't let read; then each request is
  signed with `@atproto/space`'s `createSpaceSigHeaders`, for the bar
  (`listWriters`) and for each patron on their own server (`listRecords`).
  Only pours naming that bar are shown. Nothing is kept: every visit reads
  fresh, at most `WRITERS_READ` patrons and `POURS_PER_WRITER` each. The
  grant is the venue's own (`VENUE_BAR_SCOPE`, `action=read`) or the staff's
  (`STAFF_BAR_SCOPE`), each an `extraScope` asked for on that page's first
  read, never at an ordinary sign-in. `tests/unit/space-read.test.ts` checks
  the signatures with `@atproto/space`'s own verifier.

### Left to wire

1. **Verifying what is read.** Responses carry per-request MACs (a KEM
   share in `Accept-Signature`, then `verifyRecord`/`verifyRepoStar`). They
   matter to a syncer that keeps and re-serves records; Cotidal reads over
   TLS and keeps nothing, so it doesn't ask for them. Add them with the
   first thing that keeps a copy (an aggregate for the bar, say).
2. **Aggregates for the bar** (Venues, Palate intelligence): built from these
   reads, never stored per patron.

The beta is not end to end encrypted, and revoking a member, PDS migration
and consistency across clients are still open upstream; none of that changes
the shape above, but recheck it before keeping anything read from a space.

[refs]: https://blog.smokesignal.events/posts/3lvbownlrme2a-atprotocol-record-references-authoritative-vs-unauthoritative-patterns
[proposal]: https://github.com/bluesky-social/proposals/blob/main/0016-permissioned-data/README.md

## Public pour feed pilot

An ordinary signed-in rating still writes one `app.cotidal.pour` to the
member's public repository. An invited member can explicitly opt in that
individual pour on the full rating form. The same record then carries
`publicFeed: true`; this is distinct from a Bluesky post or a pour shared
only with a bar. Legacy pours, quick ratings without that choice, and guests
are not featured. The tag is permission for display, not a visibility
setting on the original record and not a promise that a row will qualify.

The pilot is off unless the operator supplies `COTIDAL_PUBLIC_POUR_PILOT`
(JSON with `drink`, `authors`, optionally `venue`, `hide`, `hideAtVenue`)
and a working moderated mailbox set via `COTIDAL_PUBLIC_REPORT_EMAIL`.
Choose one authored catalog slug, up to six consenting authors' DIDs and,
if agreed, a single verified venue DID. Never commit participant details as
configuration. `hide` and `hideAtVenue` take pour AT URIs; a venue-only hide
leaves the drink feed and source record alone. An operator can clear the
venue or remove an author to pause their feed presence. Keep a log of hide
reasons and reversals during this pilot. Use a preview environment before
any production switch. No pilot is configured by this change.

The script-free authored drink page puts the feed after the editorial. The
participating verified venue page shows only exact DID matches beneath its
menu. Empty feeds vanish. There is no feed route, schema.org review markup,
sitemap change or host change. The row shows the verified handle, 1–9 rating
and day. It does not show notes, exact timestamps, raw locations or photos.
The byline links to the author's public Cotidal map, not directly to raw
record data.

Only the configured public repositories are checked, no firehose or Spaces.
At most 24 records per invited author are checked in a bounded parallel read.
The PDS must affirm the account is active and the handle must resolve back
to that DID. Only approved, valid, recent records with the exact drink slug
qualify. Display at most one per author per feed, newest first, in a rolling
30-day window. An opt-in write invalidates this instance's snapshot; other
instances can take up to 30 seconds to recheck. On a fresh read, revoked,
deleted, deactivated and unavailable sources vanish. This does not undo
copies elsewhere or guarantee instant removal. The repository is the source
of truth; there is no durable second copy. Operators can hide a row without
modifying the member's repository. A member can remove the original in their
repository or ask the operator to hide the row via the public report link.

Before widening beyond the invited pilot: durable moderation/audit and
reasoned staff self-service (including a pause), author removal controls,
viewer-specific moderation, a background event-backed index, and stable
menu-item identity for offer-level feeds. Do not make the bounded per-repo
pilot a network-wide crawler.
