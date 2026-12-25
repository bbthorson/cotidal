---
summary: Public MCP reads and pour drafts; the staged member endpoint, OAuth flow, consent and scopes.
read_when: Changing an MCP tool, its description, the /mcp page, assistant sign-in or disconnecting assistants.
---

# MCP

The live connector is **[https://cotidal.bbthorson.workers.dev/mcp](https://cotidal.bbthorson.workers.dev/mcp)**.
Add that URL as a custom connector in a client that supports remote
Streamable HTTP MCP. Opening it in a browser shows the current instructions
and address; Connections links to those instructions. MCP clients get stateless
JSON responses at the same address. Public tools need no sign-in and cannot
write a pour, quiz answer or feed post.

`/mcp/me` and assistant OAuth are implemented, but **not enabled on the live
Worker**: `/mcp/me` returns `404` there, and `OAUTH_KV` is not bound in the
checked-in production config. Ordinary web sign-in is a separate feature.
Do not hand out a member connector URL or use `cotidal.app` as the connector
host.

## Public tools

| Tool | Answers |
|---|---|
| `get_palate` | How someone leans, what they avoid, pours rated, the top of their menu with what put each drink there |
| `recommend_drinks` | Their menu, optionally one type or what they asked for (`wants`, an [`Ask`](generation.md#asking-in-your-own-words)), minus avoided and low-rated; each with its reason and which way it lies (`wayTo`) |
| `rank_menu` | A menu ordered by their taste; house drinks by an estimate; avoided flavours flagged and sunk; what says too little returned unplaced |
| `compare_palates` | Shared top ten, a drink each would reach for that the other wouldn't, one for both |
| `recommend_for_group` | Drinks best for whoever they suit least; the two who part most |
| `get_drink` | One drink's place, flags and build; with a handle, what put it there for them and what in it they avoid |
| `search_drinks` | A named drink → the name the map knows |
| `get_bar_menu` | A claimed bar's venue and menu by handle or DID; with a drinker's handle (or at `/mcp/me`), ranked for them |
| `draft_pour` | A `/` link with a pour filled in, for the person to confirm |
| `draft_known_drinks` | A `/` link listing several drinks someone says they know, for them to rate from memory |

When a public tool needs account or venue data, it reads public records as
`/p/<handle>` or `/v/<handle>` does. The tools use shared reading functions (`src/lib/mcp/tools.ts` over
`taste-reading.ts`, `overlap.ts`). A person is their terrain, never a point
or a region; no tool returns a height or a predicted score: the order of a
list is the answer, and each drink says what put it there. Tool descriptions
are copy (`src/lib/copy/mcp.ts`).

A distance is where a drink sits, not a forecast, and the server's
instructions say so. (An assistant once said "Cotidal says you'll like dry
wines" and guessed about a drink no list included; `get_drink` with a handle
now answers for any drink.)

`rank_menu` returns the menu as one list in the order of the person's ground,
so an assistant never has to merge two. Each item says how it was placed
(`placement`): `catalog` is `matchDrink` and nothing looser, because a wrong
match would be ranked with unearned confidence; `estimate` is the bar's own
drink, with `placedBy` saying by what (its ingredients, the drinks it tastes
like, or its style). The assistant can say what a drink tastes like
(`tastesLike`, up to three of our drinks): it reads a wine list as well as any
model we would pay for, and the coordinate stays ours. How estimates are
placed and held to less: `docs/generation.md`, Placing any drink. Only an
item with nothing to place it by is `unplaced`. A `mapUrl`
(`/?menu=1&bar=…&item=…`) opens the menu as pins. The description asks
for one item per spirit choice ("tequila or mezcal"), so the tool ranks the
variants instead of the assistant guessing.

## Drafting a pour

`draft_pour` writes nothing. It returns a link to `/?draft=1&…`
(`src/lib/pours/pour-draft.ts`), which opens a partly filled rating form.
The person chooses the rating and confirms the log in Cotidal. The choice
of where a pour is saved follows the [ordinary rating flow](routes.md#the-return-visit).

- **No rating.** It moves the coordinate, and a model mapping "it was fine"
  onto nine points is guessing in their name. A drafted form starts with none
  selected and won't log until one is tapped.
- **Only what the form shows:** unknown ids dropped, a bar dropped for a pour
  at home, text cut to the form's limits.
- **Pours only.** A drink someone remembers liking isn't a pour; it goes in a
  list of drinks they know (below).
- **Once:** after logging, the draft leaves the form and the URL.

## Listing drinks someone knows

"I love Negronis and Palomas, can't stand IPAs" is several opinions and no
occasion, so it is not several pours. `draft_known_drinks` takes the names and
returns one link, `/?known=negroni,paloma` (`src/lib/pours/known-draft.ts`),
which opens **Drinks you already know** on that list
(`docs/design-system.md`, The first-visit flow). They score each and save them
together as ratings from memory; reasons that rest on one say "from memory".

- **No scores, no hint of one.** Neither the link nor the tool has a place for
  "loves" or "hates".
- **Only drinks on the map,** by `matchDrink` and nothing looser. The rest come
  back in `notOnMap` with near names, for the assistant to ask about, never to
  choose from.
- **It waits.** With no coordinate the card asks the questions first and says
  the drinks are ready; the list stays in the address until it is saved or put
  away.

## Staged member connector: `/mcp/me`

`/mcp` stays public; writing and "my palate" without a handle happen at
`/mcp/me`, which needs sign-in. Two addresses because an MCP client offers
sign-in only to an endpoint that demands a token, which would shut out
strangers.

Cotidal is the OAuth authorization server, via
`@cloudflare/workers-oauth-provider` around the Worker (`withMemberSignIn`,
`src/lib/mcp/member-auth.ts`):

1. An unauthenticated `/mcp/me` gets a `401` naming
   `/.well-known/oauth-protected-resource/mcp/me`.
2. The assistant registers at `/oauth/register` and sends the person to
   `/oauth/authorize`.
3. Consent plus the ordinary Bluesky sign-in completes the grant with
   `props: { did }`.
4. The assistant trades the code at `/oauth/token`; the provider hands
   `/mcp/me` the DID as `ctx.props`, and the page reads the member from there
   only.
5. A writing tool restores the member's AT Protocol session with
   `auth.restore(did)` under `AUTH_LOCK`. The assistant never holds an AT
   Protocol token.

**Scopes:** `palate:read` always; `pours:write` to log, granted on consent or
by step-up (`insufficientScope`). A grant's `userId` is the DID
percent-encoded (`grantUserId`). The provider is built per origin, so a token
works only where it was issued. Until `OAUTH_KV` is bound, `/mcp/me` answers
`404`.

**Consent** (`/oauth/authorize`, `src/lib/mcp/authorize.server.ts`, no
script): the assistant's name (marked unverified if self-registered), where
access goes, a warning for a local app, and what Allow grants; logging pours
is a box, ticked by default. **Allow as @handle** if already signed in;
**Sign in with Bluesky and allow** holds the request server-side
(`beginUpstream`) and grants on `/oauth/callback`; **Deny** returns
`access_denied`. The consent handle and upstream `state` are bound to the
browser by `__Host-` cookies and work once.

**`/mcp/me` adds:** handles optional (meaning the member); `my_pours` (their
own log only); `log_pour` (through `logPour`, `hedonic` 1–9 required and
described as their answer, never an estimate; the rest through `cleanDraft`;
no cross-posting; needs `pours:write`).

**Sessions that last:** a Worker secret named `OAUTH_PRIVATE_KEY` can make
AT Protocol sign-in a confidential client, allowing longer sessions. Do not
write its private value to source, stdout or a support ticket. `ATPROTO_DB`
is optional session storage: when both D1 and `ATPROTO_SESSIONS` KV are
bound, `movingStore` copies sessions into D1 as members return. Treat this
as a separate migration; keep KV bound for the documented 30-day session
window before even considering removal.

**Enabling and checking it:** follow the [isolated preview runbook](operations.md#isolated-signed-in-preview).
On that preview, `OAUTH_KV` enables the assistant provider and ordinary
Cotidal sign-in must work. Use the member address advertised by the preview
`/mcp` page, not a URL copied from production. The member address is
origin-bound, and a preview grant is not a production grant. Releasing
this capability requires a separate decision after consent, scopes and
revocation have been verified end to end.

**Disconnecting:** Connections lists connected assistants (their claimed name,
where access goes, whether they may log, when). Disconnect revokes the grant
and its tokens (`src/lib/connections/assistants.server.ts`, `revokeGrant` by
`grantUserId`); the member comes from the session, never the form. Signing
out doesn't disconnect assistants.

## Rules for writing from chat

- **A record holds what its author said:** the rating is asked, never
  estimated; other fields are absent unless said.
- **One pipeline:** `logPour` (`src/lib/pours/pours.server.ts`) with the same
  `PourStore` as the page.
- **`PourContext` stays on the device;** not accepted here.
- **No quiz over chat:** free-text answers are a different instrument from
  the one `RESPONSE_MODEL` scores.
