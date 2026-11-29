# Scheduler Function Specifications

## 1. MarketCalendarGuard (US/Korean market trading-day check)

```python
from datetime import date
import holidays

class MarketCalendarGuard:
    def __init__(self):
        # Official holiday calendars for the US market (NYSE) and the Korea Exchange (KRX)
        self._nyse_holidays = holidays.financial_holidays("NYSE")
        self._krx_holidays = holidays.financial_holidays("KRX")

    def is_us_market_open(self, target_date: date | None = None) -> tuple[bool, str]:
        """Check whether the date is a US regular-session (NYSE/NASDAQ) trading day"""

    def is_kr_market_open(self, target_date: date | None = None) -> tuple[bool, str]:
        """Check whether the date is a Korean regular-session (KRX) trading day"""

    def is_market_open(self, target_date: date | None = None, market: str = "us") -> tuple[bool, str]:
        """Trading-day check per market ('us' or 'kr') (kept for backward compatibility)"""
```

---

## 2. SchedulerService

### `start()` — initialize APScheduler and register jobs

Called from the FastAPI lifespan when the app starts.

```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler_service.start()
    # Registered jobs:
    # 00:01 KST - reset_model_rotation_job
    # 00:05 KST - daily_curator_job
    # 08:00 KST - cleanup_old_logs_job
    # Report generation / outcome tracking are not registered automatically (manual API only)
    yield
    scheduler_service.shutdown()
```


### `trigger_daily_pipeline(dry_run: bool = False, force: bool = False) -> TriggerResult`

Manual trigger (shared by the API and the scheduler).
- `dry_run=True`: only screening and reports are generated, without placing real orders.
- `force=True`: bypass the weekend/holiday guard and force a run.

### `start_pipeline_background(...) -> dict` — immediate-response trigger for the admin UI

```python
scheduler_service.start_pipeline_background(
    dry_run=None, force=False, max_count=None, skip_already_reported=True
)
# already running -> {"status": "skipped", "reason": "already_running"}
# newly started   -> {"status": "started", "reason": None}
```

Runs in the background with `asyncio.create_task(daily_pipeline_job(...))` and returns immediately.
The task reference is kept in `SchedulerService._background_tasks` to prevent garbage collection.

### `get_pipeline_progress() -> dict`

Returns `pipeline_progress.snapshot()`. (For admin UI polling)

```
GET /api/scheduler/progress
```

---

## 3. PipelineProgressTracker (in-memory progress tracker)

A thread-safe global singleton defined in `app/domains/report/pipeline_progress.py`.

| Method | Description |
|:---|:---|
| `start(date, triggered_by)` | Reset the state to `running` and record the start time |
| `set_targets(tickers)` | Finalize the analysis targets (`total_tickers`, ticker list) |
| `begin_ticker(ticker)` | Set the current stock + reset `gurus_done` |
| `complete_ticker(ticker, verdict, failed)` | Tally per-stock success/failure |
| `set_stage(stage_key, detail)` | Switch the current stage |
| `set_guru_progress(done, total)` / `tick_guru()` | 13-guru summary progress |
| `finish(status, summary, error)` | Finish as `completed` / `failed` / `skipped` |
| `snapshot()` | Snapshot for frontend polling (including elapsed time) |

---

## 4. daily_pipeline job flow

```python
async def daily_pipeline_job(dry_run: bool = False, force: bool = False):
    """
    1. Abort if already running (duplicate-run lock)
    2. Register "running" in memory with pipeline_progress.start()
    3. [Holiday guard] unless force, check market_guard.is_market_open(today)
       -> on a non-trading day, log [SKIP] and exit early safely
    4. Run screener.get_stock_list() (Toss common/overseas filter)
    5. Finalize the n/total denominator with pipeline_progress.set_targets()
    6. Run guru_report.generate_full_report(ticker) for the selected top stocks
       -> Stage 1: DataPackBuilder -> value drivers -> Stage 2: 13 summaries -> Stage 3: final report -> Stage 4: save to DB
       -> record progress at each stage with pipeline_progress.set_stage() / tick_guru()
    7. Record the final state with pipeline_progress.finish()
    8. discord_notifier.send_pipeline_summary() (report the results)
    """
```

---

## Error handling

- Weekend/holiday skip → normal exit (not an error; skip notice sent to Slack/Discord)
- Individual stock analysis failure → skip that stock and continue with the rest
- Whole pipeline failure → `SCHEDULER_JOB_FAILED` + urgent Discord alert
- Duplicate run → reject the new run, log only
