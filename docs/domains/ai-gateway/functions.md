# AI-Gateway Function Specifications

## KeyRotator

```typescript
class KeyRotator {
  private readonly pools: Map<LLMProvider, string[]>
  private readonly activeCounts = new Map<string, number>()

  constructor(keyPools: ApiKeyPool[]) {
    this.pools = new Map(keyPools.map(p => [p.provider, p.keys]))
  }

  /**
   * Record that the key is in use (increment the in-flight count)
   */
  acquireKey(provider: LLMProvider, apiKey: string): void {
    const k = `${provider}:${apiKey}`
    this.activeCounts.set(k, (this.activeCounts.get(k) ?? 0) + 1)
  }

  /**
   * Record that the key is done (decrement the in-flight count)
   */
  releaseKey(provider: LLMProvider, apiKey: string): void {
    const k = `${provider}:${apiKey}`
    const cur = this.activeCounts.get(k) ?? 0
    this.activeCounts.set(k, Math.max(0, cur - 1))
  }

  /**
   * Return keys sorted idle-first:
   * 1st: unused keys (active == 0) in registration order (1 → 2 → 3 ...)
   * 2nd: busy keys after them, fewest active first (ties broken by registration order)
   */
  getKeysForProvider(provider: LLMProvider): string[] {
    const keys = this.pools.get(provider) ?? []
    return [...keys].sort((a, b) => {
      const activeA = this.getActiveCount(provider, a)
      const activeB = this.getActiveCount(provider, b)
      if (activeA === 0 && activeB > 0) return -1
      if (activeA > 0 && activeB === 0) return 1
      if (activeA !== activeB) return activeA - activeB
      return keys.indexOf(a) - keys.indexOf(b)
    })
  }

  /**
   * Key state list for debugging/monitoring
   */
  getKeyStates(provider: LLMProvider) {
    const keys = this.pools.get(provider) ?? []
    return keys.map((key, i) => ({
      index: i + 1,
      apiKeyHash: key.slice(-8),
      active: this.getActiveCount(provider, key),
    }))
  }
}
```

---

## CooldownManager (in-memory)

```typescript
class CooldownManager {
  private readonly map = new Map<string, number>()  // key → expiry timestamp in ms

  private buildKey(provider: string, modelId: string, apiKeyHash: string): string {
    return `${provider}:${modelId}:${apiKeyHash}`
  }

  isCoolingDown(provider: string, modelId: string, apiKey: string): boolean {
    const k = this.buildKey(provider, modelId, apiKey.slice(-8))
    const expireAt = this.map.get(k)
    if (!expireAt) return false
    if (Date.now() > expireAt) { this.map.delete(k); return false }
    return true
  }

  setCooldown(provider: string, modelId: string, apiKey: string, durationMs: number, reason: string) {
    const k = this.buildKey(provider, modelId, apiKey.slice(-8))
    this.map.set(k, Date.now() + durationMs)
    console.log(`[Gateway] Cooldown ${k} (${reason}): ${durationMs / 1000}s`)
  }

  setModelCooldownAllKeys(provider: string, modelId: string, allKeys: string[], durationMs: number, reason: string) {
    for (const key of allKeys) {
      this.setCooldown(provider, modelId, key, durationMs, reason)
    }
  }
}
```

---

## ErrorClassifier

```typescript
class ErrorClassifier {
  classify(httpStatus: number, errorBody: string): ErrorCategory {
    if (httpStatus === 429) {
      const isDaily = /PerDay|per day|quota_limit_value|insufficient_quota/i.test(errorBody)
      const isTPM = /TPM|token.*minute/i.test(errorBody)
      if (isDaily) return 'daily_exhausted'
      if (isTPM) return 'tpm_exceeded'
      return 'rpm_exceeded'
    }
    if (httpStatus === 400) {
      if (/context.length|maximum.context/i.test(errorBody)) return 'context_too_long'
      if (/max.output|output.token/i.test(errorBody)) return 'output_too_long'
      if (/content.filter|safety/i.test(errorBody)) return 'safety_filter'
      return 'unknown'
    }
    if (httpStatus === 401) return 'unauthorized'
    if (httpStatus === 403) return 'forbidden'
    if (httpStatus === 404) return 'model_not_found'
    if (httpStatus === 503) return 'server_overloaded'
    if (httpStatus === 504) return 'timeout'
    return 'unknown'
  }
}
```

---

## ProxyService (core engine)

```typescript
class ProxyService {
  async chat(request: ChatRequest): Promise<ChatResponse | GatewayError> {
    const attempts: GatewayAttempt[] = []

    for (const modelConfig of FALLBACK_CHAIN) {
      const { provider, modelId } = modelConfig
      const keys = this.rotator.getKeysForProvider(provider)

      for (const apiKey of keys) {
        // 1. Check the in-memory cooldown (0ms)
        if (this.cooldown.isCoolingDown(provider, modelId, apiKey)) continue

        // 2. Check Supabase daily exhaustion (via the in-memory cache, 0ms)
        if (this.quota.isExhaustedLocal(provider, modelId, apiKey)) continue

        // 3. Call the API
        const adapter = this.getAdapter(provider)
        
        // Concurrency tracking: acquire the key
        this.rotator.acquireKey(provider, apiKey)
        let result
        try {
          result = await adapter.call(request, modelId, apiKey)
        } finally {
          // Concurrency tracking: release the key
          this.rotator.releaseKey(provider, apiKey)
        }

        if (result.ok) {
          return result.response
        }

        // 4. Classify and handle the error
        const category = this.classifier.classify(result.status, result.errorBody)
        attempts.push({ provider, modelId, apiKeyHash: apiKey.slice(-8), httpStatus: result.status, errorCategory: category, errorSnippet: result.errorBody.slice(0, 200), attemptedAt: new Date().toISOString() })

        switch (category) {
          case 'rpm_exceeded':
          case 'tpm_exceeded':
            this.cooldown.setCooldown(provider, modelId, apiKey, 60_000, category)
            continue  // retry immediately with the next idle key

          case 'daily_exhausted':
            this.quota.markExhausted(provider, modelId, apiKey)  // record asynchronously in Supabase
            continue  // retry immediately with the next idle key

          case 'forbidden':
          case 'unauthorized':
            this.cooldown.setCooldown(provider, modelId, apiKey, 3_600_000, category)
            continue  // retry immediately with the next idle key

          case 'server_overloaded':
          case 'timeout':
          case 'network_error':
            this.cooldown.setCooldown(provider, modelId, apiKey, 30_000, category)
            continue  // retry immediately with the next idle key

          default:  // context_too_long, safety_filter, etc.
            break  // move to the next model (changing keys is pointless)
        }
        break  // inner break → next model in the model loop
      }
    }

    // All keys exhausted
    return {
      error: {
        code: 'GATEWAY_ALL_EXHAUSTED',
        message: '모든 LLM 제공사의 키와 모델이 소진되었습니다' // "Keys and models for every LLM provider are exhausted",
        type: 'gateway_error',
        attempts,
      }
    }
  }
}
```

---

## LLM adapter (OpenAICompatAdapter)

```typescript
class OpenAICompatAdapter implements ILLMAdapter {
  async call(request: ChatRequest, modelId: string, apiKey: string): Promise<AdapterResult> {
    // 1. HTTP call (with timeout control)
    // 2. After receiving the response, normalize to the OpenAI format (safely patch choices, usage, finish_reason)
    // 3. Return the normalized ChatResponse (prevents Elysia 422 errors entirely)
  }
}
```
