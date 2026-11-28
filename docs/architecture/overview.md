# Overall System Architecture

## 1. System overview

```
[Daily 12:00 KST trigger]
        |
        v
[reportist-analyzer: Scheduler]
        |
        +---> [Market-holiday guard] skip weekends and US market (NYSE) holidays
        |
        +---> [Screener] Toss 13-guru "common" filter (nation=us, size=200)
        |
        +---> [Screener-Roma] DataRoma grand portfolio (held by 10+ superinvestors)
        |         └─ remove tickers already passed by Toss, then merge into the analysis targets
        |
        +---> [Guru-Report] 4-stage pipeline per top screened stock:
        |       |
        |       +---> [Stage 1] DataPackBuilder (collect Yahoo/SEC/Toss facts)
        |       |         └─ Supabase guru_reports.datapack
        |       +---> [Stage 2] AI-Gateway (generate the 13 guru summary blocks in parallel)
        |       |         └─ Supabase guru_opinions
        |       +---> [Stage 3] Generate the final master investment report
        |       |         └─ Supabase guru_reports.final_report
        |       +---> [Stage 4] Sync to Supabase DB (guru_reports, guru_opinions, guru_votes)
        |
        +---> [Discord alert] send daily pipeline completion and screening/report summary


[reportist-ai-gateway - Vercel]
  - Multi-key rotation for Gemini, OpenAI, Anthropic, etc.
  - Unified output in the OpenAI response format
  - Switch immediately to the next key/model on error
```

## 2. Service boundaries

### reportist-ai-gateway (Vercel)
- **Role**: LLM proxy + key/model rotation
- **Input**: OpenAI-format requests (`/v1/chat/completions`)
- **Output**: OpenAI-format responses
- **Supported models**: OpenRouter free model pool and higher-tier LLMs
- **Logic**: switch immediately to the next key/model on errors (429, 500, 503)

### reportist-analyzer (HuggingFace)
- **Role**: stock screening + 13-guru in-depth report generation + daily batch scheduler
- **Internal subdomains & modules**:
  - `screener` — Toss guru common filter + DataRoma superinvestor portfolio screening
  - `report` — DataPackBuilder + 13-guru in-depth report pipeline
  - `scheduler` — APScheduler batch (Mon–Fri 12:00 KST, US market holiday guard)
  - `error-log` — error collection and Discord alerts

## 3. Data flow

```
[12:00 KST] scheduler trigger
    → market_guard.is_market_open(today) check (exit early on weekends/holidays)
    → screener.get_stock_list() → returns the list of stocks that passed Toss
    → roma.get_stock_list() → returns DataRoma holdings (on failure, ignore and continue)
    → remove duplicate tickers and finalize the analysis targets (merge screeners labels)
    → for ticker in targets:
        → [Stage 1] DataPackBuilder.build(ticker) → build the fact datapack
        → [Stage 2] generate the 13 guru summary blocks
        → [Stage 3] generate the final consolidated investment report
        → [Stage 4] save to Supabase guru_reports, guru_opinions, guru_votes
    → discord_notifier.send_pipeline_summary()
```

## 4. Core design principles

1. **Fact First** — build an objective fact datapack (Yahoo Finance, SEC filings, etc.) before feeding the guru AI analysis
2. **Deterministic Opinions** — pin model and prompt versions to keep judgments consistent
3. **Resilient Scheduling** — the holiday guard and per-stock isolation let the whole batch finish even if some stocks fail
4. **Transparent Audit** — persist each of the 13 gurus' full evaluations in Supabase so the reasoning is traceable
