# 0011 — Remove gateway secrets from client bundles

| Field | Value |
|---|---|
| Status | Implemented (owner must rotate the secret; see notes) |
| Area | `reportist-video`, `reportist-chat`, `reportist-game`, `reportist-ai-gateway` |
| Proposal PR | [#13](https://github.com/EoUReDIt/PenguinCut/pull/13) |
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

Accepted by the owner in chat on 2026-11-29 ("cycle through the PRs"). One change from the plan: **no secret-injecting server proxy.**

- A same-origin proxy that adds the secret to every request lets anyone call it, so the secret stays effectively public.
- It would also hide every browser behind the gateway's "has the secret" path, which skips the new per-IP limit.

The browser now sends no secret. The gateway accepts browser traffic by `Origin` allow-list plus a per-IP limit. The secret is for servers and self-hosters only.

## Implementation notes

- **Gateway** (`reportist-ai-gateway/src/middleware/auth.ts`, `src/config/env.ts`):
  - A request passes in one of these cases:
    1. a public path (unchanged);
    2. `Authorization: Bearer <GATEWAY_SECRET>`, only when the server secret is non-empty (an empty Bearer no longer matches an empty secret);
    3. an `Origin` listed in `GATEWAY_ALLOWED_ORIGINS` (comma-separated, trailing slash ignored), within `GATEWAY_ORIGIN_RATE_LIMIT` requests per IP per minute (default 20; a fixed 1-minute window, counted per serverless instance, so the limit is approximate).
  - The IP is read from `cf-connecting-ip`, then the first `x-forwarded-for` entry, then `x-real-ip`.
  - Over the limit: `429 RATE_LIMITED` with `Retry-After`. A wrong or stale secret from an allowed Origin still passes as anonymous, so old browser configs keep working.
  - With an empty allow-list, the gateway only accepts the secret, as before.
- **Pre-existing hole fixed:** the auth hook was a *local* Elysia hook (the default in Elysia 1.x), so it never ran for the app's routes, and **the deployed gateway was not checking the secret at all.**
  - The hook is now `{ as: 'scoped' }` on a named plugin (`gateway-auth`), so the second `.use()` in `debugRoute` is deduplicated.
  - `tests/discussions-route.test.ts` now sends the secret; it had only passed because of the hole.
  - New tests in `tests/auth-origin.test.ts`.
- **Clients:**
  - `DEFAULT_GATEWAY_SECRET` / `gatewaySecret` default to `''` in video, game and chat. `VITE_GATEWAY_SECRET` is gone.
  - `gatewayAuthHeaders(secret)` adds `Authorization` only when a secret is set.
  - The chat and game settings keep the secret field, for self-hosted gateways.
  - Ollama calls still send the dummy `Bearer ollama`.
- **Dev:** `reportist-video/vite.config.ts` adds `Authorization` on the `/v1` dev proxy from a non-`VITE_` `GATEWAY_SECRET` in `.env.local`. Node reads it, so it never reaches the bundle.
- **Guards:**
  - `.githooks/pre-commit` blocks a `gateway…secret` assignment with a literal of 16+ characters in `reportist-{video,game,chat}/src`.
  - `src/eval/securityEval.ts` (run by `verify:highlights`) checks the default is empty, checks header behavior, and runs the same pattern across multiple lines over the video services. The pattern catches all three old literals from git history.
- **Checked:** `vite build` of all three apps contains **0** occurrences of the old secret (counted without printing it). The gateway bundle `api/index.js` was rebuilt.
- **Owner actions (blockers):**
  1. **Rotate the old secret.** It is still in git history and in already-deployed bundles; treat it as compromised.
  2. On the gateway project, set `GATEWAY_ALLOWED_ORIGINS` (e.g. `https://penguincut.com,https://www.penguincut.com`, plus the chat and game domains) and optionally `GATEWAY_ORIGIN_RATE_LIMIT`.
  3. Deploy the gateway **before** the front-ends. With the auth fix and no allow-list, secret-less browser calls get 401.
- **Untested:**
  - whether Vercel's external `/v1` rewrite forwards the browser's `Origin` and real client IP to the gateway (expected, not verified);
  - a long streaming analysis through the rewrite;
  - Turnstile was not added.
  - In this fork the upstream gateway belongs to the upstream owner, so the change applies once they deploy it, or once you self-host (0002).
