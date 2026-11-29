# AI-Gateway Data Structures

```typescript
// types.ts

// ─────────────────────────────────────────────
// Provider and model definitions
// ─────────────────────────────────────────────

export type LLMProvider = 'openrouter' | 'cline' | 'kilo' | 'gemini'

export interface ModelConfig {
  provider: LLMProvider
  modelId: string       // Model string actually sent to the API
  displayName: string   // Name used for logging
}

// Fallback chain definition (OpenRouter → Cline → Kilo, model: inclusionai/ling-3.0-flash-fin:free)
export const FALLBACK_CHAIN: ModelConfig[] = [
  { provider: 'openrouter', modelId: 'inclusionai/ling-3.0-flash-fin:free', displayName: 'OpenRouter/Ling-3.0-Flash-Fin' },
  { provider: 'cline', modelId: 'inclusionai/ling-3.0-flash-fin:free', displayName: 'Cline/Ling-3.0-Flash-Fin' },
  { provider: 'kilo', modelId: 'inclusionai/ling-3.0-flash-fin:free', displayName: 'Kilo/Ling-3.0-Flash-Fin' },
]

// ─────────────────────────────────────────────
// API key management and concurrency state
// ─────────────────────────────────────────────

export interface ApiKeyPool {
  provider: LLMProvider
  keys: string[]
}

export interface KeyStateInfo {
  index: number         // Registered 1-based index
  apiKeyHash: string    // Last 8 characters of the key
  active: number        // Number of in-flight requests currently being processed
}

// ─────────────────────────────────────────────
// OpenAI-format input/output (common interface)
// ─────────────────────────────────────────────

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatRequest {
  model?: string          // Ignored (the gateway selects automatically)
  messages: ChatMessage[]
  temperature?: number
  max_tokens?: number
  stream?: boolean
}

export interface ChatChoice {
  index: number
  message: ChatMessage
  finish_reason: 'stop' | 'length' | 'content_filter' | 'error'
}

export interface ChatResponse {
  id: string
  object: 'chat.completion'
  model: string           // Model ID actually used (for debugging)
  choices: ChatChoice[]
  usage: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

// ─────────────────────────────────────────────
// Errors
// ─────────────────────────────────────────────

export type ErrorCategory =
  | 'rpm_exceeded'        // 429, per-minute limit
  | 'tpm_exceeded'        // 429, per-minute token limit
  | 'daily_exhausted'     // 429, daily quota exhausted → recorded in Supabase
  | 'context_too_long'    // 400, context too long
  | 'output_too_long'     // 400, output too long
  | 'safety_filter'       // 400/200, blocked by safety filter
  | 'unauthorized'        // 401
  | 'forbidden'           // 403
  | 'model_not_found'     // 404
  | 'server_overloaded'   // 503
  | 'timeout'             // 504
  | 'unknown'             // anything else

export interface GatewayAttempt {
  provider: LLMProvider
  modelId: string
  apiKeyHash: string      // last 8 characters
  httpStatus: number
  errorCategory: ErrorCategory
  errorSnippet: string    // first 200 characters of the error message
  attemptedAt: string     // ISO 8601
}

export interface GatewayError {
  error: {
    code: 'GATEWAY_ALL_EXHAUSTED' | 'GATEWAY_AUTH_FAILED' | 'GATEWAY_MODEL_NOT_SUPPORTED'
    message: string
    type: 'gateway_error'
    attempts: GatewayAttempt[]  // attempt history (for debugging)
  }
}

// ─────────────────────────────────────────────
// Supabase: managing keys exhausted for the day
// ─────────────────────────────────────────────

export interface QuotaExhaustedRecord {
  provider: LLMProvider
  model: string
  api_key_hash: string
  exhausted_at: string    // ISO 8601
  reset_at: string        // ISO 8601 (midnight in the provider's timezone)
}
```
