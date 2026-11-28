# Screener Data Structures

```python
from pydantic import BaseModel, Field

class ScreenCriteria(BaseModel):
    """Screening criteria (default: Toss 13-guru common filter)"""
    preset: str = "공통"             # default preset: '공통' ("common" — 13-guru consensus)
    nation: str = "us"               # US stocks
    size: int = 200                  # maximum number of results (max 200)
    page: int = 1
    exclude_tickers: list[str] = Field(default_factory=list)

class TossStockItem(BaseModel):
    """Toss screener stock information"""
    ticker: str                      # symbol (e.g. AAPL, NVDA)
    stock_code: str                  # Toss code (e.g. US20020523001)
    name: str                        # Korean/English company name
    price: float | None = None       # current price (USD or KRW)
    prev_close: float | None = None  # previous close
    market_cap: float | None = None  # market capitalization
    debt_ratio: float | None = None  # debt ratio
    interest_coverage: float | None = None # interest coverage ratio
    operating_margin: float | None = None  # operating margin
    roe: float | None = None         # ROE
    logo_image_url: str | None = None

class ScreenResult(BaseModel):
    """Screening run result"""
    tickers: list[TossStockItem]
    total_count: int
    count: int
    criteria: ScreenCriteria
    fetched_at: str                  # ISO 8601
    source: str = "toss_screener"

class CandleItem(BaseModel):
    """Daily candlestick data point"""
    time: str                        # YYYY-MM-DD
    open: float
    high: float
    low: float
    close: float
    volume: int | None = None

class BollingerPoint(BaseModel):
    """Bollinger Band time-series point (20-day SMA, 2 standard deviations)"""
    time: str                        # YYYY-MM-DD
    upper: float | None = None
    middle: float | None = None
    lower: float | None = None
    percent_b: float | None = None

class BollingerSummary(BaseModel):
    """Current Bollinger Band position and status"""
    current_price: float
    upper: float
    middle: float
    lower: float
    percent_b: float                 # (price - lower) / (upper - lower)
    bandwidth: float                 # (upper - lower) / middle
    status: str                      # LOWER_BREAK | LOWER_NEAR | MIDDLE | UPPER_NEAR | UPPER_BREAK
    status_label: str                # Korean label: below lower band | near lower band | middle zone | near upper band | above upper band
    status_description: str

class StockChartResponse(BaseModel):
    """Full daily chart and Bollinger Band response"""
    ticker: str
    period: str = "6mo"
    interval: str = "1d"
    candles: list[CandleItem]
    bollinger: list[BollingerPoint]
    summary: BollingerSummary | None = None
```
