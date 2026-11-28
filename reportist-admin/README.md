This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Admin visualization focus

The `reportist-admin` UI aims to show the following flow all in one place.

1. **Why it's recommended**: real-time screener vs. DataRoma candidate comparison
2. **Comparative analysis**: 13-guru vote heatmap, report coverage
3. **Analysis progress**: pipeline stages / time taken
4. **Results**: per-stock report detail, charts, system logs

The screener tab currently includes the following visual elements.

- BUY/HOLD/SELL decision cards (top-priority stocks, upside, confidence, technical status)
- Unified screener candidate card grid (intrinsic value / close + intrinsic value stability)
- Screener criteria panel (Toss 13-guru common, DataRoma Grand)
- Chart center tab (daily candles and Bollinger Bands only, separate from the screener)
- 13-guru vote heatmap (based on top candidate stocks)
- Report coverage / intersection KPI summary
- Per-stage pipeline duration chart (to spot per-stage bottlenecks)
- 13-guru comparative analysis (agreement-rate ranking, per-guru agreement timeline, correlation matrix)

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
