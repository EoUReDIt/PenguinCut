# Common Error Code Rules

## Error code format

```
{DOMAIN}_{ERROR_TYPE}
```

Examples: `GATEWAY_KEY_EXHAUSTED`, `SCREENER_FETCH_FAILED`

---

## AI-Gateway error codes

| Code | HTTP | Description |
|:---|:---:|:---|
| `GATEWAY_AUTH_FAILED` | 401 | Bearer token authentication failed |
| `GATEWAY_KEY_EXHAUSTED` | 503 | A single key is exhausted (the next key is tried automatically) |
| `GATEWAY_ALL_KEYS_EXHAUSTED` | 503 | All keys exhausted |
| `GATEWAY_MODEL_NOT_SUPPORTED` | 400 | Unsupported model |
| `GATEWAY_UPSTREAM_TIMEOUT` | 504 | LLM response timeout |

---

## Analyzer error codes

### Screener
| Code | Description |
|:---|:---|
| `SCREENER_FETCH_FAILED` | Stock data collection failed |
| `SCREENER_EMPTY_RESULT` | No screening results |

### Report
| Code | Description |
|:---|:---|
| `REPORT_AI_FAILED` | LLM call failed (including gateway errors) |
| `REPORT_PARSE_FAILED` | Failed to parse the LLM response |
| `REPORT_ALREADY_EXISTS` | A report for that date already exists |

### Scheduler
| Code | Description |
|:---|:---|
| `SCHEDULER_JOB_ALREADY_RUNNING` | The batch job is already running |
| `SCHEDULER_JOB_FAILED` | Batch job failed |

---

## Error response format

### Gateway (OpenAI-format compatible)
```json
{
  "error": {
    "code": "GATEWAY_ALL_KEYS_EXHAUSTED",
    "message": "모든 LLM 키가 소진되었습니다",
    "type": "gateway_error"
  }
}
```
(`message` = "All LLM keys have been exhausted" — messages are returned in Korean.)

### Analyzer (FastAPI default)
```json
{
  "detail": {
    "code": "SCREENER_FETCH_FAILED",
    "message": "Yahoo Finance 데이터 수집에 실패했습니다",
    "context": { "ticker": "NVDA" }
  }
}
```
(`message` = "Failed to collect Yahoo Finance data")

---

## Alert criteria (Discord webhook)

| Level | Condition | Alert? |
|:---|:---|:---:|
| `INFO` | Batch completed normally | Optional |
| `WARNING` | Some stock analyses failed, retrying | Yes |
| `ERROR` | Entire batch failed, trade failed | Yes (immediately) |
| `CRITICAL` | All keys exhausted, broker auth failed | Yes (immediately) |
