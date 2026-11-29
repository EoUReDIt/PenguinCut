# Self-Hosting with Coolify

This guide deploys the monorepo's services to your own server with [Coolify](https://coolify.io) (v4) instead of Vercel and Hugging Face Spaces. Supabase stays where it is (managed Supabase); only the app containers move.

Every service has its own `Dockerfile`, so each one is a separate Coolify **Application** using the **Dockerfile** build pack, pointed at the service folder with **Base Directory**.

## 1. Build-pack files in this repository

What exists per service, and what Coolify uses:

| Service | Stack | Coolify build pack | Files Coolify uses | Container port |
| :--- | :--- | :--- | :--- | :--- |
| `reportist-analyzer/` | Python 3.12 FastAPI + Bun sidecar | Dockerfile | `Dockerfile`, `.dockerignore`, `requirements.txt`, `opencode-shim/package.json` + `bun.lock` | `7860` |
| `reportist-ai-gateway/` | Bun + Elysia | Dockerfile | `Dockerfile`, `.dockerignore`, `package.json`, `bun.lock`, `bunfig.toml` | `3000` |
| `reportist-admin/` | Next.js 16 | Dockerfile | `Dockerfile`, `.dockerignore`, `package.json`, `package-lock.json` | `3000` |
| `reportist-chat/` | Vite SPA → nginx | Dockerfile | `Dockerfile`, `.dockerignore`, `nginx/default.conf.template`, `bun.lock` | `80` |
| `reportist-game/` | Vite SPA → nginx | Dockerfile | `Dockerfile`, `.dockerignore`, `nginx/default.conf.template`, `bun.lock` | `80` |
| `reportist-video/` | Vite multi-page site → nginx | Dockerfile | `Dockerfile`, `.dockerignore`, `nginx/default.conf.template`, `package-lock.json` | `80` |

Files that Coolify **ignores** (they keep the existing Vercel / Hugging Face deploys working):

| File | Used by |
| :--- | :--- |
| `*/vercel.json`, `reportist-ai-gateway/api/index.js` | Vercel (rewrites, headers, serverless entry). The nginx templates above reproduce the parts that matter: the `/v1` + `/health` proxy to the gateway, SPA fallback, `/studio`, and cache headers. |
| `.github/workflows/deploy-vercel.yml`, `.github/workflows/deploy-hf.yml` | GitHub Actions deploys to Vercel and the Hugging Face Space on every push to `main`. |
| `.github/workflows/ci.yml` | CI checks (still useful with Coolify). |
| `reportist-analyzer/pyproject.toml` | Ruff config only; the image installs from `requirements.txt`. |

Notes:

- There is no `nixpacks.toml`, `railpack.json`, `Procfile`, or root `docker-compose.yml`. Don't use the Nixpacks/Railpack build packs for the Vite apps: you would lose the nginx `/v1` proxy and the browser would call the gateway cross-origin.
- `reportist-chat/` and `reportist-game/` only have `bun.lock`, so their images build with Bun. `reportist-video/` and `reportist-admin/` build with `npm ci` from `package-lock.json`.
- `promo-penguincut/` is mentioned in `AGENTS.md` but is not in this repository.

## 2. Prerequisites

1. A server with Coolify v4 installed. 2 vCPU / 4 GB RAM is a comfortable minimum for all six services: the analyzer runs 13 LLM calls in parallel, and the Next.js and Vite builds are memory-hungry.
2. In Coolify, **Sources → + Add → GitHub App**, installed on the repository. The GitHub App gives you private-repo access and push-to-deploy webhooks.
3. DNS: an `A` record per subdomain (or one wildcard `*.example.com`) pointing at the Coolify server. Coolify's proxy (Traefik or Caddy) issues Let's Encrypt certificates when you set an `https://` domain.
4. Your existing Supabase project's URL, anon key, and service-role key.

## 3. Common steps for every service

For each row in the table above:

