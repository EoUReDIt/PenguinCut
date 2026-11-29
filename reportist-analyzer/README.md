---
title: Coin Bridge
emoji: 📈
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# Reportist Analyzer

An integrated analysis server for automated US stock screening, in-depth analysis by 13 investing gurus, and a daily batch scheduler.

## Core features

1. **[Screener] Toss Securities 13-guru "common" screener & DataRoma superinvestor screener**:
   - Automatically extracts stocks from the US universe that pass the 13 gurus' consensus filter (market cap ≥ ₩300B, debt ratio ≤ 100%, interest coverage ≥ 3x, operating margin ≥ 10%, ROE ≥ 10%)
   - Merges the DataRoma superinvestor portfolio (10+ holders), removing duplicates
   - Warms up the company-name and logo cache via the private Toss WTS API
2. **[Report] Pre-built DataPackBuilder and 4-stage in-depth analysis pipeline**:
   - `DataPackBuilder`: integrates Yahoo Finance / SEC EDGAR / Toss to produce a high-quality datapack of income statements, cash flow statements, valuation, and supply/demand indicators
   - Generates the 13 guru summary blocks in parallel (Warren Buffett, Charlie Munger, Peter Lynch, etc.)
   - Generates the final consolidated master investment report and computes intrinsic value / margin of safety
   - Syncs to the Supabase `guru_reports`, `guru_opinions`, `guru_votes` tables
3. **[Scheduler] Automatic batches and US/Korean market holiday guard (`MarketCalendarGuard`)**:
   - Automatic runs: 00:01 AI model reset, 00:05 community/news curator, 08:00 expired log cleanup
   - Report generation (US market 09:00 / Korean market 16:00) and outcome tracking (08:30) are excluded from the automatic schedule and run only via the manual trigger API
   - Automatically detects and skips Saturday/Sunday weekends and official US market (NYSE/NASDAQ) holidays (New Year's Day, MLK Day, Good Friday, Memorial Day, Independence Day, Labor Day, Thanksgiving, Christmas, etc.)
4. **[Queue & Worker] Built-in in-memory queue and async workers (zero external Redis / free)**:
   - Runs a fully built-in in-memory FIFO/priority queue and background workers with no external Redis infrastructure or paid services
   - `reportist-video` video analysis queue with real-time position (number of people ahead of you), estimated wait time, and job cancellation
   - Job concurrency control (`QUEUE_CONCURRENCY`) protects against AI API rate limits
   - Built-in automatic TTL for completed jobs and a garbage collector (GC) to prevent memory leaks
   - Built-in lightweight RESTful Redis emulator (`GET`, `SET`, `DEL`, `EXPIRE`, `LPUSH`, `RPOP`, `LLEN`, `ZADD`, `ZRANK`, `ZREM`)

---

## How to run

The AI output token limit can be adjusted with `AI_GATEWAY_MAX_TOKENS`.

### Run the local dev server
```bash
pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload
```

### Run tests
```bash
pytest -v
```

- `GET /health` : server status and whether the US market is open today
- `GET /api/ip` : check your IP and the server's public IP
- `GET /api/screener/run` : screen 200 stocks with the Toss common/overseas filter
- `GET /api/screener/roma` : DataRoma superinvestor grand portfolio screening (10+ holders, second screener)
- `GET /api/report/datapack/{ticker}` : generate only the in-depth datapack for a stock
- `POST /api/report/generate?ticker={ticker}` : generate the 13-guru 4-stage report and save it to the DB
- `POST /api/scheduler/trigger` : manually trigger the daily pipeline immediately (runs in the background and responds immediately; supports dry_run and force flags)
- `GET /api/scheduler/progress` : real-time progress of the 13-guru pipeline (stage, n/total, n/13, elapsed time, per-stage duration)
- `/api/queue/*` access control (proposal 0004): requires `Authorization: Bearer <QUEUE_SECRET>` or an `Origin` listed in `QUEUE_ALLOWED_ORIGINS` (neither → 401). Job enqueues from an Origin are limited to `QUEUE_ENQUEUE_RATE_LIMIT` per IP per minute (over → 429).
- `POST /api/queue/jobs` : enqueue a generic job (returns job_id and queue_position immediately)
- `POST /api/queue/video/analyze` : enqueue a video AI analysis job (reportist-video only)
- `GET /api/queue/jobs/{job_id}` : job status, progress (%), number of people ahead of you, estimated wait time
- `POST /api/queue/jobs/{job_id}/cancel` : cancel a waiting/in-progress job
- `GET /api/queue/stats` : queue and worker statistics
- `POST /api/queue/redis/exec` : run a built-in HTTP Redis command (get, set, zadd, zrank, etc.). Off by default (404); needs `QUEUE_REDIS_EXEC_ENABLED=true` and `QUEUE_SECRET`.
