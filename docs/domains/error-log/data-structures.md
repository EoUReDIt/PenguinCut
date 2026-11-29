# Error-Log Data Structures

## Pydantic model

```python
from typing import Any, Literal
from pydantic import BaseModel, Field

class AlertLevel(str):
    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"
    CRITICAL = "CRITICAL"

class LogEvent(BaseModel):
    level: Literal["INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    logger_name: str | None = None
    code: str = "LOG"                      # event/error code (e.g. PIPELINE_START, BRIDGE_ERROR)
    message: str                           # event/error message
    context: dict[str, Any] = Field(default_factory=dict) # extra context (ticker, amount, error traceback, etc.)
    timestamp: str | None = None           # ISO 8601

class ErrorEvent(LogEvent):
    level: Literal["ERROR", "CRITICAL"] = "ERROR"
```

## Supabase database table specification (`public.error_logs`)

```sql
create table if not exists public.error_logs (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  level       text        not null,             -- INFO, WARNING, ERROR, CRITICAL
  logger_name text,                             -- emitting logger name (e.g. scheduler_jobs, guru_report_service)
  code        text        not null default 'LOG', -- event/error code
  message     text        not null,             -- log/error message
  context     jsonb       not null default '{}'::jsonb -- extra metadata
);

create index if not exists error_logs_created_at_idx on public.error_logs (created_at desc);
create index if not exists error_logs_level_idx on public.error_logs (level);
create index if not exists error_logs_code_idx on public.error_logs (code);
```
