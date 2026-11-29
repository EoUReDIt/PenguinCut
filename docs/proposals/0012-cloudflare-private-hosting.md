# 0012 — Private hosting on Cloudflare Pages + Access

| Field | Value |
|---|---|
| Status | Implemented (config + docs; dashboard steps are the owner's) |
| Area | `reportist-video` (deployment) |
| Proposal PR | [#14](https://github.com/EoUReDIt/PenguinCut/pull/14) |
| Implementation PR | [#28](https://github.com/EoUReDIt/PenguinCut/pull/28) |
| Depends on | 0002 (gateway URL config); 0011 (secret proxy) is recommended |

## Summary

Host the video app privately for free. Cloudflare Pages serves the static Vite build, and Cloudflare Access (Zero Trust, free for up to 50 users) puts an email-login wall in front of it. Rendering still happens on the visitor's own GPU, so it is as fast as the Vercel deployment.

## Why

- **Vercel Hobby:** no password protection on production.
- **Vercel Pro:** costs money (Pro plus an add-on for protecting projects).
- **Coolify:** needs a VPS.
- **Pages + Access:** $0 for personal use. The app is a static SPA plus API calls, which suits Pages.

## Implementation plan

1. **Build config.**
   - Root `reportist-video`.
   - Build command `npm ci && npm run build`.
   - Output directory `dist`.
   - Node version pinned with `NODE_VERSION`.
2. **Translate `vercel.json`.**
   - Redirects → `public/_redirects`.
   - Headers (COOP/COEP if needed for `SharedArrayBuffer`, cache headers) → `public/_headers`.
   - The `/v1/*` rewrite (proxy to the gateway) → a Pages Function at `functions/v1/[[path]].ts` that forwards to `env.GATEWAY_URL` and can inject the secret server-side (0011).
3. **Access.** In Zero Trust → Access → Applications, add a self-hosted app for `<project>.pages.dev` *and* the preview subdomains (`*.<project>.pages.dev`), with the policy "Emails: you".
4. **Env vars.** Set `VITE_GATEWAY_URL`, `VITE_ANALYZER_QUEUE_ENABLED` and so on at build time, and `GATEWAY_URL` / `GATEWAY_SECRET` as encrypted runtime secrets for the Function.
5. **Docs.** Add `docs/architecture/cloudflare-pages.md`, mirroring the style of `docs/architecture/coolify.md`, and link it from `AGENTS.md`.

## Files to change

| File | Change |
|---|---|
| `reportist-video/public/_redirects`, `public/_headers` | **New**, generated from `vercel.json` |
| `reportist-video/functions/v1/[[path]].ts` | **New** gateway proxy |
| `docs/architecture/cloudflare-pages.md` | **New** guide |
| `AGENTS.md` | Context pointer |

## Verification

- `cd reportist-video && npm run typecheck && npm run build`
- Manual: an unauthenticated visit shows the Access login, an authenticated visit shows the app, and a full analysis and export works.

## Risks & open questions

- Pages Functions have CPU-time limits. Streaming a long LLM response is mostly I/O wait, which should be fine, but test it.
- Check whether the app needs COOP/COEP headers; WebCodecs itself doesn't.

## Decision

Accepted by the owner in chat on 2026-11-29 ("cycle through the PRs"). Agents have no Cloudflare access, so the repository side (steps 1, 2 and 5 of the plan) is implemented, and the dashboard steps (3 and 4) are written up as owner instructions in the guide.

## Implementation notes

- **Generated config.** `public/_redirects` and `public/_headers` are produced from `vercel.json` by `scripts/generate-pages-config.mjs` (`npm run pages:config`). `verify:highlights` fails when they drift, so `vercel.json` stays the single source.
- **Not translated:**
  - the host-based redirect for the upstream owner's old domain (Pages can't express it);
  - `/studio → /studio.html` (Pages pretty URLs already do this);
  - the external rewrites, which the Functions replace.
- **The `/v1` Function.**
  - The proxy logic lives in `src/services/pagesGatewayProxy.ts`, which uses Web APIs only, so the harness can test it with a fake `fetch`.
  - `functions/v1/[[path]].ts` and `functions/health.ts` are thin wrappers, typechecked by the new `tsconfig.functions.json`, which is referenced from `tsconfig.json`.
  - Without `GATEWAY_URL` it returns 503 instead of falling back to the upstream gateway, in line with 0002 and 0004.
  - Only `/v1/*` and `/health` are forwarded, and path escapes are refused.
  - The secret is added only when the caller sent no `Authorization`, so a self-hoster's own value wins.
  - `cookie`, `cf-*` and the Access headers are stripped. The client IP goes in `x-forwarded-for`.
  - `set-cookie` is not passed back. Responses stream through.
- **Open questions:**
  - Not deployed to Cloudflare: Access, the CPU-time limits on long streams, and the redirect behavior are unverified, and the checklist in `docs/architecture/cloudflare-pages.md` §5 is open.
  - COOP/COEP: none set, the same as on Vercel, because the app doesn't use `SharedArrayBuffer`.