1. **Project → + New → Application → Private Repository (with GitHub App)** → pick this repository, branch `main`.
2. **Build Pack**: `Dockerfile`.
3. **Base Directory**: the service folder, e.g. `/reportist-ai-gateway`. The Docker build context is that folder.
4. **Dockerfile Location**: `/Dockerfile` (relative to the base directory).
5. **Ports Exposes**: the container port from the table (`7860`, `3000`, or `80`).
6. **Domains**: e.g. `https://gateway.example.com`. Coolify routes the domain to the exposed port.
7. **Watch Paths**: `reportist-ai-gateway/**` (the service's own folder), so a push only redeploys the services that changed.
8. **Environment Variables**: paste them from the service's `.env.example` and fill in real values (see section 4).
   - Variables that must be baked into the client bundle (`VITE_*`, `NEXT_PUBLIC_*`) must have **Build Variable** checked; Coolify passes them to the matching `ARG`s in the Dockerfile.
   - Everything else is a runtime variable. Mark secrets as such, and never give a secret a `VITE_` or `NEXT_PUBLIC_` prefix.
9. **Deploy**.

Recommended deploy order: **gateway → analyzer → admin → chat / game / video**. Each later service needs the URL of an earlier one.

## 4. Per-service settings

### 4.1 `reportist-ai-gateway` (Bun + Elysia, port 3000)

- `Dockerfile` runs `bun src/index.ts`, which calls `Bun.serve()` on `$PORT` (default `3000`).
- The image includes a Docker `HEALTHCHECK` that probes `/health` with Bun, because the slim image has no `curl`/`wget`. Leave Coolify's own health check **off** for this app, or it will fail for lack of those tools.
- Runtime variables (see `reportist-ai-gateway/.env.example`):

| Variable | Required | Notes |
| :--- | :--- | :--- |
| `GATEWAY_SECRET` | Yes | Bearer token clients send in `Authorization`. |
| `OPENROUTER_API_KEY` | Yes | Comma-separated pool of keys. |
| `CLINE_API_KEY`, `KILO_API_KEY`, `GEMINI_API_KEY` | No | Optional fallback providers. |
| `OPENCODE_API_KEYS`, `OPENCODE_BRIDGE_URL` | No | OpenCode bridge. Point `OPENCODE_BRIDGE_URL` at `https://<analyzer-domain>/api/opencode/v1/chat/completions`. |

- Cooldown and quota state is kept **in memory**, so run a single replica. A restart clears cooldowns.
- Unlike the Vercel Hobby plan, there is no 10-second function limit, so long streaming responses are fine.

### 4.2 `reportist-analyzer` (FastAPI, port 7860)

- Uses the existing `Dockerfile` unchanged (it is the same image the Hugging Face Space builds). It starts `uvicorn app.main:app` on port `7860`.
- **Health check**: path `/health`, port `7860`. `curl` is installed in the image, so Coolify's health check works here.
- **Run exactly one instance.** APScheduler jobs, the in-memory job queue (`/api/queue/*`), and pipeline progress (`/api/scheduler/progress`) all live in process memory. A second replica would run every scheduled job twice and split the queue.
- **Persistent storage (optional)**: reports are also written as Markdown under `/app/docs/report`. Add a volume mounted at `/app/docs/report` if you want those files to survive redeploys; Supabase remains the source of truth either way.
- Scheduled jobs use `Asia/Seoul` explicitly, so the server's timezone doesn't matter.
- Runtime variables (see `reportist-analyzer/.env.example`). The most important ones:

| Variable | Required | Notes |
| :--- | :--- | :--- |
| `ENV` | Yes | `production` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` | Yes | The anon key is needed to verify admin JWTs. |
| `AI_GATEWAY_URL` | Yes | `https://<gateway-domain>` |
| `AI_GATEWAY_SECRET` | Yes | Same value as the gateway's `GATEWAY_SECRET`. |
| `AI_GATEWAY_MODEL`, `AI_CONCURRENCY`, `AI_GATEWAY_MAX_TOKENS` | No | Tuning; defaults are in `.env.example`. |
| `OPENCODE_SHIM_ENABLED`, `OPENCODE_API_KEYS` | No | Bun sidecar for OpenCode models; set `OPENCODE_SHIM_ENABLED=false` if unused. |
| `DISCORD_WEBHOOK_URL` | No | Pipeline and error alerts. |
| `DRY_RUN` | No | Defaults to `true`; keep it `true`. |

- Don't set the broker variables (`TOSS_*`, `KIS_*`, `DEFAULT_BROKER`) to real credentials: the project is analysis-only (`docs/rules/safety-rules.md`).
- CORS is open (`allow_origins=["*"]`), so the admin and video apps can call it from their own domains.

### 4.3 `reportist-admin` (Next.js 16, port 3000)

- `Dockerfile` runs `npm ci`, then `npm run build`, then `next start -H 0.0.0.0 -p $PORT`.
- `next/font/google` downloads fonts during the build, so the build needs outbound internet access (normal on a Coolify server).
- **Build Variables** (checked as *Build Variable*; see `reportist-admin/.env.example`):
  `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_ANALYZER_URL` (`https://<analyzer-domain>`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_PORTONE_STORE_ID`, `NEXT_PUBLIC_PORTONE_CHANNEL_KEY_BILLING`, `NEXT_PUBLIC_PORTONE_CHANNEL_KEY_ONETIME`, `NEXT_PUBLIC_PORTONE_CHANNEL_KEY_EASYPAY`, `NEXT_PUBLIC_PORTONE_CHANNEL_KEY_CARD`.
  Changing any of these requires a **redeploy** (a rebuild), not just a restart.
- **Runtime-only secrets**: `SUPABASE_SERVICE_ROLE_KEY`, `PORTONE_API_SECRET`. Leave `ALLOW_DEV_SIMULATION` / `NEXT_PUBLIC_ALLOW_DEV_SIMULATION` empty in production.
- **Health check**: path `/`, port `3000` (`wget` from Alpine's BusyBox is available).
- **Domains**: the app treats `www.reportist.kr` as canonical (`next.config.ts`, `src/lib/siteConfig.ts`). Add both `https://www.reportist.kr` and `https://reportist.kr` to the Coolify domains, and set the application's domain redirect option to *redirect to www*, so there is exactly one apex → www redirect. On Vercel this lived in the Domains dashboard.

### 4.4 `reportist-chat` and `reportist-game` (Vite SPA → nginx, port 80)

- Stage 1 builds `dist/` with Bun (`bun install --frozen-lockfile && bun run build`, which also runs `tsc -b`). Stage 2 serves it with `nginx:1.29-alpine`.
- `nginx/default.conf.template` reproduces `vercel.json`:
  - `/v1/*` and `/health` → proxied to `GATEWAY_UPSTREAM` (streaming-friendly: buffering off, 300 s read timeout, 50 MB bodies);
  - every other path falls back to `/index.html` (SPA routing);
  - `/assets/*` is cached for a year (`immutable`).
- **Runtime variable**: `GATEWAY_UPSTREAM` — scheme + host with **no trailing slash**, e.g. `https://gateway.example.com`. It defaults to the current public gateway (`https://seedtick-ai-gateway.vercel.app`). It is substituted into the nginx config when the container starts, so changing it only needs a restart.
- No build variables are needed. Both apps let users change the gateway URL and secret in their settings screens. Their defaults are hard-coded in `src/services/api.ts` (chat) and `src/services/decisionsApi.ts` (game).
- **Health check**: path `/`, port `80`.

### 4.5 `reportist-video` / PenguinCut (Vite multi-page site → nginx, port 80)

- Stage 1 runs `npm ci && npm run build`. `prebuild` runs `npm run seo` to regenerate the landing pages and sitemaps before `tsc -b && vite build`. Stage 2 serves `dist/` with nginx.
- `nginx/default.conf.template` reproduces the important parts of `vercel.json`:
  - `/studio` serves `studio.html`; `/studio/` → 301 `/studio`; `/en` → 301 `/`;
  - `/ko` → 301 `/ko/` (and likewise for every directory page) → `index.html`;
  - `/v1/*` and `/health` are proxied to `GATEWAY_UPSTREAM`;
  - the `X-Content-Type-Options` and `Referrer-Policy` headers, and the cache headers for `/assets`, `/media`, `*.mp3`, and `landing*.css|js`.
  - Not carried over: the `video.reportist.kr` → `penguincut.com/studio` host redirect. Add the old host as a separate Coolify app or a proxy redirect if you still need it.
- **Build Variables** (see `reportist-video/.env.example`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_YOUTUBE_API_KEY` (optional), `VITE_GATEWAY_SECRET` (optional), `VITE_GATEWAY_URL` (leave empty to use the same-origin `/v1` proxy), `VITE_ANALYZER_QUEUE_URL` (`https://<analyzer-domain>`), `VITE_ANALYZER_QUEUE_ENABLED`.
  These are compiled into the public JavaScript bundle. Docker prints a `SecretsUsedInArgOrEnv` warning for them during the build; that's expected, but only put values here that are safe to publish.
- **Runtime variable**: `GATEWAY_UPSTREAM` (same as 4.4).
- **Domains**: `https://penguincut.com` plus `https://www.penguincut.com`, with the domain redirect option set to *redirect to non-www*, matching the SEO guide in `reportist-video/docs/seo/README.md`.
- **Health check**: path `/`, port `80`.

## 5. Connecting the services

All browser-facing calls go through public HTTPS domains, so the simplest wiring is to use each service's Coolify domain:

```
admin  ──NEXT_PUBLIC_ANALYZER_URL──▶ analyzer ──AI_GATEWAY_URL──▶ gateway
video  ──VITE_ANALYZER_QUEUE_URL───▶ analyzer
video / chat / game ──/v1 (nginx, GATEWAY_UPSTREAM)──▶ gateway
gateway ──OPENCODE_BRIDGE_URL──▶ analyzer (/api/opencode/...)
```

To keep the nginx → gateway hop inside the server, you can point `GATEWAY_UPSTREAM` at the gateway's internal Docker hostname instead (for example `http://<gateway-container-name>:3000`; both apps must be on the same Coolify network). nginx resolves that name once at startup, so start the gateway first.

## 6. Moving off Vercel / Hugging Face

Coolify can run in parallel with the current setup. When you switch over:

1. Deploy everything on Coolify and test it on temporary subdomains.
2. Move DNS for the production domains (`www.reportist.kr`, `penguincut.com`, …) to the Coolify server and update each app's **Domains**.
3. Update the URLs that point at the old hosts:
   - the analyzer's `AI_GATEWAY_URL`, the admin's `NEXT_PUBLIC_ANALYZER_URL`, the video app's `VITE_ANALYZER_QUEUE_URL`, and `GATEWAY_UPSTREAM` on the nginx apps;
   - the hard-coded defaults still pointing at `seedtick-ai-gateway.vercel.app` / `younginpiniti-coin-bridge.hf.space`: `reportist-chat/src/services/api.ts`, `reportist-game/src/services/decisionsApi.ts`, `reportist-video/src/services/analyzerQueueService.ts`, and the dev proxies in `*/vite.config.ts`.
4. Disable `.github/workflows/deploy-vercel.yml` and `.github/workflows/deploy-hf.yml` (or delete their secrets). Otherwise every push to `main` still deploys to Vercel and Hugging Face as well. Keep `ci.yml`.
5. With the GitHub App source, Coolify redeploys on push automatically. **Watch Paths** limit that to the services whose folders changed.

## 7. Building the images locally

The same images build with plain Docker from the repository root:

```bash
docker build -t reportist-ai-gateway reportist-ai-gateway
```

```bash
docker run --rm -p 3000:3000 -e GATEWAY_SECRET=dev -e OPENROUTER_API_KEY=sk-or-... reportist-ai-gateway
```

```bash
docker build -t reportist-video --build-arg VITE_SUPABASE_URL=https://xxx.supabase.co reportist-video
```

```bash
docker run --rm -p 8080:80 --add-host=host.docker.internal:host-gateway -e GATEWAY_UPSTREAM=http://host.docker.internal:3000 reportist-video
```

Swap in `reportist-analyzer` (port 7860), `reportist-admin` (3000), `reportist-chat` (80), or `reportist-game` (80) the same way.

## 8. Troubleshooting

| Symptom | Cause / fix |
| :--- | :--- |
| Vite/Next app shows old or empty config values | A `VITE_*` / `NEXT_PUBLIC_*` variable wasn't marked **Build Variable**, or you restarted instead of redeploying. |
| nginx container exits with `host not found in upstream` | `GATEWAY_UPSTREAM` points at a hostname that doesn't resolve when nginx starts (gateway not running yet, or not on the same network). Use the public gateway URL or start the gateway first. |
| `/v1/...` returns 404 from the gateway | `GATEWAY_UPSTREAM` has a trailing slash or path. Use only scheme + host (+ port). |
| Gateway deployment marked unhealthy in Coolify | Coolify's health check needs `curl`/`wget`, which the Bun slim image lacks. Turn Coolify's check off; the image's own `HEALTHCHECK` still runs. |
| Scheduled jobs run twice | More than one analyzer container is running. Keep it at one instance. |
| Admin build fails fetching fonts | The build server has no outbound access to `fonts.googleapis.com` / `fonts.gstatic.com`. |
| Analyzer build is slow | `requirements.txt` installs `yfinance`, `curl_cffi`, and friends on every rebuild after a requirements change; later builds reuse Docker's layer cache. |
