---
name: community-post
description: Summarizes Supabase guru_reports into community posts (to drive traffic) and writes them as .txt files in root/post/. Use this skill when the user says "모든 종목 분석 부탁해" (analyze all stocks), "커뮤니티 글 써줘" (write community posts), or "post 폴더에 글 작성" (write posts in the post folder). If a ticker file already exists in post/, skip it and generate only the missing stocks.
---

# Community Post (Reportist community post generation)

Reads Supabase `guru_reports` + `guru_opinions` + `report_metrics` and writes a community summary post per ticker to `post/{TICKER}.txt`. It is plain txt, not Markdown. The posts themselves are written in Korean.

## Principles

1. Never make anything up. verdict / fair_value / band / safety_entry / bull·bear / metrics use DB values only.
2. Leave out mentions of gurus / the 13 / the vote and quotes; focus on the overall verdict, fair value, margin of safety, and earnings points.
3. Chinese characters (CJK) and leaked prompt tokens (_DMA, etc.) are filtered automatically, and difficult terms (QoQ, YoY, FCF, PER, etc.) are rewritten in easy-to-understand Korean.
4. No separate title candidates; start with `{종목명(티커)} 오늘 리포트` ("{company name (ticker)} today's report").
5. Skip a ticker if it already exists in `post/` (decided by whether the file name contains the ticker, e.g. `005930.txt`, `TSM.txt`).
6. Never print or commit keys. Read them only from `reportist-analyzer/.env.local`.
7. Always end the post with a call to action to visit (how the fair-value band is calculated, the all-stock valuation ranking) + a not-investment-advice disclaimer.

## Run

```bash
# Based on the latest date, generate every missing stock (default behavior)
python .agents/skills/community-post/scripts/generate_posts.py

# Generate Korean stocks only (based on the latest Korean analysis date)
python .agents/skills/community-post/scripts/generate_posts.py --kr

# Specific date / only some tickers / overwrite
python .agents/skills/community-post/scripts/generate_posts.py --date 2026-10-16
python .agents/skills/community-post/scripts/generate_posts.py --tickers TSM,PDD
python .agents/skills/community-post/scripts/generate_posts.py --force --limit 5
```

The script does everything: Supabase query → `post/` skip check → txt rendering → save.
Follow [references/template.txt](references/template.txt) for the detailed txt structure.

## Completion report

- Report the target date (d), total count, newly generated / skipped counts + ticker lists.
- List the generated file paths (`post/XXX.txt`).
- Don't preview the post content; deliver it only as files (if the user asks, show a summary of just one).
