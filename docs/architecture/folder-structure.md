# Project Folder Structure

## reportist-ai-gateway (Elysia + Bun → Vercel)

```
reportist-ai-gateway/
├── src/
│   ├── index.ts                   # Bun.serve() entry point
│   ├── app.ts                     # Elysia app instance
│   ├── routes/
│   │   ├── chat.ts                # POST /v1/chat/completions
│   │   └── health.ts              # GET /health
│   ├── domain/
│   │   ├── key-rotator/
│   │   │   ├── KeyRotator.ts      # Core domain logic: key rotation
│   │   │   ├── KeyPool.ts         # Key pool management (value object)
│   │   │   └── types.ts           # LLMProvider, ApiKey types
│   │   └── proxy/
│   │       ├── ProxyService.ts    # LLM request proxy
│   │       └── adapters/
│   │           ├── GeminiAdapter.ts
│   │           ├── OpenAIAdapter.ts
│   │           └── ILLMAdapter.ts # Adapter interface
│   ├── middleware/
│   │   ├── auth.ts                # Bearer token validation
│   │   └── error-handler.ts
│   └── config/
│       └── env.ts                 # Type-safe environment variable loading
├── tests/
│   ├── key-rotator.test.ts
│   └── proxy.test.ts
├── .env.example
├── bunfig.toml
├── tsconfig.json
├── biome.json                     # Lint/format
└── vercel.json
```

## reportist-analyzer (FastAPI + Python → HuggingFace)

```
reportist-analyzer/
├── app/
│   ├── main.py                    # FastAPI app + APScheduler lifecycle
│   ├── api/
│   │   ├── routes/
│   │   │   ├── screener.py        # GET /screener/run (guru common screening), GET /screener/roma (second screener)
│   │   │   ├── report.py          # POST /report/generate (4-stage pipeline)
│   │   │   ├── scheduler.py       # POST /scheduler/trigger (manual trigger)
│   │   │   └── health.py          # GET /health
│   │   └── dependencies.py        # DI: supabase client, bridge, etc.
│   │
│   ├── domains/
│   │   ├── screener/
│   │   │   ├── service.py         # ScreenerService (1st: BTC-AI, 2nd: WTS fallback)
│   │   │   ├── roma_service.py    # RomaScreenerService (second screener: DataRoma holdings)
│   │   │   ├── models.py          # TossStockItem, ScreenCriteria
│   │   │   └── clients/
│   │   │       ├── btc_ai_toss.py # bitcoin-ai-backend Toss proxy client
│   │   │       ├── toss_wts.py    # Direct Toss WTS communication (fallback session management)
│   │   │       └── dataroma.py   # DataRoma grand portfolio scraper (second screener)
│   │   │
│   │   ├── report/
│   │   │   ├── service.py         # GuruReportService (4-stage pipeline)
│   │   │   ├── models.py          # StockDataPack, GuruSummaryDoc, FinalMasterReport
│   │   │   ├── datapack_builder.py# [Pre-built] Yahoo/SEC/Toss quantitative datapack builder
│   │   │   ├── personas/          # System prompts for the 13 gurus
│   │   │   ├── discussion_engine.py # Master report generator and report parsing utilities
│   │   │   └── ai_client.py       # AI-Gateway client (multi-key rotation)
│   │   │
│   │   ├── scheduler/
│   │   │   ├── service.py         # SchedulerService (Mon–Fri 12:00 APScheduler)
│   │   │   ├── market_guard.py    # Weekend and US market (NYSE) holiday skip guard
│   │   │   ├── jobs.py            # daily_pipeline daily batch definition
│   │   │   └── models.py          # JobStatus, TriggerResult
│   │   │
│   │   └── error_log/
│   │       ├── service.py         # ErrorLogService
│   │       ├── models.py          # ErrorEvent, AlertLevel
│   │       └── notifiers/
│   │           └── discord.py     # Discord webhook (pipeline summary and critical failures)
│   │
│   ├── infrastructure/
│   │   ├── supabase_repo.py       # guru_votes and report DB sync
│   │   └── http_client.py         # httpx async client
│   │
│   └── config/
│       ├── settings.py            # pydantic-settings environment variables
│       └── constants.py           # Time constants
│
├── tests/
│   ├── domains/
│   │   ├── test_screener.py
│   │   ├── test_datapack_builder.py
│   │   ├── test_market_guard.py
│   │   └── test_report.py
│   └── conftest.py
│
├── .env.example
├── requirements.txt
├── pyproject.toml                 # ruff lint config
├── Dockerfile                     # For HuggingFace deployment
└── README.md
```

## docs/ (this repository)

```
docs/
├── README.md
├── architecture/
├── contract/
├── rules/
└── domains/
```
