# AI-Gateway Daily Key Exhaustion Management (Supabase)

> Transient errors such as RPM/TPM are handled well enough by the in-memory cooldownMap, but
> **daily quota (RPD) exhaustion** stays in effect for 24 hours from the moment of exhaustion (or until the reset time reported by the provider), so it is recorded in Supabase.

---

## Supabase table schema

```sql
CREATE TABLE gateway_quota_exhausted (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  provider    TEXT NOT NULL,           -- 'gemini', 'cline', 'kilo', 'openrouter'
  model       TEXT NOT NULL,           -- model ID
  api_key_hash TEXT NOT NULL,          -- last 8 characters of the API key (never store the full key)
  exhausted_at TIMESTAMPTZ DEFAULT NOW(),
  reset_at    TIMESTAMPTZ NOT NULL,    -- scheduled reset time (provider reset time or exhausted_at + 24 hours)
  UNIQUE(provider, model, api_key_hash)
);

-- Automatically remove entries that have reset (optional: run as an early-morning daily batch)
DELETE FROM gateway_quota_exhausted WHERE reset_at < NOW();
```

---

## Computing reset_at (exhaustion time + 24 hours)

Keys are not reset in bulk at midnight (UTC 00:00 = KST 09:00). They are released 24 hours after the moment the exhaustion actually happened.

1. If the provider response includes a reset time, use it first.
   - `x-ratelimit-reset`, `x-ratelimit-reset-at`, `retry-after` headers (Unix seconds / ISO / HTTP date)
   - An ISO 8601 time in the error message, `try again in 3h 12m`, `retry after 90 seconds`, `1시간 30분 후 사용 가능` ("available in 1 hour 30 minutes"), etc.
2. If the time cannot be determined, record `exhausted_at + 24 hours`.
3. Values in the past or more than 48 hours away are not trusted; fall back instead.

```typescript
// src/domain/key-rotator/ResetAtParser.ts
const resetAtMs =
  parseResetAt(headerHint, now) ?? parseResetAt(errorBody, now) ?? now + 24 * 60 * 60 * 1000
```

---

## Implementation flow

### 1. Record when RPD exhaustion is detected

```typescript
async function markKeyExhausted(
  provider: string,
  model: string,
  apiKey: string
): Promise<void> {
  const hash = apiKey.slice(-8)
  const resetAt = resolveResetAt(resetHint) // provider hint first; otherwise exhaustion + 24 hours

  await supabase.from('gateway_quota_exhausted').upsert({
    provider,
    model,
    api_key_hash: hash,
    exhausted_at: new Date().toISOString(),
    reset_at: resetAt.toISOString(),
  }, {
    onConflict: 'provider,model,api_key_hash'
  })
}
```

### 2. Check for exhaustion when a request starts

```typescript
async function isKeyExhausted(
  provider: string,
  model: string,
  apiKey: string
): Promise<boolean> {
  const hash = apiKey.slice(-8)
  const now = new Date().toISOString()

  const { data } = await supabase
    .from('gateway_quota_exhausted')
    .select('id')
    .eq('provider', provider)
    .eq('model', model)
    .eq('api_key_hash', hash)
    .gt('reset_at', now)   // reset time not reached yet
    .single()

  return !!data
}
```

### 3. Clean up expired records (Supabase Edge Function or batch)

```typescript
// Supabase Edge Function: /functions/cleanup-gateway-quota
// Runs after each key's reset_at has passed (e.g. hourly)
const { error } = await supabase
  .from('gateway_quota_exhausted')
  .delete()
  .lt('reset_at', new Date().toISOString())
```

---

## Performance: in-memory cache + Supabase two-tier design

Querying Supabase on every request adds cost and latency.
Load the exhausted list at app startup and check in memory first.

```typescript
// Load once at startup
const exhaustedSet = new Set<string>()  // "{provider}:{model}:{key_hash}"

async function loadExhaustedKeys() {
  const now = new Date().toISOString()
  const { data } = await supabase
    .from('gateway_quota_exhausted')
    .select('provider, model, api_key_hash')
    .gt('reset_at', now)

  exhaustedSet.clear()
  for (const row of data ?? []) {
    exhaustedSet.add(`${row.provider}:${row.model}:${row.api_key_hash}`)
  }
}

// When exhaustion is detected
function markExhaustedLocal(provider: string, model: string, apiKey: string) {
  exhaustedSet.add(`${provider}:${model}:${apiKey.slice(-8)}`)
  // Also record in Supabase asynchronously (no response delay)
  markKeyExhausted(provider, model, apiKey).catch(console.error)
}

// Check (0ms, no Supabase query)
function isExhaustedLocal(provider: string, model: string, apiKey: string): boolean {
  return exhaustedSet.has(`${provider}:${model}:${apiKey.slice(-8)}`)
}
```

---

## Environment variables

```
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...   # service role key (needed to bypass RLS)
```

> RLS (Row Level Security): the `gateway_quota_exhausted` table allows reads/writes only from the service role
