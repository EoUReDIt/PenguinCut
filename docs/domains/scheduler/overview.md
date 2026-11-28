# Scheduler Domain Overview

## Role

Automatically runs the model-reset, news-curator, and log-cleanup jobs; report generation (screening → 13-guru in-depth analysis) and outcome tracking are run by manual trigger.

## Schedule and holiday skip policy

| Job | Time (KST) | Description | Target market |
|:---|:---|:---|:---|
| `reset_model_rotation` | Daily 00:01 | Reset the AI model ranking to priority 1 | Common |
| `daily_curator` | Daily 00:05 | Collect community/news → generate AI briefing → load into Supabase `market_briefings` | Common |
| `cleanup_old_logs` | Daily 08:00 | Selectively delete expired INFO system logs older than 24 hours (DB size optimization) | Common |

> **Manual only**: `us_daily_pipeline`, `kr_daily_pipeline`, and `daily_outcome_tracking` are not registered in the automatic schedule. Run them only when needed via `POST /api/scheduler/trigger` and `POST /api/scheduler/outcomes`.

### ⚠️ Mandatory Market Holiday Guard
- **Weekend skip**: on Saturday and Sunday the pipeline is skipped immediately without running.
- **Skip official US market (NYSE) holidays (`is_us_market_open`)**:
  - New Year's Day, Martin Luther King Jr. Day (MLK Day), Presidents' Day, Good Friday, Memorial Day, Juneteenth, Independence Day, Labor Day, Thanksgiving Day, Christmas
  - Library used: `holidays.financial_holidays("NYSE")`
- **Skip official Korean market (KRX) holidays (`is_kr_market_open`)**:
  - New Year's Day, Seollal (Lunar New Year) holidays, Independence Movement Day, Workers' Day (5/1), Children's Day, Buddha's Birthday, Memorial Day, Liberation Day, Chuseok holidays, National Foundation Day, Hangul Day, Christmas, year-end market closure (12/31), etc.
  - Library used: `holidays.financial_holidays("KRX")`
- On a holiday, it is not treated as an error: it logs `[INFO] [Reportist 스케줄러] 오늘은 {reason}입니다. 파이프라인을 실행하지 않고 스킵합니다.` ("[Reportist scheduler] Today is {reason}. Skipping without running the pipeline."), sends a Discord alert, and exits safely.


## Related documents

- [Data structures](./data-structures.md)
- [Function specifications](./functions.md)
- [Test cases](./tests.md)

## Real-time progress tracking (Pipeline Progress)

The pipeline registers a "running" state in the in-memory global singleton `pipeline_progress` (`PipelineProgressTracker`).
The admin UI (`reportist-admin`) polls `GET /api/scheduler/progress` and shows the following in real time:

- Current stage: `Screening → 1. Datapack → 2. Value drivers → 3. Guru summaries (n/13) → 4. Final master → DB sync`
- Overall stock progress: `n completed / m total` (e.g. `3/21`)
- Stock currently being analyzed and its index
- Elapsed time (seconds) and start/end times
- Per-stock success/failure/verdict results, recent progress log

### Background execution contract

- `POST /api/scheduler/trigger` now starts the pipeline as a background task and **responds immediately**. (It does not wait for completion)
- If already running, it returns `{"status": "skipped", "reason": "already_running"}` and the UI disables the run button.
- Progress state is kept in server-process memory, so it **can still be viewed after refreshing or reconnecting**. However, if the server process restarts, it resets to `idle`.
