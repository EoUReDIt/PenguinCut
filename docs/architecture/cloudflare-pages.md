# Private hosting on Cloudflare Pages + Access (reportist-video)

Proposal [0012](../proposals/0012-cloudflare-private-hosting.md). This guide hosts PenguinCut (`reportist-video`) for free behind an email login:

- **Cloudflare Pages** serves the static Vite build.
- **Cloudflare Access** (Zero Trust, free for up to 50 users) puts an email login in front of it.

Rendering still runs on the visitor's GPU, so it is as fast as on Vercel.

The repository already contains everything Pages needs:

| File | What it does |
|---|---|
| `reportist-video/public/_redirects`, `public/_headers` | Generated from `vercel.json` by `npm run pages:config`; `npm run verify:highlights` fails if they drift |
| `reportist-video/functions/v1/[[path]].ts`, `functions/health.ts` | Pages Functions that replace Vercel's `/v1/*` and `/health` rewrites: they forward to your gateway (`GATEWAY_URL`) and can add `GATEWAY_SECRET` server-side |
| `reportist-video/src/services/pagesGatewayProxy.ts` | The proxy logic the Functions use (checked by `verify:highlights`) |

> Agents can't reach Cloudflare. The dashboard steps below are for the owner.

## 1. Deploy the gateway first

Deploy `reportist-ai-gateway` (Vercel, Coolify…) and note its URL, e.g. `https://my-gateway.vercel.app`. Then pick one of two setups:

- **Recommended:** the Function sends the secret.
  - Set `GATEWAY_SECRET` on the gateway.
  - Put the same value in Pages as a runtime secret (step 3).
  - Browsers never see it, and Access stops strangers from using the proxy.
- **Without a secret:**
  - add the Pages origin (`https://<project>.pages.dev` and any custom domain) to the gateway's `GATEWAY_ALLOWED_ORIGINS`;
  - the per-IP origin limit then applies (proposal 0011).

## 2. Create the Pages project

Dashboard → **Workers & Pages → Create → Pages → Connect to Git**, then pick this repository.

| Setting | Value |
|---|---|
| Production branch | `main` (or a branch of your own; pushing `main` also deploys Vercel/HF) |
| Root directory | `reportist-video` |
| Build command | `npm ci && npm run build` |
| Build output directory | `dist` |

Because the root directory is `reportist-video`, Pages finds `functions/` and builds the Functions automatically.

## 3. Environment variables

Settings → **Variables and Secrets**. Set them for both Production and Preview.

| Name | Type | Value |
|---|---|---|
| `NODE_VERSION` | build variable | `22` |
| `GATEWAY_URL` | runtime **secret** | your gateway URL (no trailing `/v1`) |
| `GATEWAY_SECRET` | runtime **secret** (optional) | same value as the gateway's `GATEWAY_SECRET` |
| `VITE_GATEWAY_URL` | build variable | leave **empty**, so the app calls same-origin `/v1` and the Function proxies it |
| `VITE_ANALYZER_QUEUE_URL` | build variable (optional) | your own analyzer Space, only if you run one (0004) |
| `VITE_HOSTED_GATEWAY_ENABLED` | build variable (optional) | `false` for local Ollama or direct keys only (0001 / 0003); then the Function is unused |

- If `GATEWAY_URL` is not set, `/v1/*` answers **503**. It never falls back to the upstream owner's gateway.
- Never set a `VITE_*` variable to a secret: Vite bakes those into the public bundle.

## 4. Put Access in front

Zero Trust → **Access → Applications → Add an application → Self-hosted**:

1. Add **two** public hostnames:
   - `<project>.pages.dev`;
   - `*.<project>.pages.dev`, which covers preview deployments, each of which gets its own URL.

   Add your custom domain too if you attach one.
2. Policy: **Allow**, Include → **Emails** → your address (or **Emails ending in** for a team).
3. Session duration: as you like (e.g. 24 h).

Access protects the whole hostname, including `/v1/*`. That is what stops strangers from spending your gateway credits through the Function. The Function drops the Access cookie (`CF_Authorization`) and the `cf-access-*` headers before calling the gateway.

## 5. Check it

- [ ] A private window on `https://<project>.pages.dev/studio` shows the Access login, not the app.
- [ ] A preview URL (`https://<hash>.<project>.pages.dev`) also shows the login.
- [ ] After logging in, `/studio` loads, and `/health` returns the gateway's health JSON.
- [ ] A full analysis and export works. In DevTools → Network, calls go to `/v1/...` on the Pages host with status 200, and no request carries your secret.
- [ ] `/ko` redirects to `/ko/`, and `/assets/*` responses have `Cache-Control: public, max-age=31536000, immutable`.

## Differences from the Vercel deployment

- **Pretty URLs:** Pages serves `studio.html` at `/studio` by itself, so `vercel.json`'s `/studio → /studio.html` rewrite isn't copied.
- **Not copied:**
  - the host-based redirect for the upstream owner's old domain (`_redirects` can't match on host);
  - the external `/v1/*` and `/health` rewrites, which the Functions replace.
- **Functions limits:** the free plan has CPU-time limits (and 100 k requests/day). Streaming an LLM answer is mostly waiting on I/O, which doesn't count as CPU, but test a long analysis once. If it fails, set an absolute `VITE_GATEWAY_URL` and allow the Pages origin in the gateway's CORS and `GATEWAY_ALLOWED_ORIGINS`. The app then calls the gateway directly, and the Function isn't used.
- **No COOP/COEP headers:** the app doesn't use `SharedArrayBuffer` (WebCodecs doesn't need it), so none are set, as on Vercel.
- **Keep the files in sync:** after editing `vercel.json`, run `cd reportist-video && npm run pages:config` and commit the two generated files.
