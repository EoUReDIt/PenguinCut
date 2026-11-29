# Report Data Structures

> For the full schema, see [contract/report-schema.md](../../contract/report-schema.md)

## 1. Shared datapack structure (DataPack)

```python
from pydantic import BaseModel, Field
from typing import Literal

class IncomeStatementYear(BaseModel):
    year: str
    revenue: float | None = None
    revenue_growth_pct: float | None = None
    gross_profit: float | None = None
    gross_margin_pct: float | None = None
    operating_income: float | None = None
    operating_margin_pct: float | None = None
    net_income: float | None = None
    net_margin_pct: float | None = None
    eps: float | None = None

class CashFlowYear(BaseModel):
    year: str
    operating_cash_flow: float | None = None
    capex: float | None = None
    fcf: float | None = None
    fcf_margin_pct: float | None = None

class BalanceSheetSnapshot(BaseModel):
    cash_and_investments: float | None = None
    total_debt: float | None = None
    net_debt: float | None = None
    stockholders_equity: float | None = None
    debt_ratio: float | None = None
    current_ratio: float | None = None
    roe_pct: float | None = None
    roa_pct: float | None = None
    roic_pct: float | None = None

class ValuationMetrics(BaseModel):
    current_price: float
    market_cap: float
    enterprise_value: float | None = None
    trailing_pe: float | None = None
    forward_pe: float | None = None
    peg: float | None = None
    pbr: float | None = None
    psr: float | None = None
    pfcf: float | None = None
    ev_ebitda: float | None = None
    dividend_yield_pct: float | None = None

class StockDataPack(BaseModel):
    """Pre-collected/computed in-depth facts for a stock (Yahoo + Toss + SEC)"""
    ticker: str
    company_name: str
    date: str                        # YYYY-MM-DD
    overview: str                    # business model, moat, revenue mix
    income_annual: list[IncomeStatementYear]
    cashflow_annual: list[CashFlowYear]
    balance_sheet: BalanceSheetSnapshot
    valuation: ValuationMetrics
    market_metrics: dict             # 52-week high/low, short ratio, moving averages
    analyst_consensus: dict          # analyst rating, target price
    raw_markdown: str                # full text of docs/report/{date}/_data/{ticker}.md
```

---

## 2. 13-guru summary block (PersonaSummaryBlock)

```python
class PersonaSummaryBlock(BaseModel):
    """Summary block for a single guru"""
    persona: str                     # e.g. 워런-버핏 (Warren Buffett)
    verdict: Literal["매수", "보유", "관망", "매도"]  # BUY / HOLD / WATCH / SELL
    confidence: int                  # 1-10
    core_arguments: list[str]        # 2–3 arguments based on numbers/facts
    target_price_range: str | None = None  # fair value / buy price range
    trigger_conditions: list[str]    # 1–2 conditions for re-evaluation
    quote: str                       # one representative sentence in the persona's voice

class GuruSummaryDoc(BaseModel):
    """Structure of docs/report/{date}/_data/{ticker}_요약.md (요약 = summary)"""
    ticker: str
    date: str
    summaries: list[PersonaSummaryBlock]
    raw_markdown: str
```

---

## 3. Final report

```python
class FinalMasterReport(BaseModel):
    """docs/report/{date}/최종/{ticker}_최종보고서.md (최종 = final, 최종보고서 = final report)"""
    ticker: str
    date: str
    overall_verdict: Literal["매수", "보유", "관망", "매도"]  # BUY / HOLD / WATCH / SELL
    vote_summary: str                # 매수 n · 보유 n · 관망 n · 매도 n (BUY/HOLD/WATCH/SELL counts)
    bull_case: str                   # key bull case
    bear_case: str                   # key bear case
    value_drivers: list[str]         # key driver KPIs
    action_guide: dict               # staged entry price levels, risk/reward criteria, stop-loss
    guru_summary_table: str          # Markdown table of the 13 summaries
    valuation_dispersion_pct: float | None  # full range width of individual estimates / median
    valuation_estimate_count: int     # number of valid price ranges
    raw_markdown: str
```

`valuation_dispersion_pct` is the IQR dispersion: the interquartile width (Q3−Q1) of the midpoints of the valid price ranges divided by the median. `valuation_estimate_count` is the number of valid persona price ranges used in the aggregation. If `fair_value_price` is empty, the analysis may have failed or a single price may have been withheld under the opinion-dispersion rule.

Both values are loaded into the normalized columns `guru_reports.dispersion_pct` / `guru_reports.price_estimate_count` (`scripts/migration_structured_reports.sql`), and no machine-parsable JSON code block is included in the human-readable report body. The frontend `extractValuationConsensus()` prefers the normalized columns and falls back to `datapack.valuation_consensus` (jsonb) only for legacy rows from before the migration.

