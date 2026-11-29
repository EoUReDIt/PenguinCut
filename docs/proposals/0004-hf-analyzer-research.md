# 0004 — Hugging Face analyzer: keep, replace or remove (research)

| Field | Value |
|---|---|
| Status | Implemented (options B + A-guards) |
| Area | `reportist-analyzer`, `reportist-video` |
| Proposal PR | [#6](https://github.com/EoUReDIt/PenguinCut/pull/6) |
| Implementation PR | [#27](https://github.com/EoUReDIt/PenguinCut/pull/27) |
| Depends on | 0002 (endpoint config) for the "remove" option |

## Summary

A research record of what the Hugging Face Space analyzer does for the video app, what it costs to keep, and three options: keep it, replace it, or remove it. The decision is left open.

## What it is

`reportist-analyzer/` is a Python 3.12 FastAPI service deployed as a Hugging Face Space (port 7860; Dockerfile also bundles Bun for `opencode-shim/`). The upstream video app points at `https://younginpiniti-coin-bridge.hf.space` by default (`DEFAULT_ANALYZER_QUEUE_URL` in `reportist-video/src/services/analyzerQueueService.ts`).

The service has two halves:

| Half | Routers | Used by the video app? |
|---|---|---|
| Stock product: screener, 13-guru reports, scheduler, curator, social | `/api/screener`, `/api/report`, `/api/scheduler` | No |
| AI job queue | `/api/queue/*` (`jobs`, `video/analyze`, `jobs/{id}`, `jobs/{id}/cancel`, `stats`, `redis/exec`) | **Yes** |
| Model bridge | `opencode` router + `opencode-shim/` sidecar at `127.0.0.1:4096` | Indirectly |
| Debug | `/debug/ai-*`, `/debug/yahoo-cookie`, `/api/ip` | No |

### The video path

1. The browser posts frames and metadata to `POST /api/queue/video/analyze`, then polls `GET /api/queue/jobs/{id}`. Polling returns `queue_position`, `estimated_wait_sec`, `progress` and `reasoning_preview`.
2. `app/domains/queue/worker.py`:
   - builds the same kind of multimodal prompt;
   - calls `ai_client.chat_messages(...)` with `temperature 0.2`, `max_tokens ≤ 8192` and a 180 s timeout;
   - parses the segments JSON.
3. `app/domains/report/ai_client.py` routes to OpenCode (via the shim), Cline or Kilo free model endpoints, using keys held as Space secrets.
4. The browser runs the result through the same `parseAndValidateSegments`.

The queue only spreads load and keeps API keys off the browser. **It doesn't run any model on Hugging Face hardware.** The queue is in memory (`redis_emulator.py`), so jobs are lost when the Space restarts or sleeps.

### How the client chooses it

`analyzeVideoHighlights` uses the queue only when all of these hold:
- `useQueue` is true;
- there is no BYOK key;
- `VITE_ANALYZER_QUEUE_ENABLED` isn't `false`;
- no cooldown is active.

Otherwise it calls the gateway directly. After repeated failures it falls back to `smart-local-fallback`.

## Findings to verify

- **No auth is visible on `/api/queue/*`, `/api/queue/redis/exec` or `/debug/*`.** `app/main.py` adds only CORS middleware. If the Space is public, anyone could:
  - read and write emulator keys;
  - enqueue jobs that spend the owner's model quota.

  Confirm the Space's visibility and add a shared-secret or Origin check whichever option is chosen.
- Free Spaces sleep after inactivity. The first request after a sleep can take a long time, which matches the "stall recovery" retry logic in `App.tsx`.

## Options

| Option | What changes | Pros | Cons |
|---|---|---|---|
| **A. Keep** (own Space) | Deploy your own copy and set `VITE_ANALYZER_QUEUE_URL` | Queue UX (position, ETA), server-held keys | You own the keys and quota; in-memory queue; sleep latency; unauthenticated routes to fix |
| **B. Replace** with the gateway only | `VITE_ANALYZER_QUEUE_ENABLED=false`; the gateway handles all calls | One fewer service; already supported | No queue position UX; gateway timeouts on long streams |
| **C. Remove** for local/BYOK users | Use 0001 (Ollama) and 0003 (direct keys); queue off | No server at all; private | Users need a GPU or a key |
| **D. Split** | Move the video queue out of the stock analyzer into a tiny service (or Gateway route) | Clean boundaries | Migration effort |

A suggested default for this fork:
- **B now:** a single env var, no code;
- **C as the user-facing modes land;**
- reconsider **A or D** only if a shared hosted service is needed.

## Implementation plan (once decided)

- **B:** set `VITE_ANALYZER_QUEUE_ENABLED=false` in the deploy env, then document it in `docs/architecture/coolify.md`.
- **C:** depends on 0001, 0002 and 0003. Remove the queue UI strings when the queue is off.
- **A or D:**
  - add an auth dependency (shared header secret plus an Origin allow-list) to `queue_router`, `opencode_router` and the debug routers;
  - gate `redis/exec` behind an env flag;
  - add Space secrets documentation.

## Verification

- `cd reportist-analyzer && pytest -q && ruff check <changed-files>` for A or D.
- `cd reportist-video && npm run typecheck` for B or C.
- Manual: with the queue disabled, DevTools shows no `hf.space` requests.

## Decision

Accepted by the owner in chat on 2026-11-29 ("cycle through the PRs"). The fork goes with the suggested default:

- **B now:** the video app's queue is **off by default** unless the build points at its own analyzer. Analysis calls the gateway directly, so a fork never silently sends frames to the upstream owner's Space.
- **C** is already available: 0001 (Ollama) and 0003 (direct keys) never touch the queue.
- **A guards anyway:** anyone who keeps or redeploys the Space gets authenticated queue routes. No other change to the stock analyzer.
- **D (split)** is not done. Reconsider it only if a shared hosted queue is needed.

## Implementation notes

**Correction to the findings above:**
- `/debug/ai-*` already required a Supabase admin (`require_admin`), and `/api/opencode/*` already required `Bearer AI_GATEWAY_SECRET`.
- The real gap was the whole `/api/queue/*` router, `redis/exec` included.
- `/debug/yahoo-cookie` and `/api/ip` stay public: they spend no quota and expose no secrets.

**Analyzer** (`app/api/queue_auth.py`, used as a router-level dependency in `app/api/routes/queue.py`):
- A request passes if it has `Authorization: Bearer <QUEUE_SECRET>` (non-empty, constant-time compare) or an `Origin` listed in `QUEUE_ALLOWED_ORIGINS` (comma-separated, case- and trailing-slash-insensitive).
- Otherwise it gets 401. With neither set, every request gets 401 (fail-closed).
- Enqueueing (`POST /jobs`, `POST /video/analyze`) from an Origin caller is limited to `QUEUE_ENQUEUE_RATE_LIMIT` per client IP per minute (default 20; 0 = off; over it → 429 + `Retry-After`).
  - The client IP is the first `X-Forwarded-For` entry, as in `/api/ip`.
  - Polling, cancel and stats are not limited.
  - Callers with the secret skip the limit.
- `redis/exec` returns 404 unless `QUEUE_REDIS_EXEC_ENABLED=true`, and even then it needs the secret (an allowed Origin is not enough).
- `/health` and the other routers are unchanged.
- Tests: `tests/test_queue_auth.py` (new, 11 tests). `tests/test_api_queue.py` now sends a test secret.

**Video** (`src/services/endpointConfig.ts`, `isAnalyzerQueueEnabledByDefault()`):
- The default is `VITE_ANALYZER_QUEUE_ENABLED` when set; otherwise the queue is on only when `VITE_ANALYZER_QUEUE_URL` is set.
- The runtime toggle in Settings → AI backend still wins. Turning it on without a URL still uses the upstream Space, which the Settings row shows.
- The toggle copy now says to turn it on only with your own analyzer server (7 locales).
- No change to the queue client or polling.

**Owner actions** (only if you keep a Space): set `QUEUE_ALLOWED_ORIGINS` to the video app's origin, and build the video app with `VITE_ANALYZER_QUEUE_URL=<your Space>`. Without the first, the Space returns 401 and the app's existing fallback retries the gateway directly.

**Not done / not tested:**
- Against a live HF Space.
- The in-memory queue and the Space's sleep latency are unchanged.
