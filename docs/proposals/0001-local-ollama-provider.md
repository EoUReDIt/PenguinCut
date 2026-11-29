# 0001 — Local Ollama provider

| Field | Value |
|---|---|
| Status | Implemented |
| Area | `reportist-video` |
| Proposal PR | [#3](https://github.com/EoUReDIt/PenguinCut/pull/3) |
| Implementation PR | [#20](https://github.com/EoUReDIt/PenguinCut/pull/20) |
| Depends on | — (pairs well with 0002) |

## Summary

Add a **Local (Ollama)** AI mode so highlight analysis and subtitle refining can run on the user's own GPU, with no gateway, no queue and no API key. The browser calls Ollama's OpenAI-compatible endpoint (`http://localhost:11434/v1`) directly.

## Current behavior

- Every model is a cloud model. `analyzeVideoHighlights` (`src/services/gatewayClient.ts`) tries the Hugging Face analyzer queue first (`analyzerQueueService.ts`). If that fails, it POSTs to `${baseUrl}/v1/chat/completions` on the upstream gateway (the Vercel `/v1` rewrite in `vercel.json` → `seedtick-ai-gateway.vercel.app`).
- `AiProviderMode` is `'gateway' | 'byok'` (`src/services/userApiKeyService.ts`). In BYOK mode, keys still go *through* the gateway in `X-User-*` headers.
- Ollama can't work today:
  - the gateway's `sanitizeCustomBaseUrl` (`reportist-ai-gateway/src/domain/proxy/ProxyService.ts`) blocks localhost and private IPs as SSRF protection, which is correct;
  - a cloud gateway can't reach the user's `localhost` anyway.

## Implementation plan

1. **Types.** Extend `AiProviderMode` to `'gateway' | 'byok' | 'local'`. Add a `LocalAiConfig { baseUrl: string; model: string; numCtx?: number }`, stored under a new localStorage key `reportist_local_ai_config_v1`, with default `baseUrl` `http://localhost:11434`.
2. **Client.** Add `src/services/localAiClient.ts`:
   - `listLocalModels(baseUrl)` → `GET {baseUrl}/api/tags`, filtered to vision-capable models: check `details.families` for `clip`/`mllama`, or call `POST /api/show` and look for `vision` in `capabilities`;
   - `chatCompletion(...)` → `POST {baseUrl}/v1/chat/completions` with the same OpenAI message shape `gatewayClient` already builds (`image_url` data-URLs plus text), `stream: true`, parsing SSE with the existing delta handlers.
3. **Routing.** In `analyzeVideoHighlights`, when mode is `local`:
   - skip the queue (`useQueue` is ignored);
   - call `localAiClient`;
   - pass the result to the unchanged `parseAndValidateSegments`.

   Do the same in `subtitleRefineService.ts`.
4. **Settings UI.** In the AI settings modal (next to the BYOK presets):
   - a mode selector: Hosted · My API key · Local;
   - a base URL field;
   - a "Detect models" button that fills a dropdown from `/api/tags`;
   - a connection test.
5. **Setup help.** Show an inline help card when the request fails with a CORS or network error:
   - `OLLAMA_ORIGINS=https://<your-app-host>` (or `*` for testing), then restart Ollama;
   - recommended vision models: `qwen2.5vl:7b`, `gemma3:12b`, `llama3.2-vision:11b` (or newer);
   - note that HTTPS pages calling `http://localhost` are allowed by Chrome and Firefox as a potentially trustworthy origin, but Safari may block it.
6. **Smaller requests.** Local models have smaller context windows. Send at most 8–10 frames at 512 px on the long side when mode is `local`, and set `options.num_ctx` (Ollama-native) if the model's context is too small. Expose this as an "image detail" setting.
7. **JSON robustness.** Local models break JSON more often. Request `response_format: { type: "json_object" }` (supported by Ollama's OpenAI layer), and keep the existing `smart-local-fallback` as a safety net.

## Files to change

| File | Change |
|---|---|
| `reportist-video/src/types/gateway.ts` | `AiProviderMode` gains `local`; add `LocalAiConfig` |
| `reportist-video/src/services/userApiKeyService.ts` | Persist and read the local config and mode |
| `reportist-video/src/services/localAiClient.ts` | **New**: model list and streaming chat |
| `reportist-video/src/services/gatewayClient.ts` | Route `local` mode before the queue and gateway branches |
| `reportist-video/src/services/subtitleRefineService.ts` | Same routing |
| AI settings modal component + `src/i18n/*` | Mode selector, URL, model picker, help copy |

## Verification

- `cd reportist-video && npm run typecheck`
- Manual: with `ollama serve` and `OLLAMA_ORIGINS` set, analyze a 30 s clip using `qwen2.5vl:7b`. Expect valid segments and no network calls to `*.vercel.app` or `*.hf.space` in DevTools.
- Manual: with Ollama stopped, expect the help card and a fallback to `smart-local-fallback` segments.

## Risks & open questions

- Small vision models choose worse cuts than frontier models. Compare them with the 0005 evaluation set before making `local` a default.
- The model list should probably hide text-only models. Decide whether to show them disabled or hide them completely.
- Ollama doesn't need the gateway, so it needs no secret. Don't add one.

## Decision

Accepted by the owner on 2026-11-29 ("cycle through the PRs").

- **Opt-in only.** `local` is a third AI provider mode next to `gateway` and `byok`. The default stays `gateway`; nothing changes until a user turns on "Local AI (Ollama)".
- **Text-only models are shown disabled**, labelled "No image support", so users can see why a model they installed isn't offered. If a model's capability can't be detected (old Ollama), it stays selectable.
- **No secret.** Requests send `Authorization: Bearer ollama` (Ollama ignores it); the gateway secret never goes to the local URL.
- **Local works with the hosted gateway off** (0002): that is the privacy setup this proposal exists for.

## Implementation notes

- **`src/services/localAiClient.ts`** (new):
  - config in localStorage `reportist_local_ai_config_v1`: `{ baseUrl, model, imageDetail }`; default URL `http://localhost:11434` (a trailing `/` or `/v1` is stripped);
  - `isLocalAiActive()` = provider mode `local` (`userApiKeyService.ts` now accepts `'local'`);
  - `listLocalModels()` reads `/api/tags`; vision = families `clip`/`mllama`, otherwise `/api/show` `capabilities` includes `vision`;
  - `prepareLocalFrames()` keeps evenly spaced frames and downscales them (low 6 frames / 384 px, standard 10 / 512, high 16 / 768), because small local models have small contexts. Timestamps are untouched, so the validator still sees real times.
- **Routing:**
  - `gatewayClient.ts` `analyzeVideoHighlights`: when local is active (and no per-call key config is passed), it calls `requestLocalAnalysis()` on `{baseUrl}/v1/chat/completions` *before* the hosted-gateway assert and the queue. Same prompt and same `parseAndValidateSegments`, so all of §2.3's rules still apply. It streams first and falls back to one non-stream request; timeouts are longer (90 s inactivity / 300 s total) because local models are slower. `response_format: json_object`, `temperature: 0.2`.
  - Ollama unreachable or no model → `LocalAiUnavailableError`. `App.tsx` makes one attempt (no retry), logs what to check, then uses the existing `smart-local-fallback` cuts.
  - `subtitleRefineService.ts`: local mode refines subtitles with the same model (90 s timeout). Local mode without a model → rule-based subtitles, never the gateway.
- **UI:**
  - Settings → AI analysis → AI backend → "Local AI (Ollama)": switch, URL, "Find models" (doubles as connection test), model select, image amount (Light / Standard / Detailed), and a 3-step help note on failure (Ollama running, `OLLAMA_ORIGINS=<this site's origin>`, Safari blocks `http://localhost` from https).
  - Turning the switch off returns to BYOK if a key is stored, otherwise to the gateway. Picking a model in the model selector also leaves local mode (it sets `gateway`/`byok`).
  - The studio model badge shows `Ollama · <model>`; the route line shows "local Ollama <model>".
  - 22 new strings in all 6 locales.
- **Known limits / follow-ups:**
  - Ollama's OpenAI endpoint ignores `num_ctx`. If a model truncates the frames, raise the context on the Ollama side (`OLLAMA_CONTEXT_LENGTH=8192 ollama serve`, or a Modelfile with `PARAMETER num_ctx 8192`) or pick "Light".
  - Cut quality of local models is **not** measured. The 0005 harness only checks deterministic code; a live comparison needs real clips and a running Ollama.
  - Not tested against a real Ollama in this environment (no GPU / model download). Tested against a mock server that speaks `/api/tags` and `/api/show` with CORS.
- **Verification:**
  - `npm run typecheck` ✅; `npm run verify:highlights` ✅ (10 fixtures, 0 violations, equal to stored results);
  - headless Chromium + mock Ollama: switch on → "Find models" → `✅ Connected (2 models, 1 with image support)`, vision model auto-selected, text-only model disabled, route line updated, config saved; with the mock stopped → `⚠️ Connection failed (Failed to fetch)` and the help note shows this site's origin. No page errors.
