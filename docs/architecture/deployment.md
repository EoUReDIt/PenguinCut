# Deployment Strategy

> Self-hosting on your own server with Coolify instead of Vercel / Hugging Face? See [coolify.md](./coolify.md).

## reportist-ai-gateway → Vercel

### Environment
- **Runtime**: Bun
- **Framework**: Elysia (Bun.serve entry point)
- **Region**: ICN1 (Seoul) or NRT1 (Tokyo) — based on the Korean market

### vercel.json
```json
{
  "buildCommand": "bun run build",
  "outputDirectory": "dist",
  "functions": {
    "src/index.ts": {
      "runtime": "bun@1.x"
    }
  }
}
```

### Environment variables (Vercel Dashboard)
```
GATEWAY_SECRET=           # Auth token for internal calls
GEMINI_API_KEY_1=
GEMINI_API_KEY_2=
OPENAI_API_KEY_1=
CLAUDE_API_KEY_1=
```

### Free-tier limits
- Function execution time: up to 10 seconds (Hobby plan)
- Monthly requests: 100,000
- Bandwidth: 100GB

---

## reportist-analyzer → HuggingFace Docker Space

### Space settings
```
Space name: reportist-analyzer
SDK: Docker
Hardware: CPU Basic (free)
Persistent Storage: not needed (uses Supabase)
```

### Dockerfile
```dockerfile
FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/

EXPOSE 7860
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
```

### HuggingFace Secrets
```
SUPABASE_URL=
SUPABASE_KEY=
AI_GATEWAY_URL=          # reportist-ai-gateway Vercel URL
AI_GATEWAY_SECRET=
QUEUE_ALLOWED_ORIGINS=   # 0004: video app origin(s), comma-separated. Empty + no QUEUE_SECRET = /api/queue/* returns 401
QUEUE_SECRET=            # 0004: optional Bearer token for server-to-server queue calls
QUEUE_ENQUEUE_RATE_LIMIT=20   # jobs per IP per minute for Origin callers
QUEUE_REDIS_EXEC_ENABLED=false
TOSS_API_KEY=
KIS_API_KEY=
DISCORD_WEBHOOK_URL=
PAPER_TRADING_MODE=true  # Must be changed to false before live trading
```

### Free-tier limits
- **Sleep policy**: sleeps after 48 hours idle
  - Workaround: have a GitHub Actions cron wake the scheduler every day
  - Or enable "Always On" in the Space settings (paid)
- **Memory**: 16GB RAM (CPU Basic)
- **Persistent storage**: none (use Supabase Storage if needed)

### GitHub Actions warm-up (free alternative)
```yaml
# .github/workflows/warmup.yml
name: Warmup HF Space
on:
  schedule:
    - cron: '0 2 * * *'  # UTC 02:00 = KST 11:00 (1 hour before the batch)
jobs:
  warmup:
    runs-on: ubuntu-latest
    steps:
      - run: curl ${{ secrets.HF_SPACE_URL }}/health
```

---

## Supabase

No server deployment. Used only through the client library.

```
Project name: reportist
Region: ap-northeast-1 (Tokyo)
Tables used: reports, orders, error_logs
```

---

## reportist-video / chat / game → AI endpoints (proposal 0002)

By default the web apps call the **upstream owner's** gateway and queue. A fork should point them at its own deployment or turn the hosted gateway off.

| Variable | App | Default | Meaning |
|---|---|---|---|
| `VITE_HOSTED_GATEWAY_ENABLED` | video | `true` | `false` = never call the gateway or queue; cuts come from local rules (or 0001/0003 once implemented) |
| `VITE_GATEWAY_URL` | video, chat, game | video: `''` (same-origin `/v1`); chat/game: upstream gateway | Absolute gateway URL |
| `VITE_ANALYZER_QUEUE_ENABLED` | video | on only if `VITE_ANALYZER_QUEUE_URL` is set (since 0004) | Use the `reportist-analyzer` queue. Off = the gateway is called directly |
| `VITE_ANALYZER_QUEUE_URL` | video | `''` (the upstream HF Space is used only if the queue is turned on without a URL) | Your own analyzer's URL |

- Users can override all four at runtime in **Settings → AI analysis → AI backend** (stored in localStorage `reportist_endpoints_v1`).
- **Vercel:** `vercel.json` rewrites can't read env vars, and JSON has no comments. A fork either edits the `/v1` rewrite `destination` in `reportist-video/vercel.json` to its own gateway (recommended: same-origin, no CORS) or sets an absolute `VITE_GATEWAY_URL` and allows the app's origin in the gateway's CORS.
- **Cloudflare Pages (0012):** `functions/v1/[[path]].ts` proxies `/v1/*` to the runtime secret `GATEWAY_URL` (and can add `GATEWAY_SECRET` server-side); leave `VITE_GATEWAY_URL` empty. See [`cloudflare-pages.md`](cloudflare-pages.md).
- **Coolify / Docker / static hosts:** there is no rewrite, so set an absolute `VITE_GATEWAY_URL` (build-time) and allow the origin in the gateway's CORS, or proxy `/v1` in the reverse proxy. See [`coolify.md`](coolify.md).

---

## Deployment order

1. Deploy `reportist-ai-gateway` to Vercel → get its URL
2. Create the Supabase project → apply the schema
3. Deploy `reportist-analyzer` to the HF Space (PAPER_TRADING_MODE=true)
4. Set up the GitHub Actions warm-up
5. Validate in paper-trading mode for at least one week
6. Change to `PAPER_TRADING_MODE=false` → start live trading
