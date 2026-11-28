# AI-Gateway Domain Overview

## Role

A free LLM API gateway with OpenRouter as its primary provider, exposing multiple API keys through a single OpenAI-format endpoint (`/v1/chat/completions`).
When concurrent requests arrive, it processes them in parallel without key collisions using **idle-first allocation and real-time in-flight tracking**, and switches immediately to the next available key on a 429 rate limit. Keys exhausted for the day are recorded in Supabase to avoid pointless retries.

## Core features

1. **Intelligent concurrency control (In-Flight Concurrency Tracking)**
   - Tracks the number of active in-progress requests (`activeRequests`) per registered key in real time
   - If key 1 is busy, key 2 is assigned automatically; if key 2 is busy too, key 3
   - When a request completes (`releaseKey`), the key returns to idle immediately and is preferred for the next request
   - Supports pools of 5 to 10+ keys
2. **Response schema normalization & eliminating 422 errors**
   - Safely normalizes the varied responses of OpenRouter's underlying sub-models (null finish_reason, missing usage, etc.) into a complete OpenAI-format response
   - Relaxes Elysia response validation to prevent 422 Unprocessable Entity errors on valid responses
3. **Zero-wait immediate failover**
   - On 429 (rate limit) or cooldown, retries immediately with the next idle key without delay

## Primary services and models

| Provider | Model ID | Description |
|:---|:---|:---|
| **OpenRouter** (Primary) | `openrouter/free` | Automatic routing to the best free LLM in real time (Gemini, Llama, DeepSeek, etc.) |
| *Others (Optional)* | Adapter enabled only when its environment variable is set | Backup |

## Key allocation and concurrency strategy

```
Incoming request
  ├─ 1. List available keys (not cooling down, not exhausted for the day)
  ├─ 2. Among unused keys (active == 0), allocate in registration order (1 → 2 → 3 ...)
  │    └─ e.g. while key 1 is busy → allocate key 2 and run in parallel
  ├─ 3. Acquire the key (acquireKey), then call the LLM API
  │    ├─ Success: return the normalized OpenAI-format response & release the key (releaseKey)
  │    └─ 429/error: register a cooldown for that key & release it & immediately retry with the next available key
  └─ 4. When all keys are exhausted: return 503 GATEWAY_ALL_EXHAUSTED
```

## Related documents

- [Supported models](./models.md)
- [Error handling strategy](./error-handling.md)
- [Key exhaustion management (Supabase)](./quota-management.md)
- [Data structures](./data-structures.md)
- [Function specifications](./functions.md)
- [Test cases](./tests.md)
- [API spec](../../contract/api-spec.md)
