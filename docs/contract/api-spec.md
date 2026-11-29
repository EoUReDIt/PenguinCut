# Inter-Service API Spec (Source of Truth)

> **Important**: This document is the interface contract for all three projects.
> When something changes, update this document first, then apply the change to each project.
>
> Note: user-facing string values in the examples below (messages, labels, Korean names, trend topics) are returned by the services in Korean, so they are shown as-is.

---

## 1. AI Gateway API

**Base URL**: `https://seedtick-ai-gateway.vercel.app`

### POST /v1/chat/completions

Identical to the OpenAI format.

**Request**
```json
{
  "model": "gemini-pro",
  "messages": [
    { "role": "system", "content": "..." },
    { "role": "user", "content": "..." }
  ],
  "temperature": 0.7,
  "max_tokens": 2000
}
```

**Response (200)**
```json
{
  "id": "chatcmpl-xxx",
  "object": "chat.completion",
  "model": "gemini-pro",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "..."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 100,
    "completion_tokens": 200,
    "total_tokens": 300
  }
}
```

**Response (error)**
```json
{
  "error": {
    "code": "GATEWAY_ALL_KEYS_EXHAUSTED",
    "message": "모든 LLM 키 소진됨",
    "type": "gateway_error"
  }
}
```
(`message` = "All LLM keys exhausted")

**Headers**
```
Authorization: Bearer {GATEWAY_SECRET}
Content-Type: application/json
```

### GET /v1/trends

Returns a list of real-time trending topics in Korea. The client generates the animal dialogue every turn from these topics via
`POST /v1/chat/completions`. No auth required; 30-minute CDN cache.

**Response (200)**
```json
{
  "items": [
    {
      "keyword": "겨울 간식",
      "topic": "붕어빵은 팥이 최고야 슈크림이 최고야?",
      "context": "날씨가 추워지면서 길거리 겨울 간식 지도 앱까지 다시 인기래"
    }
  ],
  "updatedAt": "2026-11-26T09:00:00.000Z",
  "source": "rss+llm"
}
```
(Example item: keyword "winter snacks"; topic "Is red-bean or custard the best bungeoppang filling?"; context "Now that it's getting cold, even street winter-snack map apps are popular again.")

**Headers**
```
Cache-Control: public, s-maxage=1800, stale-while-revalidate=3600
```

`source` is one of `rss+llm` / `rss` / `fallback`.

---

## 2. Analyzer internal service API

Internal FastAPI endpoints (not intended for external exposure)

### GET /health
```json
{ "status": "ok", "timestamp": "2026-09-22T09:00:00Z" }
```

### POST /screener/run
Run screening manually

**Response (200)**
```json
{
  "tickers": ["NVDA", "TSLA", "AAPL"],
  "count": 3,
  "criteria": {
    "min_volume": 1000000,
    "min_price": 10
  }
}
```

### GET /api/screener/roma
The **second screener**: scrapes the DataRoma Grand Portfolio (`https://www.dataroma.com/m/g/portfolio.php?o=c`) and
returns stocks jointly held by superinvestors. (Default: 10 or more holders)

**Query Parameters**
- `min_holders`: minimum number of holding investors (default: `10`, range: `1~200`)
- `size`: maximum number of results (default: `0` = all)

**Response (200)**
```json
{
  "tickers": [
    {
      "ticker": "MSFT",
      "stock_code": "MSFT",
      "name": "Microsoft Corp.",
      "price": 525.18,
      "screeners": ["roma"],
      "holders": 37,
      "weight_pct": 1.779,
      "hold_price": 373.02,
      "week52_low": 348.54,
      "week52_high": 549.2
    }
  ],
  "total_count": 50,
  "count": 50,
  "criteria": { "preset": "roma", "nation": "us", "size": 200 },
  "source": "dataroma_grand_portfolio"
}
```

**Error (502)**: on scraping/parsing failure, `DataRoma 스크리너 실행 실패: ...` ("DataRoma screener run failed: ...")


### GET /api/screener/chart/{ticker}
Fetch daily candlestick data for a stock plus computed Bollinger Bands (20-day SMA, ±2 standard deviations)

**Query Parameters**
- `range`: period (default: `6mo`, options: `3mo`, `6mo`, `1y`)
- `interval`: candle interval (default: `1d`)

