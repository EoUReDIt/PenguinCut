# Error-Log Function Specifications

## ErrorLogService

Collects events and errors and loads them into the Supabase `error_logs` table.

```python
class ErrorLogService:
    async def log(self, level: str, code: str, message: str, context: dict = {}, logger_name: str | None = None) -> bool: ...
    async def info(self, code: str, message: str, context: dict = {}, logger_name: str | None = None) -> bool: ...
    async def warning(self, code: str, message: str, context: dict = {}, logger_name: str | None = None) -> bool: ...
    async def error(self, code: str, message: str, context: dict = {}, logger_name: str | None = None) -> bool: ...
    async def critical(self, code: str, message: str, context: dict = {}, logger_name: str | None = None) -> bool: ...
```

## SupabaseLogHandler

Subclasses Python's standard `logging.Handler` so that system-wide `logger.info`, `logger.warning`, and `logger.error` logs are automatically sent to the `error_logs` table through a background async queue.

```python
class SupabaseLogHandler(logging.Handler):
    """
    Handler that filters internal network (httpx, supabase) logs to prevent infinite loops and
    loads records into the DB without blocking via a background queue worker
    """
    def emit(self, record: logging.LogRecord) -> None: ...
```

## Discord message format

```
[ERROR] 2026-09-22 18:05 KST
코드: BRIDGE_ORDER_REJECTED
메시지: 토스증권 주문이 거부되었습니다
컨텍스트: ticker=NVDA, amount=30000
```
(Messages are sent in Korean: "Code: … / Message: The Toss Securities order was rejected / Context: …")

**CRITICAL includes an @here tag:**
```
@here [CRITICAL] GATEWAY_ALL_KEYS_EXHAUSTED
모든 LLM API 키가 소진되었습니다. 즉시 확인 필요.
```
("All LLM API keys have been exhausted. Check immediately.")

## Discord Notifier

```python
class DiscordNotifier:
    async def send_message(self, content: str, embeds: list[dict] | None = None) -> bool: ...
    async def notify_holiday_skip(self, reason: str) -> None: ...
    async def notify_pipeline_summary(self, date_str: str, screened_count: int, reported_count: int, orders: list) -> None: ...
```
