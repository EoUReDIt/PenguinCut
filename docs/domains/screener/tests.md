# Screener Test Cases

## Unit tests

### Filter function tests (`tests/domains/test_screener.py`)

```python
def test_price_filter_excludes_cheap_stocks():
    """Check that stocks below the minimum price are filtered out"""
    tickers = [Ticker(symbol="A", price=5.0, ...), Ticker(symbol="B", price=15.0, ...)]
    result = apply_price_filter(tickers, ScreenCriteria(min_price=10.0))
    assert len(result) == 1
    assert result[0].symbol == "B"

def test_volume_filter_excludes_low_volume():
    """Check that stocks below the minimum volume are filtered out"""
    ...

def test_exclude_filter_removes_specified_tickers():
    """Check that the per-stock exclusion list is applied"""
    ...
```

## Integration tests (with mocks)

```python
@pytest.mark.asyncio
async def test_get_stock_list_with_mock_source(mock_yahoo_source):
    """Test the full screening flow with a mock data source"""
    mock_yahoo_source.return_value = [Ticker(symbol="NVDA", price=227.0, volume=50_000_000, ...)]
    service = ScreenerService(source=mock_yahoo_source)
    result = await service.get_stock_list(ScreenCriteria())
    assert result.count >= 1
    assert result.tickers[0].symbol == "NVDA"
```

## Failure cases

```python
@pytest.mark.asyncio
async def test_fetch_failure_raises_error(mock_yahoo_source):
    """Raise the correct error when data collection fails"""
    mock_yahoo_source.side_effect = Exception("network error")
    service = ScreenerService(source=mock_yahoo_source)
    with pytest.raises(ScreenerFetchError):
        await service.get_stock_list(ScreenCriteria())
```
