---
summary: What menu-photo inference may write, the OCR adapter, the separate house-item classifier, the member gate and current cost and privacy boundaries.
read_when: Changing a model, menu capture, the session gate, rate limits or Worker AI/Gateway options.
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
   format, prompt and 2,048-token limit. The adapter waits up to ten seconds.
   It aborts the REST fetch, where possible, when time is up. The Worker
   binding may still complete and bill a call after the app has stopped
   waiting. There is no OCR retry or automatic second-model fallback.
2. **Parse.** Names, sections, prices, catalog matches and ingredient evidence
   go through the deterministic menu parser. If a provider reports a capped
   transcript and there are usable lines, the app keeps them and asks the
   reader to check for missing entries.
3. **Existing optional enrichment.** Clef-flash remains separate, after
   parsing, for up to ten unplaced described items. It may provide rough,
   unranked directions. Its inputs (including the photo when present),
   budget, cache/log policy and menu behavior are not changed by the OCR
   adapter. It is not an OCR retry. Do not treat these flavor cues as allergy
   information or claim that the OCR deadline bounds this separate call.

The response `ocr` names just the photo stage: `skipped`, `ok`, `partial`,
`empty`, `timed-out` or `unavailable`. The `x-generation` header describes
the whole request: `model` for model output, `deterministic` when a signed-in
text request used only the parser, `unauthenticated`, `rate-limited` or
`unavailable`. A skipped or failed Clef pass doesn't invalidate a photo
transcript. Invalid inputs get `400`, not model calls.

## Transport and privacy

Cloudflare-hosted models use Workers AI and AI Gateway. For **OCR** the
binding sets `skipCache: true` and `collectLog: false`; the optional REST
transport uses the corresponding Gateway headers and the same policy.
Workers AI may still record billing metadata depending on account settings;
verify the Gateway settings on a preview before making retention claims.
The application only emits the fixed `cotidal.menu_ocr` event with model,
outcome, duration and token counts if provided. It never includes the image,
menu text, the member's identity, or the upstream error. This does not enable
Workers Logs or change the Gateway's account settings; capture of these
metadata events depends on the deployment's log configuration.

The optional REST credentials are `CLOUDFLARE_ACCOUNT_ID` and
`CLOUDFLARE_API_TOKEN`, read only without a Worker AI binding. Do not add a
remote binding or live credentials just to run tests: mock the provider.

## Budget and evidence

`GENERATION_RATE_LIMITER` permits roughly 20 requests per minute per DID at
a Cloudflare location; a missing or failed binding uses a ten-per-minute,
per-instance limit. This is not an account-wide spend cap. OCR and the
optional classifier can cost separately even though they share a route
allowance. The meter owns permission to try a request, not its final bill.

A future adapter should use the same input and transcript shape. Compare
labeled photos only after agreeing the experiment and spend. Score dropped
or invented rows, section and ingredient accuracy, correction effort,
latency, and cost per usable menu. Do not add a paid side-by-side call to
the live path. Keep the parser and deterministic ranker identical.
