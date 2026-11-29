# Report Domain Overview

## Role

Takes a stock ticker (US stocks), collects shared in-depth facts with the deterministic datapack builder, produces summaries from 13 investing-guru personas → a final consolidated investment report, and syncs everything to the Supabase DB. The master stage directly cross-checks the issues, fair values, and votes in the 13 summaries.
(Note: follows the canonical spec in `financial/.claude/skills/guru-report`)

## 4-stage pipeline

```text
[Ticker]
  │
  ▼
[Stage 1] Generate the shared in-depth datapack (DataPackBuilder: Yahoo, SEC, Toss)
  │      └─ docs/report/{date}/_data/{ticker}.md
  ▼
[Stage 2] Generate the 13 individual summary blocks (AI-Gateway key rotation, semaphore of up to 10 in parallel)
  │      └─ docs/report/{date}/_data/{ticker}_요약.md
  ▼
[Stage 3] Generate the final consolidated investment report (key issues, fair-value band, verdict, Bull/Bear, practical guide)
  │      └─ docs/report/{date}/최종/{ticker}_최종보고서.md
  │      └─ Derive the final verdict (verdict/score) by directly comparing the 13 summaries
  ▼
[Stage 4] Sync to the Supabase DB (write the guru_reports and guru_votes tables) & alert
```

## Output directory structure

All outputs are kept as per-date Markdown files for the web app viewer and for users to check (`요약` = summary, `최종` = final, `최종보고서` = final report — these are literal path names):
```text
docs/report/{YYYY-MM-DD}/
├── _data/
│   ├── {ticker}.md           # Stage 1: shared quantitative/qualitative datapack
│   └── {ticker}_요약.md      # Stage 2: the 13 individual summary blocks
└── 최종/
    └── {ticker}_최종보고서.md # Stage 3: final master consolidated investment report
```

## The 13 guru personas

| # | Persona | Investment philosophy and key criteria |
|---|:---|:---|
| 1 | Benjamin Graham | Absolute margin of safety, net current asset value (NCAV), low P/E and P/B |
| 2 | Seth Klarman | Capital preservation first, absolute margin of safety, illiquidity discount |
| 3 | Mohnish Pabrai | Dhandho investing: big upside, small downside |
| 4 | Joel Greenblatt | Magic Formula (high return on capital ROC + high earnings yield EY) |
| 5 | André Kostolany | Kostolany's egg model, market psychology and liquidity |
| 6 | Jack Schwager | Trend following, risk/reward, strict stop-loss discipline |
| 7 | Warren Buffett | Economic moat, high ROE, buying wonderful businesses at a fair price |
| 8 | Philip Fisher | The 15 scuttlebutt questions, long-term growth potential, R&D capability |
| 9 | Charlie Munger | Inversion, the Lollapalooza effect, latticework of multidisciplinary mental models |
| 10 | Peter Lynch | PEG ratio, the six company categories, invest in what you know |
| 11 | Aswath Damodaran | DCF (discounted cash flow), combining story and numbers, intrinsic value |
| 12 | John Templeton | Buy at the point of maximum pessimism, global bargain hunting |
| 13 | Michael Burry | Scrutinizing financial statement footnotes, asymmetric downside protection |

Report generation uses the 13 personas above as a single roster. The screener's `뉴욕주민` ("New York resident") entry is not counted as a separate 14th member in reports and is not double-counted with Charlie Munger, the official g9. The official vote and the summary table share the same roster order.

The final verdict is adopted only when at least 12 of the 13 give valid responses, and a verdict is used when it has at least 60% of the valid votes. Otherwise it is WATCH. Default values and parse failures are excluded from valid responses.

The fair value is aggregated as the median of the midpoints of each valid price range. Q1–Q3 is shown as the middle-50% price range, and the price-opinion dispersion is computed as the outlier-robust interquartile range (IQR / median). Even with extreme outliers, the robust statistics — median, band, and execution prices — are fully preserved, and a review flag is shown when dispersion is high. Results are never adjusted to match previous report prices.

A dedicated report model and temperature are pinned so models are never mixed within a single report. `avg_confidence` is the average of the personas' self-reported confidence and does not indicate actual accuracy or vote agreement. Vote agreement and price dispersion are separate metrics.

## Related documents

- [Data structures](./data-structures.md)
- [Function specifications](./functions.md)
- [Test cases](./tests.md)
- [Report schema](../../contract/report-schema.md)

