---
summary: What a model may do here (read a menu photo, say what an unknown drink tastes like, read what someone asks the search for), how a drink we do not have is placed on the map, how to check each against the real model, the taste comparison with a chatbot, the member gate and cost and privacy boundaries.
read_when: Changing a model, menu capture, how a house drink is placed, the session gate or rate limits, or asking whether a model works or whether Cotidal beats one.
---

# Generation

## Authored by default, generated at the edges

The quiz, coordinate, rankings and reasons are authored or computed. They do
not call a model, on the web or in Cotidal's MCP tools. A model may read a
menu photo, may say which of our drinks an unknown one tastes like, and may
read what someone asks for into things we can look for. It
does not choose a drink, set a coordinate, sign a record or write on a public
page.

## Menu capture

`POST /api/menu/capture` validates the input and image type, restores a real
OAuth session (`restoredDid`), and meters the DID before using a model. Guests
can type or paste a menu; photos need sign-in. Text stays usable when inference
is not available. A photo does not have an offline transcript: if it cannot
be read, paste the menu instead. The upload and model calls do not publish
an image or create a menu record.

1. **OCR.** The server-owned `COTIDAL_MENU_OCR` selector in
   `src/lib/drinks/menu-ocr.server.ts` defaults to `gemma` when unset. It is
   not a request parameter; an unknown value reports unavailable rather than
   picking another provider. Gemma 4 26B Vision keeps the existing line
   format, prompt and 2,048-token limit, with its thinking turned off: left
   on, a card took 20 to 50 seconds and half came back empty or cut short.
   Off, one takes 3 to 12, and the adapter waits up to 25.
   It aborts the REST fetch, where possible, when time is up. The Worker
   binding may still complete and bill a call after the app has stopped
   waiting. There is no OCR retry or automatic second-model fallback.
2. **Parse.** Names, sections, prices, catalog matches and ingredient evidence
   go through the deterministic menu parser. If a provider reports a capped
   transcript and there are usable lines, the app keeps them and asks the
   reader to check for missing entries.

A drink the library does not have is then placed as below.

The response `ocr` names just the photo stage: `skipped`, `ok`, `partial`,
`empty`, `timed-out` or `unavailable`. The `x-generation` header describes
the whole request: `model` for model output, `deterministic` when a signed-in
text request used only the parser, `unauthenticated`, `rate-limited` or
`unavailable`. Invalid inputs get `400`, not model calls.

## Placing any drink

A bar's own drink is ranked beside the ones we know, by an estimate of where
it sits (`placeHouse`, `src/lib/drinks/house-drink.ts`). From the surest
evidence down:

| What we have | Where it goes | How far off (`SPREAD`, one axis) |
|---|---|---|
| The style of a bottle or tap | The style's own place | 1.5 (a judgment, not measured) |
| Its ingredients and the drinks it tastes like | Halfway between the two | 3 |
| The drinks it tastes like (up to three, closest counting most) | Among them | 3.4 |
| Its ingredients (`placeDirectional`) | Where they point | 3.5 |
| None of these | Nowhere: it gets no rank | |

