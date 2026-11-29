# 0002 — Hosted gateway toggle & configurable endpoints

| Field | Value |
|---|---|
| Status | Implemented |
| Area | `reportist-video` (also `reportist-chat`, `reportist-game`) |
| Proposal PR | [#4](https://github.com/EoUReDIt/PenguinCut/pull/4) |
| Implementation PR | [#19](https://github.com/EoUReDIt/PenguinCut/pull/19) |
| Depends on | — (0001 and 0003 provide the "off" alternatives) |

## Summary

Make the hosted (Vercel) gateway an explicit **on/off switch** with a configurable URL. Stop the forks silently depending on the upstream owner's deployments (`seedtick-ai-gateway.vercel.app`, `younginpiniti-coin-bridge.hf.space`).

## Current behavior

- `DEFAULT_GATEWAY_URL` in `reportist-video/src/services/gatewayClient.ts` is `VITE_GATEWAY_URL` or `''`. An empty value means the same-origin `/v1`, which `reportist-video/vercel.json` rewrites to **`https://seedtick-ai-gateway.vercel.app/v1/:path*`**, the upstream owner's gateway.
- `DEFAULT_ANALYZER_QUEUE_URL` (`analyzerQueueService.ts`) is `VITE_ANALYZER_QUEUE_URL` or **`https://younginpiniti-coin-bridge.hf.space`**.
- `reportist-chat/src/services/api.ts` and `reportist-game/src/services/decisionsApi.ts` hard-code `DEFAULT_GATEWAY_URL = 'https://seedtick-ai-gateway.vercel.app'`.
- There is no runtime UI toggle. The only switch is the build-time `VITE_ANALYZER_QUEUE_ENABLED`.

## Implementation plan

1. **One endpoint config module.** Add `reportist-video/src/services/endpointConfig.ts`, resolved in this order: runtime override (localStorage `reportist_endpoints_v1`) → `VITE_*` env → built-in default. It exports:
   - `getGatewayUrl()`;
   - `isHostedGatewayEnabled()`;
   - `getAnalyzerQueueUrl()`;
   - `isAnalyzerQueueEnabled()`, which moves here from `analyzerQueueService.ts`.
2. **Toggle semantics.**
   - **Hosted gateway ON:** current behavior, using the configured URL.
   - **Hosted gateway OFF:** never call the gateway or the queue. Analysis needs Local (0001) or Direct key (0003) mode. If neither is configured, show a setup prompt. Never fail silently into a hosted call.
3. **Defaults for forks.**
   - Build-time `VITE_HOSTED_GATEWAY_ENABLED` (default `true` to keep upstream behavior).
   - Document that a fork should set `VITE_GATEWAY_URL` to its own deployment, or turn the gateway off.
   - Replace the `vercel.json` `/v1` rewrite destination with a placeholder comment in the docs. Keep the rewrite itself, because same-origin avoids CORS.
4. **Settings UI.** An "AI backend" section with:
   - the hosted gateway switch;
   - a gateway URL field with a "Test" button (`GET {url}/health` or `/v1/models`);
   - a queue switch and URL.

   Show a one-line summary of the current route ("Using: Local Ollama · qwen2.5vl:7b").
5. **Chat and game.** Read the same env vars (`VITE_GATEWAY_URL`). Remove the hard-coded upstream default, or keep it only behind an explicit env value.
6. **Coolify and Vercel docs.** Update `docs/architecture/coolify.md` and the deployment doc with the new variables.

## Files to change

| File | Change |
|---|---|
| `reportist-video/src/services/endpointConfig.ts` | **New** |
| `reportist-video/src/services/gatewayClient.ts`, `analyzerQueueService.ts`, `subtitleRefineService.ts` | Use `endpointConfig` |
| `reportist-video/vercel.json` | Document or parametrize the `/v1` rewrite target |
| AI settings modal + i18n | Toggle, URLs, test button |
| `reportist-chat/src/services/api.ts`, `reportist-game/src/services/decisionsApi.ts` | Env-driven URL |
| `docs/architecture/coolify.md`, `.env.example` files | New variables |

## Verification

- `reportist-video`: `npm run typecheck`
- `reportist-chat`: `npm run lint && npm run typecheck`
- `reportist-game`: `npm run typecheck`
- Manual: gateway OFF and no local or key setup → a setup prompt appears and DevTools shows no requests to `vercel.app` or `hf.space`.

## Risks & open questions

- `vercel.json` rewrites can't read env vars. A fork on Vercel must edit the file or use an absolute `VITE_GATEWAY_URL` plus gateway CORS. Decide which to recommend.
- Do we keep the upstream URL as the default at all? Using someone else's free gateway from a fork may break without warning.

## Decision

Accepted by the owner on 2026-11-29 ("cycle through the PRs").

- **Keep the upstream defaults** (`VITE_HOSTED_GATEWAY_ENABLED=true`, same-origin `/v1`, upstream HF queue), so the live deployment doesn't change. Forks are told in `docs/architecture/deployment.md` to point at their own gateway or turn hosting off.
- **Vercel:** recommend editing the `/v1` rewrite destination (same-origin, no CORS). An absolute `VITE_GATEWAY_URL` plus gateway CORS is the alternative, and the only option on Coolify/static hosts.
- **Hosted OFF before 0001/0003 exist:** analysis does not fail. It uses the existing network-free `smart-local-fallback` cuts, logs why, and the settings block says how to get AI analysis back. Subtitles use the rule-based cleaner; the penguin-stage chat uses its local lines.

## Implementation notes

- **`src/services/endpointConfig.ts`** (new): override (localStorage `reportist_endpoints_v1`) → `VITE_*` → built-in default.
  - `isHostedGatewayEnabled()`, `getGatewayUrl()`, `isAnalyzerQueueEnabled()` (always false when hosted is off), `getAnalyzerQueueUrl()`;
  - `assertHostedGatewayEnabled()` throws `HostedGatewayDisabledError`;
  - `testGatewayUrl(url)`: `GET {url}/v1/models` without the secret; 401/403 count as reachable.
- **Wiring:**
  - `gatewayClient.ts`: `DEFAULT_CONFIG.baseUrl` is a getter, so a URL change applies without reload. `analyzeVideoHighlights` asserts before both the queue and the gateway (the `smart-local-fallback` path runs first and is untouched). `fetchVideoCapableModels` skips the gateway and returns the fallback list.
  - `analyzerQueueService.ts`: default `baseUrl` params read `getAnalyzerQueueUrl()`; `isAnalyzerQueueEnabled` is re-exported from `endpointConfig`.
  - `subtitleRefineService.ts`: hosted off → rule-based subtitles, no request.
  - `animalChatService.ts`: the three gateway calls assert inside their `try`, so they drop to the existing local fallbacks.
  - `App.tsx`: hosted off → one attempt per video (no retry delay), then the existing local fallback with a dedicated log line.
- **UI:** `AiBackendSettings.tsx` under Settings → AI analysis → "AI backend": hosted switch, gateway URL + "Test connection", queue switch + URL, and a "Current route" line. 17 new strings in all 6 locales.
- **Chat / game:** `DEFAULT_GATEWAY_URL` = `VITE_GATEWAY_URL` or the upstream URL.
- **Docs:** `reportist-video/.env.example`, `docs/architecture/deployment.md` (the Coolify guide from PR #1 is not in this branch stack; add the same table there when #1 merges).
- **Not done:**
  - BYOK still goes through the gateway (`X-User-*` headers), so it is also off when hosted is off. 0003 adds a truly direct path.
  - The "setup prompt" is the settings note plus the log line, not a modal; revisit once 0001/0003 add real alternatives.
- **Verification:**
  - video: `npm run typecheck` ✅, `npm run verify:highlights` ✅ (unchanged);
  - chat: `npm run lint && npm run typecheck` ✅ (pre-existing warnings only);
  - game: `npm run typecheck` ✅;
  - headless Chromium with external requests blocked: the settings block renders in both states, the switch persists to `reportist_endpoints_v1`, no page errors.
  - Not done: a full analysis run in a browser with DevTools open.