**Response (200)**
```json
{
  "ticker": "AAPL",
  "period": "6mo",
  "interval": "1d",
  "candles": [
    { "time": "2024-04-01", "open": 170.0, "high": 172.5, "low": 169.5, "close": 171.2, "volume": 45000000 }
  ],
  "bollinger": [
    { "time": "2024-04-26", "upper": 175.4, "middle": 170.2, "lower": 165.0, "percent_b": 0.596 }
  ],
  "summary": {
    "current_price": 171.2,
    "upper": 175.4,
    "middle": 170.2,
    "lower": 165.0,
    "percent_b": 0.596,
    "bandwidth": 0.061,
    "status": "MIDDLE",
    "status_label": "중심선 영역",
    "status_description": "볼린저 밴드 중심선 부근에서 안정적인 추세를 유지하고 있어요."
  }
}
```
(`status_label` = "Middle-band zone"; `status_description` = "Holding a stable trend near the Bollinger Band middle line.")

### GET /api/screener/logo/{ticker}
Look up a logo URL per ticker. Checks the Supabase `ticker_logos` cache first; on a miss, searches the Toss screener for the logo, stores it in the cache, and returns it.

**Path Parameters**
- `ticker`: stock ticker (e.g. `AAPL`)

**Response (200)**
```json
{
  "ticker": "AAPL",
  "logo_image_url": "https://.../aapl.png",
  "source": "cached"
}
```

`source` values:
- `cached`: found in the Supabase cache
- `toss_lookup`: looked up via Toss, stored in the cache, and returned
- `none`: no logo found (`logo_image_url = null`)

### POST /api/screener/logos
Look up logos for several tickers at once. (Supabase cache first, Toss fallback on a miss)

**Request**
```json
{
  "tickers": ["AAPL", "MSFT", "BRK.B"],
  "max_count": 12
}
```

**Response (200)**
```json
{
  "items": [
    { "ticker": "AAPL", "logo_image_url": "https://.../aapl.png", "source": "cached" },
    { "ticker": "MSFT", "logo_image_url": null, "source": "none" }
  ]
}
```

### GET /api/screener/name/{ticker}
Look up the Korean company name per ticker. Checks the Supabase `ticker_logos.korean_name` cache first;
on a miss, finds the Korean name via the Toss search/stock-detail API, stores it in the cache, and returns it.
Shares the same cache and warm-up structure as the logos (`ticker_logos`).

**Path Parameters**
- `ticker`: stock ticker (e.g. `BRK.B`, `007660`)

**Response (200)**
```json
{
  "ticker": "BRK.B",
  "korean_name": "버크셔 해서웨이 B",
  "source": "cached"
}
```

`source` values:
- `cached`: found in the Supabase cache
- `toss_lookup`: looked up via Toss, stored in the cache, and returned
- `none`: no Korean name found (`korean_name = null`)

### POST /api/screener/names
Look up Korean names for several tickers at once. (Supabase cache first, Toss fallback on a miss)

**Request**
```json
{
  "tickers": ["BRK.B", "MSFT", "007660"],
  "max_count": 30
}
```

**Response (200)**
```json
{
  "items": [
    { "ticker": "BRK.B", "korean_name": "버크셔 해서웨이 B", "source": "cached" },
    { "ticker": "MSFT", "korean_name": null, "source": "none" }
  ]
}
```

> **Display rule**: company names in the admin UI are shown in Korean across every menu.
> Both `guru_reports.company_name` and the screener `name` field are populated from this cache.

### POST /report/generate
Generate a report for a single stock

**Request**
```json
{ "ticker": "NVDA" }
```

**Response**: see [report-schema.md](./report-schema.md)

### POST /scheduler/trigger
Run the daily batch manually (for testing / emergency re-runs)

**Request**
```json
{ "dry_run": false }
```

**Response**
```json
{
  "job_id": "daily-2026-09-22",
  "status": "started",
  "tickers_queued": 5
}
```

---

## 3. Supabase table schema

See [report-schema.md](./report-schema.md) for details

### reports table
```sql
CREATE TABLE reports (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ticker      TEXT NOT NULL,
  date        DATE NOT NULL,
  verdict     TEXT CHECK (verdict IN ('BUY', 'SELL', 'HOLD', 'WATCH')),
  confidence  INTEGER CHECK (confidence BETWEEN 0 AND 100),
  content     JSONB NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(ticker, date)
);
```
