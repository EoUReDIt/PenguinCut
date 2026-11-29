# 0002 — Hosted gateway toggle & configurable endpoints

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` (also `reportist-chat`, `reportist-game`) |
| Proposal PR | this PR |
| Implementation PR | — |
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

_Pending._

## Implementation notes

_Pending._
