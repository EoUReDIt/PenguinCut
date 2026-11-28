# 0003 — Direct API keys (BYOK without the upstream gateway)

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` (optionally `reportist-ai-gateway`) |
| Proposal PR | this PR |
| Implementation PR | — |
| Depends on | 0002 (gateway OFF state) |

## Summary

Let users bring their own API key **without sending it to someone else's gateway**. The key is sent only to the provider itself (direct from the browser), or to a gateway the user runs themselves.

## Current behavior

- BYOK exists: `userApiKeyService.ts` stores `{provider, apiKey, model, baseUrl?}` in **localStorage** under `reportist_user_ai_key_config_v1`. Presets: claude, openai, gemini, muse, kimi, grok, deepseek, qwen, glm, minimax, openrouter, custom.
- The key always travels to the gateway in the `X-User-Api-Key`, `X-User-Provider`, `X-User-Model` and `X-User-Base-Url` headers (`reportist-ai-gateway/src/routes/chat.ts`). The gateway then forwards it to the provider (`resolvePassThroughAdapter` in `ProxyService.ts`).
- With the default config, that gateway is the upstream owner's Vercel deployment, so the user's key passes through a third party.

## Implementation plan

1. **Two BYOK transports.** Add `transport: 'direct' | 'gateway'` to `UserApiKeyConfig`:
   - `direct`: the browser calls the provider's OpenAI-compatible endpoint itself;
   - `gateway`: the current behavior, recommended only with your own gateway (0002).
2. **Direct adapter.** Add `src/services/directProviderClient.ts` with a table of base URLs and required headers. Check each provider's browser CORS support during implementation and mark the ones that don't support it as gateway-only.

   | Provider | Base URL | Notes |
   |---|---|---|
   | openrouter | `https://openrouter.ai/api/v1` | CORS-friendly; best default |
   | openai | `https://api.openai.com/v1` | |
   | gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | OpenAI-compatible layer |
   | claude | `https://api.anthropic.com/v1/messages` | Needs the `anthropic-dangerous-direct-browser-access: true` header and the Messages-format adapter (images as `source.base64`) |
   | custom | user value | Must be `https://`, except `localhost` |

3. **Routing.** In `analyzeVideoHighlights` and `subtitleRefineService`, when BYOK is set with `transport: 'direct'`:
   - skip the queue (already done when `hasUserKey`);
   - call the provider directly;
   - reuse the stream parser and `parseAndValidateSegments`.
4. **Key storage.**
   - Add a "Remember on this device" checkbox. Off means `sessionStorage`; on means `localStorage`, as today.
   - Show where the key goes ("Sent only to api.openai.com").
   - Add a "Forget key" button (already exists as `clear`).
5. **Validation.** A "Test key" button that calls the provider's `/models` and lists the vision-capable models.
6. **Gateway transport hardening** (optional, gateway side): ensure `X-User-Api-Key` is never logged. Audit the `ProxyService` logging paths.

## Files to change

| File | Change |
|---|---|
| `reportist-video/src/types/gateway.ts` | `transport` field |
| `reportist-video/src/services/userApiKeyService.ts` | Storage choice, defaults |
| `reportist-video/src/services/directProviderClient.ts` | **New** |
| `reportist-video/src/services/gatewayClient.ts`, `subtitleRefineService.ts` | Route direct BYOK |
| BYOK settings UI + i18n | Transport, remember toggle, test button, destination label |
| `reportist-ai-gateway/src/domain/proxy/ProxyService.ts` | (Optional) logging audit |

## Verification

- `reportist-video`: `npm run typecheck`
- If the gateway is touched: `reportist-ai-gateway`: `bun run typecheck && bun test`
- Manual: OpenRouter key with direct transport → DevTools shows requests **only** to `openrouter.ai` and the analysis completes.

## Risks & open questions

- A key in the browser can be read by any XSS on the page. Keep the CSP tight, and prefer session-only storage by default?
- Providers without CORS need the user's own gateway (0002) or the Local mode (0001).

## Decision

_Pending._

## Implementation notes

_Pending._
