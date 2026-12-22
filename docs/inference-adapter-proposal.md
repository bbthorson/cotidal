---
summary: Proposed menu-photo adapter boundary and the conditions for retiring the unused drink explainer. No runtime changes or model selection in this proposal.
read_when: Changing menu-photo providers, adding an OCR evaluation, or removing the legacy drink explanation API.
---

# Menu inference adapter proposal

**Keep Gemma as the only default OCR adapter.** Make another model easy to
compare or substitute without changing the photo picker, menu parser, ranking
or page UI. Do not add Moondream or a live comparison harness now. This is a
proposal from before the adapter was built. Since then the gateway was replaced
and the Clef call it describes removed; the current system is in
[generation.md](generation.md).

## Why Llama is still here

- The [original recommendation-card change](https://github.com/bbthorson/cotidal/commit/9cd206b7ae04664aeb99b005b01e3ce581c556c8)
  in December 2025 added short, personalized prose explaining an already
  selected drink. It used Gemini via the AI SDK. The August 2026
  [model consolidation](https://github.com/bbthorson/cotidal/commit/ebd4f0978ea20b9a2d7baacad4aef406b167824b)
  pinned Gemini 2.5 Flash-Lite and added the session gate and meter.
- The September 24, 2026 [Workers AI migration](https://github.com/bbthorson/cotidal/commit/f19468391c2c80f8791ee0cb772126913a54133b)
  pinned Meta's Llama 3.3 70B for both the explainer and the then-existing
  archetype endpoint. The commit documents the native Cloudflare binding
  and Gateway routing, not an OCR or quality benchmark for Llama. It runs
  on Cloudflare; this is not a separate Meta API integration.
- The [November Compass redesign](https://github.com/bbthorson/cotidal/commit/48a5afb4112a13c1e06c9376e18e2a82abe125ae)
  removed the top pick's generated sentence and the last app call. The
  explainer route and its unused browser helper remain. Llama is not in
  current menu-photo capture, the quiz, ranking, the public pour feed or
  Cotidal's MCP tool execution. Current explanations come from the actual
  taste and menu evidence.

## Where the adapter goes

**Photo input → one OCR adapter → reviewable lines → existing parser →
existing ranking.** Keep the same 1,600 px browser image limit. The route
still validates the upload, restores the member session and meters it before
calling inference. Adapters never choose what to recommend, call additional
models or publish anything.

| Layer | Owns | Does not own |
|---|---|---|
| Route | Input/media validation, session, budget, calling the selected OCR adapter, preserving usable typed and reviewable text | Provider envelopes or menu ranking |
| OCR adapter | Pinned model ID, provider-specific request and prompt, response decoding, token/deadline budget, and typed outcome | Drink identities, placement, ranking or persistence |
| Shared transport | Worker binding and supported REST equivalent, transport errors, cache and logging policy for images | Interpreting model output or changing adapters on failure |
| Deterministic menu code | Section and price parsing, catalog matching, ingredient evidence, placement and ranking | Guessing what a badly read photo said |

- Give the adapter one small input contract: validated image and MIME type,
  a deadline and output budget. Return ordered plain text lines and a
  distinguishable `ok`, `empty`, `unavailable` or `timed-out` result. Attach
  the selected adapter/version and available token/latency metadata to
  internal events, not the menu records. Keep rate-limited and signed-out
  outcomes at the route. Normalize once and preserve input order, section
  breaks and uncertainty; do not turn a guess into a menu fact.
- Start with a server-owned registry containing the existing pinned Gemma
  adapter. Select the adapter from an allowlisted deploy or staging setting,
  never a request argument. Invalid configuration must not pick another
  model. Use the explicit paste fallback instead of automatically sending
  the photo to another model. A deadline bounds what the user waits for;
  it does not prove that a started inference was cancelled or unbilled.
- First extract Gemma's existing messages and response handling behind the
  contract. Keep the model and normal successful output unchanged. Assert
  both of its response envelopes and representative parser output with
  fixtures; test empty, malformed, truncated, timed-out and thrown
  responses, including a useful paste path. Gate and meter tests must show
  an unauthenticated or throttled request never reaches the adapter.
- Make photo privacy consistent across adapter transports. Skip response
  caching for photos, explicitly verify Gateway payload storage is off,
  and keep only stage, outcome, model, timing and usage where available.
  Do not log raw image, menu text, OAuth data or member identities. Validate
  the REST header and cache behavior against the current
  [Workers AI Gateway contract](https://developers.cloudflare.com/ai-gateway/usage/providers/workersai/);
  if it cannot honor the same policy, disable that photo transport rather
  than falling through silently.
- Keep Clef outside this interface. It estimates attributes, not reads the
  photo into text. Its current behavior is unchanged by this proposal.
  Treat any later decision about its use or photo access separately, after
  checking its provider contract and proving incremental value.

## How a future challenger plugs in

If there is a reason to compare models later, [Moondream](https://developers.cloudflare.com/workers-ai/models/moondream3.1-9B-A2B/)
can implement the same OCR contract using its query task and `answer`, not
Gemma's messages envelope. Give both the same preprocessed photos, line
format, parser and labeled expected sections/items. Compare transcription
errors, especially missing rows, prices and zero-proof sections, plus
corrections, p95 latency and cost per usable menu. Run each adapter alone
against identical fixtures in staging, with a separately approved spend
limit before any paid calls. Do not add a parallel production call or use
Clef in that comparison. The first implementation needs only provider-style
fixtures and one working adapter, not an experimental platform.

## Retire the explainer only after a traffic check

The lack of repo callers does not prove that no external client uses
`POST /api/explain-drink`. Check route-level Worker request counts for a
representative window (start with 30 days, record coverage and gaps), not
just AI Gateway model calls. A caller may hit the fallback without reaching
inference. Separate safe synthetic probes and health checks where reliable;
do not inspect prompts, request bodies or stable user identifiers to do so.
Gateway spend and routing metrics can corroborate, but do not substitute
for route traffic. No dashboard traffic evidence was collected in preparing
this spec.

If there is no legitimate use and the observation window is adequate,
remove the route, browser helper, fallback, Llama model constant and
orphaned tests in a separate reviewed PR. Keep equivalent gate and rate-limit
coverage on menu capture. If a real consumer appears, offer the existing
rank evidence first and agree a deprecation window; if traffic is unknown,
leave the endpoint unchanged. Do not delete the shared Workers AI binding
or Gateway needed by menu capture.
