# Scheduler Test Cases

## Unit tests

```python
@pytest.mark.asyncio
async def test_daily_pipeline_skips_on_duplicate():
    """Prevent a duplicate run while a job is already running"""
    service = SchedulerService()
    service._running = True
    result = await service.trigger_daily_pipeline()
    assert result.status == "already_running"

## Integration tests (full pipeline)

```python
@pytest.mark.asyncio
async def test_full_pipeline_smoke(mock_screener, mock_report):
    """Check that the whole pipeline follows the expected call order"""
    mock_screener.get_stock_list.return_value = ScreenResult(tickers=[Ticker(symbol="NVDA", ...)], ...)
    mock_report.generate.return_value = Report(ticker="NVDA", verdict="BUY", ...)
    
    service = SchedulerService(screener=mock_screener, report=mock_report)
    await service.trigger_daily_pipeline()
    
    mock_screener.get_stock_list.assert_called_once()
    mock_report.generate.assert_called_with("NVDA")
```

## Progress tracking tests (`tests/domains/test_pipeline_progress.py`)

- `test_tracker_idle_snapshot`: returns the initial `idle` state and stage metadata
- `test_tracker_full_lifecycle`: verifies tallying across the whole `start → set_targets → begin_ticker → tick_guru → complete_ticker → finish` flow
- `test_tracker_stage_index_matches_frontend_order`: `stage_index` matches the frontend stage order
- `test_tracker_event_buffer_is_capped`: the recent-log buffer stays capped

## API route tests (`tests/test_api_routes.py`)

- `test_scheduler_trigger_route`: verifies the trigger route calls `start_pipeline_background` with the correct arguments
- `test_scheduler_progress_route`: verifies `/api/scheduler/progress` returns `status`/`stages`/`elapsed_seconds`
