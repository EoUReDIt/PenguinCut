# Screener Domain Overview

## Role

Automatically screens the US stock market for a list of quality stocks that satisfy the 13 gurus' consensus criteria (the common filter).

## Core filter criteria (the 13 gurus' common denominator)

The baseline safety and profitability thresholds that the 13 gurus (Buffett, Graham, Klarman, Pabrai, Greenblatt, etc.) all require:
- **Market cap**: ₩300 billion (at least $250 million)
- **Debt ratio (TTM)**: 100% or less
- **Interest coverage (TTM)**: 3x or more
- **Operating margin (TTM)**: 10% or more
- **ROE (TTM)**: 10% or more

## Responsibilities

- Extract stocks from the US universe (nation=us) that pass the guru common filter (up to 200)
- Normalize ticker symbols (Toss internal code → standard ticker)
- Filter out duplicates and excluded stocks
- Hand the list of stocks that passed screening to the Report domain

## External dependencies
 
- **Private Toss Securities WTS Screener API (called directly)**:
  - Session issuance: `GET https://wts-api.tossinvest.com/api/v3/init` (XSRF-TOKEN and deviceId cookies)
  - Guru common filter query: `POST https://wts-cert-api.tossinvest.com/api/v2/screener/screen`
  - Ticker symbol enrichment: `GET https://wts-info-api.tossinvest.com/api/v2/stock-infos`

## Related documents

- [Data structures](./data-structures.md)
- [Function specifications](./functions.md)
- [Test cases](./tests.md)