The doubt is used, not only shown. An estimate's height is the average of the
ground it may stand on (`drinkHeight`), so it rises on broad high ground, not
on a narrow peak. In a simulation (150 made-up people, 12 drinks, 10 of them the
bar's own), the drink ranked first was truly worth, on the nine-point scale:

| | Known drinks only | Estimates taken as exact | With their doubt | Perfect places |
|---|---|---|---|---|
| Tastes made from the map | 5.4 | 6.2 | 6.5 | 7.2 |

With tastes made from ingredients instead, ranking house drinks gained 0.2.

**What a drink tastes like** comes from the classic or style in its name, or
from a reader, which names drinks and never a coordinate:

- **On the web**, `POST /api/menu/read` asks a model
  (`menu-reader.server.ts`), for members, metered with the photo scan, up to
  40 lines a call and 15 seconds. Only lines our own code cannot place whole
  are sent (`needsReading`). It answers from our list of drinks or not at
  all. If it cannot be asked, or the reader is a guest, the menu stands as
  our own code placed it. Readings are kept on the device with the open bar, and
  the card says when an AI is being asked. Only the lines are sent, never who
  is asking or what they like.
- **In chat**, the assistant calling `rank_menu` is the reader
  (`tastesLike`), so it costs us nothing.

`npm run eval:placing` checks it against the real model, for under a cent.
December 22, 2026: 94 cocktails, each off the model's list while it was
placed from its ingredients, in map points:

| | Placed | Right region | Off by (RMS) | Half within |
|---|---|---|---|---|
| Ingredients alone (a guest) | 91 | 79% | 4.9 | 4.5 |
| Model alone | 93 | 74% | 4.6 | 2.3 |
| Both | 94 | 79% | 4.1 | 3.3 |
| As the app does (a member) | 94 | 79% | 4.7 | 4.2 |

Always guessing the middle is off by 8.5. Of 44 bottles and taps
(`tests/fixtures/bottles.json`, styles assigned by us), the model matched
44 to the right style and the name alone 14, with none wrong. It left alone all 8 lines
that say nothing. These flatter us: our ingredient code was set from the same
94 cocktails, and a model may know a classic by its recipe.

DeepSeek V4.1 Flash is the model. It did best of eight at this for the time
and money (about $0.0006 a menu). Clef 2 matched 43 of the 44 bottles but
placed cocktails worse at ten times the cost; gpt-oss-120b came close and took 21
seconds. The model is **named by date** (`MODEL`), so it will be retired: watch
Cloudflare's deprecation list, run the check on its successor, then change
it. Until then a retired model means no readings, a `cotidal.menu_reading`
warning, and menus placed by our own code.

## Asking in your own words

People ask a bar for "something smoky, not too sweet", not for a name. In the
search, a member taps **Ask for "…"** (or presses Enter when nothing else was
found) and `POST /api/ask` has a model read the words into an `Ask`
(`src/lib/drinks/ask.ts`): lighter, drier, smoky, with this, without that, like
a Margarita. Our own code finds the drinks that fit (`fitsAsk`), on the open
bar's menu if there is one, and the asker's taste orders them. So a drink is
never invented, and never one the menu lacks.

- **For members,** metered with the menu readings. A guest is offered sign-in.
  Nothing is sent as someone types, and only the words are sent.
- **It is said back** (`askLine`), so a misreading shows.
- **What we do not know, we say** (`UNKNOWNS`): strength, calories and price.
  For an allergy or no alcohol **no drink is listed**, whatever else was asked:
  a list would read as an answer. The bartender knows.
- **Refusing an ingredient** leaves out a cocktail with no recipe written up,
  since it cannot be said to be without it.
- **In chat**, the assistant fills in the same thing (`recommend_drinks`,
  `wants`), so it costs us nothing.

`npm run eval:ask` asks the real model the 67 questions in
`tests/fixtures/bar-questions.json`, in about a minute, and fails under 90%.
December 25, 2026: 67 understood, 0.7 seconds typically. The prompt was
written against these, so expect less of new ones: 15 were added after the
first draft, and it got 12 of them at first sight. Add the ones it gets wrong. Sent faster than
about one a second, the provider refused most of them (error 3021).

## Transport and privacy

Every call goes through one AI Gateway, `cotidal`, by the binding or over
REST (`runModel`). It charts calls, errors, tokens and cost (dashboard, AI,
AI Gateway). It is made in the account, not by `wrangler.toml`: the code once
named one that did not exist, which failed every photo with error 2001.

A gateway stores request bodies by default, and ours carry photos. So log
collection and caching are off on the gateway, and `runModel` turns both off
again on each call. Leave Logpush off too: it exports bodies whatever those
say. The one thing it always logs is a call paid with gateway credits (any
model not hosted by Cloudflare), without its body. Workers AI may still record billing metadata depending on account
settings.

Every use goes through `callModel`, which emits one fixed event
(`cotidal.menu_ocr`, `cotidal.menu_reading`, `cotidal.ask`) with model, outcome, duration,
token counts and, when the call was refused, the
provider's error code. It never includes the image, menu text, question, the member's
identity, or the rest of the upstream error. A read that failed or ran out of
time is logged as a warning. Where to look: `docs/operations.md`, Logs.

The optional REST credentials are `CLOUDFLARE_ACCOUNT_ID` and
`CLOUDFLARE_API_TOKEN`, read only without a Worker AI binding. Do not add a
remote binding or live credentials just to run tests: mock the provider.

## Does it work

The tests fake the model, so they pass whatever the real one does. After
changing the model, prompt, budget or transport, run it against the real
thing: `npm run eval:menu -- --mode photos`, with the REST credentials. It
reads the three dim, angled cards in `tests/fixtures/menu-photos/` through
the app's own adapter and fails under 90% of their drinks. Under a cent.
They are drawn from typed menus, not taken in bars: real photos are still to
be added.

Every model on Workers AI that reads images, through the same prompt, each
card twice (December 22, 2026):

| Model | Drinks read | Invented | Typical time | Per 1,000 photos |
|---|---|---|---|---|
| Gemma 4 26B (in use) | 66 of 66 | 0 | 7.3 s | $0.11 |
| DeepSeek V4.1 Flash | 66 of 66 | 0 | 2.7 s | $0.60 |
| Inkling 2 Small | 62 of 66 | 4 | 2.3 s | $0.64 |
| Qwen 3.8 27B | 61 of 66 | 5 | 8.5 s | $1.64 |
| Llama 4 Scout | 66 of 66 | 2 | 47.2 s | $0.73 |

Llama 3.2 Vision (its terms are not accepted), Apertus (not open to this
account) and Mistral Small 3.1 (error 8007) refused every call. Moondream and
the Clef family take a different request and were not tried. DeepSeek is
named by date and its October version is retired on December 28: whoever
switches to it must follow its versions.

## Is it better than a chatbot

`npm run eval:taste` (`scripts/eval-taste.ts`) hides a quarter of each
person's ratings at a time and predicts them from the rest, by Cotidal's
terrain, by what everyone else gave the drink, and with `--models` by models
given the same ratings in words: a chatbot, or a decision model asked for a
score (`askingOf`). **Right order** is the one to read: of two
hidden drinks, how often the one they liked more was put first (50% is a coin
toss). It needs ten or more real people with ten or more ratings each
(`--template` prints the sheet), and says when it is too close to call.
There is no real result yet. Ratings files are about real people: keep them
out of the repository.

`--sample` uses made-up people. `map` makes them from our own map, which
favors Cotidal; `ingredients` makes people who like some ingredients and
dislike others, which the map had no part in. Cloudflare's decision models,
December 22, 2026, 20 made-up people each, right order:

| | `map` | `ingredients` | Per 1M input tokens |
|---|---|---|---|
| Cotidal | 81% | 58% | free |
| Clairic | 66% | 60% | $0.24 |
| Clef 2 | 63% | 59% | $0.24 |
| Clairic Flash | 62% | 56% | $0.10 |
| Clef Flash | 58% | 52% | $0.038 |
| Clef Omni | 53% | 52% | $0.15 |
| Everyone else's scores | 64% | 54% | free |

On `ingredients`, Cotidal, Clairic and Clef 2 are too close to call. So none
of them replaces the terrain, which also says why and runs with no network.
Clairic failed 4 of about 160 calls and answered on a second try. Run it on real ratings
before deciding anything.

## Budget and evidence

`GENERATION_RATE_LIMITER` permits roughly 20 requests per minute per DID at
a Cloudflare location; a missing or failed binding uses a ten-per-minute,
per-instance limit. This is not an account-wide spend cap. The meter owns permission to try a request, not its final bill.

A future adapter should use the same input and transcript shape. Compare
labeled photos only after agreeing the experiment and spend. Score dropped
or invented rows, section and ingredient accuracy, correction effort,
latency, and cost per usable menu. Do not add a paid side-by-side call to
the live path. Keep the parser and deterministic ranker identical.
