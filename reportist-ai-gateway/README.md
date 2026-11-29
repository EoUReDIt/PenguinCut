# Reportist AI-Gateway

A high-performance, free, unified LLM gateway built on OpenRouter.
It serves multiple OpenRouter API keys through a single OpenAI-compatible endpoint (`/v1/chat/completions`), and for concurrent requests guarantees efficient parallel processing without key collisions through **idle-first allocation and real-time in-flight tracking**.

## Key features

- **Single primary provider (OpenRouter Primary)**: removes the unstable chain of free providers that caused frequent cooldowns and latency, and responds immediately with the reliable OpenRouter free model (`openrouter/free`)
- **Intelligent concurrency scheduling**:
  - Tracks the number of active in-progress requests (`activeRequests`) per key in real time
  - If key 1 is busy, key 2 is assigned; if key 2 is busy, key 3 (deterministic routing by registration order)
  - Keys are released as soon as a request completes (`acquireKey` / `releaseKey`)
  - Supports pools of 5 to 10+ keys
- **Eliminates 422 Unprocessable Entity errors**:
  - Safely normalizes incomplete fields in OpenRouter sub-model responses (`finish_reason: null`, missing `usage`, etc.) to the standard OpenAI format
  - Relaxes the Elysia response validation schema so valid responses are not rejected
- **Ultra-fast zero-wait failover**: on a 429 (rate limit), registers a 60-second cooldown for that key and transparently switches to the next idle key immediately
- **In-memory daily exhaustion (RPD) tracking**: keys that hit RPD are blocked until exhaustion time + 24 hours (or the provider's reset time)
- **Automatic model selection when no model is given**: even without `model`, the best free model is selected based on input modality and data policy (no-training first)
- **Fallback for requests with an explicit model too**: if every key fails for the requested model, it continues retrying with automatic candidate models
- **No external DB dependency**: cooldown/exhaustion/error logs are all handled in memory and on the console

## Tech stack

- **Runtime**: Bun
- **Framework**: Elysia.js
- **State**: In-memory (cooldowns / daily exhaustion)
- **Deployment**: Vercel Serverless Function

## Environment variables (`.env.local`)

```env
# AI Gateway Secret (auth header: Authorization: Bearer {GATEWAY_SECRET})
GATEWAY_SECRET=your-gateway-secret

# (Proposal 0011) Origins allowed to send browser requests without the secret (comma-separated). Empty = secret only.
GATEWAY_ALLOWED_ORIGINS=https://penguincut.com,https://www.penguincut.com
# Per-IP requests per minute on the Origin path (default 20, approximate per instance)
GATEWAY_ORIGIN_RATE_LIMIT=20

# Multiple OpenRouter API keys (comma-separated, register 5 to 10+)
OPENROUTER_API_KEY=sk-or-v1-key1,sk-or-v1-key2,sk-or-v1-key3,sk-or-v1-key4,sk-or-v1-key5
```

## Run and test

```bash
# Start the dev server
bun run dev

# Build
bun run build

# Run unit and integration tests (including KeyRotator concurrency tests)
bun test

# Type check
bun run typecheck
```

## API endpoints

- `POST /v1/chat/completions`: OpenAI-format chat completion endpoint
- `GET /health`: health check
- `GET /v1/models/status`: real-time model policy/modality/performance stats (JSON; `?scope=all` includes speech/audio/video)
- `GET /v1/models/key-matrix`: per-key model availability matrix (JSON, y/n)
- `GET /v1/models/live`: real-time model status page (web)
- `GET /debug/keys`: real-time in-flight (active) requests for each OpenRouter key
- `GET /debug/cooldown`: list of keys currently cooling down
- `GET /debug/quota`: list of keys exhausted for the day
