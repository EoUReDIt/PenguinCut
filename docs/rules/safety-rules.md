# System Operation & Safety Rules 🛡️

> **Policy**: This project performs no automated trading (order placement) whatsoever. It is a **pure 13-guru in-depth analysis report and screening system**.

---

## 1. Trading features excluded at the source (No Trading Policy)

- Broker integrations, order placement, and grid-trading logic are completely excluded from the codebase.
- The scheduler and API only collect market data, run AI analysis, generate reports, and persist them to the DB.

---

## 2. Protecting external data collection (rate limits & resilience)

- **Toss WTS private API**: avoid excessive requests when screening stocks and looking up logos/Korean names, and respect the session TTL
- **DataRoma crawler**: on timeouts or network failures, fail quietly and let the pipeline continue without stopping
- **Yahoo Finance / SEC**: when data collection fails, fall back to default values so the report pipeline always completes

---

## 3. AI Gateway & LLM key protection

- **Key and model rotation**: on 429, 500, or 503 errors, switch immediately to the next key or a lower-tier model
- **Timeout protection**: 20-second timeout for the first streaming token and 20 seconds between chunks to prevent hangs
- **Prompt versioning**: track analysis quality and schema consistency via `REPORT_PROMPT_VERSION`

---

## 4. Mandatory alerts

The following events must always be sent to the Discord webhook:

- Daily pipeline completion (number of screened stocks, number of 13-guru reports generated)
- Errors (every level of ERROR and above, to the `error_logs` DB and Discord)
- Full exhaustion of the AI model pool (CRITICAL)

```python
DISCORD_WEBHOOK_URL = os.getenv("DISCORD_WEBHOOK_URL")
# If not set, log to the console instead
```
