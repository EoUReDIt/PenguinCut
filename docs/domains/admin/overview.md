# Admin Dashboard Domain Specification (reportist-admin)

> Unified monitoring and control console for the automated US stock screening and 13-guru in-depth analysis system

## 1. Domain overview

`reportist-admin` is a standalone web admin dashboard that monitors the real-time state of `reportist-analyzer` and `reportist-ai-gateway` running in the background, and supports manual pipeline triggers and report/log browsing.

## 2. Key monitoring metrics and features

| Area | Monitoring and control features | Integration |
| :--- | :--- | :--- |
| **Infrastructure monitoring** | • Check the server's outbound public IP with one-click copy<br>• Server health check (Healthy/Down) and environment (Dev/Prod)<br>• Real-time detection of whether the US regular session (NYSE/NASDAQ) is open or closed | `reportist-analyzer` (`/api/ip`, `/health`) |
| **Pipeline control** | • **Manual on-demand pipeline trigger** in addition to the scheduled 12:00 KST batch (`dry_run`, `force` options)<br>• Trigger button is automatically **disabled** while a run is in progress<br>• **Live progress panel**: stage (screening → datapack → value drivers → 13 guru summaries → final master), stock progress (`3/21`), guru summaries (`n/13`), elapsed time, recent logs | `reportist-analyzer` (`/api/scheduler/trigger`, `/api/scheduler/progress`) |
| **Real-time screener** | • **All tab**: merges real-time screener and roma results, deduplicates tickers, and sorts by intrinsic value / close price ratio descending<br>• Real-time screening results from the Toss 13-guru common filter<br>• **roma tab**: stocks jointly held by 10+ DataRoma superinvestors (second screener)<br>• Each card shows key signals (overall verdict, Bollinger Band position `%B`, fair intrinsic value vs. current close) | Supabase `guru_reports`, Analyzer (`/api/screener/run`, `/api/screener/roma`, `/api/screener/chart/{ticker}`) |
| **Investment report detail viewer** | • Clicking a screener card opens the stock's 4-stage in-depth report (datapack + 13 guru summaries + master report) as Markdown | Supabase `guru_reports` |
| **Daily candles & BB chart** | • 6-month daily candlestick + Bollinger Band (20, 2) chart for real-time screener and report stocks<br>• Summary badge diagnosing the Bollinger Band position (above upper band, near upper, middle line, near lower, below lower band) | `reportist-analyzer` (`/api/screener/chart/{ticker}`) |
| **System & error logs** | • Real-time event/error log feed (`INFO`, `WARNING`, `ERROR`, `CRITICAL`)<br>• Detailed error stack and JSON context inspector | Supabase `error_logs` |

## 3. Domain invariants

1. **Safety First**: switching to live-trading mode, or manually placing orders / triggering the pipeline, always requires a second confirmation modal or a slider-style safety confirmation.
2. **No dark patterns**: use clear verb labels ("Place order", "Run pipeline") instead of vague button text, and always provide an explicit "Close" button for cancelling.
3. **Uninterrupted monitoring (Graceful Degradation)**: even if the `reportist-analyzer` server is temporarily offline (sleep/reboot), the history recorded in Supabase (reports, votes, error logs) must remain viewable.
4. **UX consistency (Toss Design)**: follow the visual tokens, polite "haeyo-che" copy, Doherty feedback within 0.4 seconds (skeletons), and Fitts touch targets of at least 44px.
