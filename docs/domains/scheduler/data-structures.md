# Scheduler Data Structures

```python
from pydantic import BaseModel
from typing import Literal

class JobStatus(BaseModel):
    job_id: str
    status: Literal["PENDING", "RUNNING", "DONE", "FAILED"]
    started_at: str | None
    finished_at: str | None
    tickers_total: int = 0
    tickers_done: int = 0
    errors: list[str] = []

class TriggerResult(BaseModel):
    job_id: str
    status: Literal["started", "already_running", "failed"]
    message: str
```

## PipelineProgress (real-time progress snapshot)

The response of `GET /api/scheduler/progress` and the structure returned by `PipelineProgressTracker.snapshot()`.

```python
class PipelineStageMeta(BaseModel):
    key: Literal[
        "screening", "datapack", "value_driver",
        "summaries", "master", "sync",
    ]
    label: str

class PipelineTickerProgress(BaseModel):
    ticker: str
    status: Literal["pending", "processing", "done", "failed"]
    verdict: str | None = None

class PipelineProgress(BaseModel):
    status: Literal["idle", "running", "completed", "failed", "skipped"]
    started_at: str | None
    finished_at: str | None
    elapsed_seconds: float            # elapsed time as of polling
    date: str | None
    triggered_by: str | None
    stage: str | None                 # current stage key
    stage_index: int                  # 0-based, -1 = not started
    stage_label: str | None
    stage_total: int                  # total number of stages
    stages: list[PipelineStageMeta]
    gurus_done: int                   # number of the 13 summaries completed for the current stock
    gurus_total: int                  # usually 13
    total_tickers: int                # denominator (e.g. 21)
    completed_tickers: int            # numerator (e.g. 3)
    failed_tickers: int
    current_ticker: str | None
    current_ticker_index: int
    tickers: list[PipelineTickerProgress]
    events: list[dict]                # {time, message} recent progress log
    error: str | None
    summary: dict | None              # result summary when finished
```
