---
summary: What menu-photo inference may write, the OCR adapter, how to check it against the real model, the taste comparison with a chatbot, the member gate and cost and privacy boundaries.
read_when: Changing a model, menu capture, the session gate or rate limits, or asking whether a model works or whether Cotidal beats one.
---

# Generation

## Authored by default, generated at the edges

The quiz, coordinate, rankings and reasons are authored or computed. They do
not call a model, on the web or in Cotidal's MCP tools. A model may help read
a menu; it does not choose a drink, sign a record or write on a public page.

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
A house drink the parser cannot place stays unplaced. Clef-flash used to guess
it a direction; that call never worked (its request did not match the model's
contract, and the error was swallowed), and put right it named the wrong
region for a third of 94 known cocktails, so it was removed (December 2026).
What Clef did well was choose from a list: 22 of 24 restaurant wines matched
to one of our wine styles, in a second, where the parser matches none.

The response `ocr` names just the photo stage: `skipped`, `ok`, `partial`,
`empty`, `timed-out` or `unavailable`. The `x-generation` header describes
the whole request: `model` for model output, `deterministic` when a signed-in
text request used only the parser, `unauthenticated`, `rate-limited` or
`unavailable`. Invalid inputs get `400`, not model calls.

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

The application only emits the fixed `cotidal.menu_ocr` event with model,
outcome, duration, token counts and, when the call was refused, the
provider's error code. It never includes the image, menu text, the member's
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
