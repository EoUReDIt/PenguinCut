# Screener Function Specifications
 
## ScreenerService
 
### `get_stock_list(criteria: ScreenCriteria = ScreenCriteria()) -> ScreenResult`
 
Main screening function. Calls the private Toss Securities WTS API directly and returns the list of US stocks that pass the 13-guru common filter.
 
**Call sequence**:
1. Call `TossWtsClient.screen_common_us(size, page)`
   - `GET https://wts-api.tossinvest.com/api/v3/init` → receive the XSRF-TOKEN and deviceId cookies
   - `POST https://wts-cert-api.tossinvest.com/api/v2/screener/screen` → send the guru common filter JSON
   - `GET https://wts-info-api.tossinvest.com/api/v2/stock-infos?codes=...` → convert productCode to the actual symbol (ticker)
2. Filter out the exclusion list (`exclude_tickers`)
3. Build and return the `ScreenResult`
 
**Error handling**:
- Raise `SCREENER_FETCH_FAILED` when the WTS API call fails
- Log a `SCREENER_EMPTY_RESULT` warning when 0 stocks pass the filter
 
---
 
## BtcAiTossClient
 
Uses the Toss screener router already deployed in `bitcoin-ai-backend`.
 
```python
class BtcAiTossClient:
    async def get_guru_screener(self, guru: str = "공통", nation: str = "us", size: int = 200) -> dict:  # "공통" = common
        """GET /toss/{guru}?nation={nation}&size={size}"""
        ...
```
 
---
 
## TossWtsClient (Fallback)
 
When the backend is down, it calls the private Toss WTS API directly, maintains the session, and parses the results.
 
1. `GET https://wts-api.tossinvest.com/api/v3/init` → receive the XSRF-TOKEN and cookies (deviceId generated locally)
2. `POST https://wts-cert-api.tossinvest.com/api/v2/screener/screen` → send the guru common filter JSON
3. `GET https://wts-info-api.tossinvest.com/api/v2/stock-infos?codes=...` → convert productCode to the actual symbol (ticker)

---

## ChartService

### `get_stock_chart(ticker: str, range_period: str = "6mo", interval: str = "1d") -> StockChartResponse`

Calls the Yahoo Finance chart API to collect the daily time series, then computes and returns Bollinger Bands (upper, middle, lower, %B) using a 20-day moving average and 2 standard deviations (±2σ), plus the current status (LOWER_BREAK, LOWER_NEAR, MIDDLE, UPPER_NEAR, UPPER_BREAK).

**Invariants**:
- Candle data points must be sorted by time (YYYY-MM-DD) in ascending order.
- Missing values (None or 0) are forward-filled from the previous valid close or safely excluded.
- With fewer than 20 data points, Bollinger Band values stay None; the moving average and standard deviation are computed from 20 points onward.
- %B is computed as `(close - lower) / (upper - lower)`; it is > 1.0 above the upper band and < 0.0 below the lower band.

