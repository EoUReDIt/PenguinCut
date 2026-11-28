# Report Function Specifications

## 1. DataPackBuilder (pre-built datapack generation module)

Instead of writing one-off code every time, it calls standard APIs (Yahoo Finance, SEC EDGAR, Toss) and deterministically generates `docs/report/{date}/_data/{ticker}.md` in about one second.

```python
class DataPackBuilder:
    """Collect facts from Yahoo Finance, Toss, SEC EDGAR, etc. and generate the standard datapack Markdown"""
    
    async def build(self, ticker: str, date: str | None = None) -> StockDataPack:
        """
        1. Yahoo Finance chart API → current price, 52-week high/low, moving averages
        2. Yahoo fundamentals-timeseries → annual/quarterly income statement, cash flow statement, balance sheet
        3. Yahoo quoteSummary (crumb) → valuation metrics, short ratio, consensus
        4. SEC EDGAR / Toss Stock Info → company overview and revenue mix by segment
        5. Render the collected metrics to Markdown and save the file:
           docs/report/{date}/_data/{ticker}.md
        """
        ...
```

---

## 2. GuruReportService (4-stage pipeline orchestrator)

```python
class GuruReportService:
    def __init__(
        self,
        datapack_builder: DataPackBuilder,
        ai_client: AiGatewayClient,
        supabase_repo: SupabaseRepo,
        progress: PipelineProgressTracker | None = None,  # progress recording (optional)
    ):
        ...

    async def generate_full_report(self, ticker: str, date: str | None = None) -> FinalMasterReport:
        """
        Run the full 4-stage pipeline:
        - If progress is given, record stage transitions (set_stage) and the 13-guru progress (tick_guru)
        Stage 1: await datapack_builder.build(ticker, date)
        Stage 2: await self.generate_guru_summaries(datapack)
        Stage 3: aggregate valid opinions/prices with fixed rules; the AI only writes the supporting narrative
        Stage 4: await self.sync_to_db(ticker, date, master_report)

        Report calls apply AI_REPORT_MODEL (AI_GATEWAY_MODEL if unset) and
        AI_REPORT_TEMPERATURE uniformly. On a model error it does not silently
        switch to another model. The input fingerprint, model, temperature, prompt version,
        and decision-policy version are recorded in datapack.analysis_metadata.
        """
        ...

    async def generate_guru_summaries(self, datapack: StockDataPack) -> GuruSummaryDoc:
        """
        Process the summary blocks for each of the 13 guru personas in parallel, up to concurrency (default 10) at once (asyncio.Semaphore)
        Uses AI-Gateway key rotation to finish the 13 analyses quickly in 1–2 rounds (tens of seconds)
        Output: docs/report/{date}/_data/{ticker}_요약.md
        """
        ...

    async def generate_master_report(
        self,
        datapack: StockDataPack,
        summaries: GuruSummaryDoc
    ) -> FinalMasterReport:
        """
        Generate the final report. The verdict requires 12+ valid responses and a 60% supermajority;
        the fair value is the median of the price-range midpoints. Price-opinion dispersion is
        aggregated as the interquartile range (IQR / median), and the single fair value and band are fully preserved.
        The AI writes only the explanatory sentences.
        Output: docs/report/{date}/최종/{ticker}_최종보고서.md
        """
        ...

    async def sync_to_db(self, ticker: str, date: str, report: FinalMasterReport) -> None:
        """
        Save the 13-guru votes and overall score (g0) to the guru_votes table in the Supabase DB
        """
        ...
```

---

## 3. AiGatewayClient

Communication client for the AI-Gateway (`reportist-ai-gateway`).
- Uses multi-key rotation to avoid 429 rate limits when calling the 13 personas
- Built-in timeouts and retries (exponential backoff)
