# AI-Gateway Supported Models

## Primary model: inclusionai/ling-3.0-flash-fin:free

A high-performance free model specialized in finance and investment analysis, well suited to the 13 investing-guru persona analyses and writing the master investment report.

| Model ID | Characteristics | Provider fallback order |
|:---|:---|:---|
| `inclusionai/ling-3.0-flash-fin:free` | Free LLM specialized in finance/accounting | 1. OpenRouter → 2. Cline → 3. Kilo |

**Required OpenRouter headers**:
```http
HTTP-Referer: https://reportist.kr
X-Title: Reportist
```

---

## Key rotation with a FIFO circular queue

To avoid a bottleneck where requests pile onto key #1, keys are managed with a **FIFO circular queue**:
1. Take the idle key at the head of the queue and run the request.
2. When a request starts (`acquireKey`) and completes (`releaseKey`), **push that key to the tail of the queue**.
3. So even when 10+ requests arrive simultaneously or back-to-back, they are spread evenly in rotation: key 1 → key 2 → key 3 ... key N.

---

## Environment variables

Register in `.env.local` or the deployment environment, joined with commas:

```bash
# Multiple OpenRouter keys (5 to 10+ recommended)
OPENROUTER_API_KEY=sk-or-v1-xxx1,sk-or-v1-xxx2,sk-or-v1-xxx3,sk-or-v1-xxx4,sk-or-v1-xxx5

# Gateway secret and Supabase (required)
GATEWAY_SECRET=your-secret
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-key
```
