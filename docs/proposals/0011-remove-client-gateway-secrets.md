# 0011 — Remove gateway secrets from client bundles

| Field | Value |
|---|---|
| Status | Proposed (security) |
| Area | `reportist-video`, `reportist-chat`, `reportist-game`, `reportist-ai-gateway` |
| Proposal PR | this PR |
| Implementation PR | — |
| Depends on | 0002 helps (endpoint config) |

## Summary

Three front-ends ship a **gateway shared secret in their JavaScript bundles** as a fallback default. Anyone can read it in DevTools and use the gateway's provider keys. This proposal moves secret injection server-side and replaces it with origin- and rate-based protection.

> The values are intentionally not reproduced here. Locations only.

## Current behavior

| File | Constant |
|---|---|
| `reportist-video/src/services/gatewayClient.ts` | `DEFAULT_GATEWAY_SECRET`: `VITE_GATEWAY_SECRET` or a hard-coded fallback string. The code comment already admits it is extractable. |
| `reportist-game/src/services/decisionsApi.ts` | `DEFAULT_GATEWAY_SECRET`: hard-coded |
| `reportist-chat/src/services/api.ts` | Default config object contains a hard-coded `gatewaySecret`, sent as `Authorization: Bearer` |

Even `VITE_GATEWAY_SECRET` ends up in the bundle, because every `VITE_*` value is public by design.

## Implementation plan

1. **Server-side injection.** Same-origin proxies add the secret, so the browser never has it:
   - **Vercel:** a small Edge or Node function at `/api/ai/*` that adds `x-gateway-secret` from a server env var (not `VITE_`) and streams the response through. The comment in `gatewayClient.ts` notes timeouts on long streams; use a Node runtime with streaming and `maxDuration` set, or the gateway's own streaming keep-alive.
   - **Coolify, nginx or Caddy:** a reverse-proxy rule that adds the header (see `docs/architecture/coolify.md`).
2. **Gateway hardening** (`reportist-ai-gateway`):
   - accept either the secret or an allow-listed `Origin` plus a per-IP rate limit;
   - optionally require Cloudflare Turnstile tokens for anonymous use.
3. **Client cleanup.**
   - Delete the hard-coded fallbacks.
   - `DEFAULT_GATEWAY_SECRET` becomes `''`, and the gateway path uses the same-origin proxy.
   - The chat and game settings modals keep a manual secret field, for self-hosters only.
4. **Rotate** the exposed secret on the gateway after deploying. It must be treated as compromised.
5. **Pre-commit.** Extend `.githooks/pre-commit`'s secret guard to flag `*_SECRET = '...'` literals in `src/`.

## Files to change

| File | Change |
|---|---|
| `reportist-video/src/services/gatewayClient.ts` | Remove the fallback literal |
| `reportist-game/src/services/decisionsApi.ts`, `SettingsModal.tsx` | Remove the default |
| `reportist-chat/src/services/api.ts`, `SettingsModal.tsx` | Remove the default |
| `reportist-video/api/ai/[...path].ts` (or similar) | **New** server proxy |
| `reportist-ai-gateway/src/...` (auth middleware) | Origin allow-list + rate limit |
| `.githooks/pre-commit` | Literal-secret pattern |

## Verification

- `reportist-video`: `npm run typecheck`
- `reportist-game`: `npm run typecheck`
- `reportist-chat`: `npm run lint && npm run typecheck`
- `reportist-ai-gateway`: `bun run typecheck && bun test`
- Manual: search the built `dist/` for the old secret. **No match expected.** Analysis still works through the same-origin proxy.

## Risks & open questions

- The upstream owner controls the shared gateway. In this fork, the fix only fully applies to a self-hosted gateway (0002).
- Streaming through a serverless function has time limits; test with a long analysis.

## Decision

_Pending._

## Implementation notes

_Pending._
