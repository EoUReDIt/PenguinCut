# 0012 — Private hosting on Cloudflare Pages + Access

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` (deployment) |
| Proposal PR | this PR |
| Implementation PR | — |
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

_Pending._

## Implementation notes

_Pending._
