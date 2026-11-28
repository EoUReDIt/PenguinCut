# AI-Gateway Error Handling Strategy

> **Note**: The actual implementation extends the cooldownMap pattern from `bitcoin-simulation/api/simple/gemini.js`.

---

## Error type classification

### 1. Request frequency and limits (HTTP 429)

| Error subtype | How to identify | Handling |
|:---|:---|:---|
| **RPM exceeded** (requests per minute) | Response body does not contain `RPM`, `rate_limit` | **60-second cooldown** for that key+model, then the next key/model |
| **TPM exceeded** (tokens per minute) | Response body contains `TPM`, `token` | **60-second cooldown** for that key+model |
| **RPD exhausted** (daily quota exhausted) | Response body contains `PerDay`, `per day`, `quota_limit_value`, `insufficient_quota` | **Record the exhaustion in Supabase** for that key+model (until exhaustion time + 24 hours, or the reset time reported by the provider); that key is not used |

> **Key point**: RPD exhaustion is persisted in Supabase. For everything else the in-memory cooldownMap is enough.

---

### 2. Context and token limits (HTTP 400)

| Error subtype | How to identify | Handling |
|:---|:---|:---|
| **Context length exceeded** | `context_length_exceeded`, `maximum context` | Move to the next model (changing keys is pointless) |
| **Output tokens exceeded** | `max_tokens`, `output tokens` | Move to the next model |
| **Blocked by safety filter** | `content_filter`, `safety` | Move to the next model (a problem with the request itself) |
| **Other request errors** | Any other 400 | Move to the next model (changing keys is pointless) |

---

### 3. Authentication and access (HTTP 401, 403)

| Code | Error subtype | Handling |
|:---:|:---|:---|
| **401** | Expired key, invalid key | **1-hour cooldown** for that key + try the next key |
| **403** | No access to the model, promotion expired | **1-hour cooldown** for that key+model |

---

### 4. Model does not exist (HTTP 404)

| Error subtype | Handling |
|:---|:---|
| Typo in the model name, service discontinued | **24-hour cooldown** for that model across **all keys** (changing keys is pointless) |

---

### 5. Server overload (HTTP 503, 504)

| Code | Error subtype | Handling |
|:---:|:---|:---|
| **503** | Free server traffic surge, temporary block | **30-second cooldown** for that key+model, then the next attempt |
| **504** | Response timeout | Move immediately to the next key+model |

---

## Fallback and concurrency flow diagram

```
Request received
  │
  ▼
[Look up the OpenRouter key pool]
  │
  ├─[Sort idle keys first (key 1 with active == 0 → key 2 → ...)]
  │   │
  │   ├─ Cooling down or exhausted for the day? → skip immediately (0ms)
  │   │
  │   ├─ Acquire key (acquireKey, in-flight count +1)
  │   │   │
  │   │   ├─ API call (OpenRouter)
  │   │   │   │
  │   │   │   ├─ 200 OK → normalize to OpenAI format → release key (releaseKey) → ✅ return 200
  │   │   │   │           (safely patch finish_reason, usage, etc. to prevent 422)
  │   │   │   │
  │   │   │   ├─ 429 RPM/TPM → cooldown 60s → release key → retry immediately with the next idle key
  │   │   │   ├─ 429 RPD exhausted → record in Supabase → release key → retry immediately with the next idle key
  │   │   │   ├─ 401/403 → cooldown 1h → release key → retry immediately with the next idle key
  │   │   │   ├─ 503/timeout → cooldown 30s → release key → retry immediately with the next idle key
  │   │   │   └─ 400/other → release key → next model / return error
  │   │
  │   └─ All keys exhausted → return 503 GATEWAY_ALL_EXHAUSTED
```

---

## Preventing 422 Unprocessable Entity errors

OpenRouter routes internally to many free LLMs (Llama, Gemini, DeepSeek, etc.), so depending on the model, `finish_reason` may be `null` or the `usage` field may be missing.
To completely prevent the resulting schema validation failures (422) in upstream frameworks (Elysia, FastAPI, etc.):

1. **`OpenAICompatAdapter` normalization**:
   - If `choices[].finish_reason` is null/missing, inject the default `'stop'`
   - If `usage` is missing, safely inject `{ prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }`
2. **Relaxed Elysia `response` schema**:
   - Define the `choices[].finish_reason` and `usage` fields permissively so valid LLM responses are not turned into 422s.

---

## cooldownMap structure (in-memory)

```typescript
// Key format: "{last 8 chars of apiKey}:{provider}:{model}"
// Value: cooldown expiry timestamp (ms)
const cooldownMap = new Map<string, number>()

function isCoolingDown(apiKey: string, provider: string, model: string): boolean {
  const key = `${apiKey.slice(-8)}:${provider}:${model}`
  const expireAt = cooldownMap.get(key)
  if (!expireAt) return false
  if (Date.now() > expireAt) {
    cooldownMap.delete(key)
    return false
  }
  return true
}

function setCooldown(apiKey: string, provider: string, model: string, durationMs: number, reason: string) {
  const key = `${apiKey.slice(-8)}:${provider}:${model}`
  cooldownMap.set(key, Date.now() + durationMs)
  console.log(`[Gateway] Cooldown ${key} (${reason}): ${durationMs / 1000}s`)
}
```

> **Caution**: cooldownMap is in-memory, so it resets when the server restarts.
> Only RPD exhaustion is persisted in Supabase (see [quota-management.md](./quota-management.md) below).

---

## Cooldown summary

| Error | Scope | Cooldown |
|:---|:---|:---|
| RPM/TPM 429 | key+model | 60 seconds |
| RPD exhausted 429 | key+model | Recorded in Supabase (exhaustion + 24 hours, or until the provider's reset time) |
| 403 Forbidden | key+model | 1 hour |
| 401 Unauthorized | whole key | 1 hour |
| 404 Not Found | whole model | 24 hours |
| 503 Overloaded | key+model | 30 seconds |
| 504 Timeout | key+model | Move on immediately (no cooldown) |
