# 0001 — Local Ollama provider

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` |
| Proposal PR | this PR |
| Implementation PR | — |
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

_Pending._

## Implementation notes

_Pending._
