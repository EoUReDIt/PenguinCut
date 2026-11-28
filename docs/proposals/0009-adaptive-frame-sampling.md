# 0009 — Adaptive two-pass frame sampling

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` |
| Proposal PR | this PR |
| Implementation PR | — |
| Depends on | — (needed for good results with 0006 on long clips) |

## Summary

Replace the fixed 14- or 24-frame budget with **coarse-then-fine** sampling.
- Pass 1 samples the whole clip sparsely and asks the model which regions look promising.
- Pass 2 samples those regions densely for exact cut points.

Long clips get real coverage without sending hundreds of images.

## Current behavior

`calculateSampleTimestamps(totalDuration, maxFrames, highlightMode)` spaces frames evenly. With 14 frames, a 10-minute clip gets about one frame every 43 s. The model can't see most of the content, and its cut times are only as precise as the sampled stills allow.

## Implementation plan

1. **Pass 1 (coarse).**
   - Pick `N1 = clamp(duration / 10 s, 12, 32)` frames at low resolution (e.g. 384 px).
   - Ask a light prompt for the top K regions, each with `{start, end, score}`. K = 3 by default, or more for long-form (0006).
   - Pre-filter with a cheap local signal: skip near-duplicate frames (perceptual hash distance) and very dark or blurry ones (Laplacian variance).
2. **Pass 2 (fine).**
   - For each region, sample `N2 = 6–8` frames at normal resolution and run the existing story or long-form prompt on just those frames.
   - Merge the results and validate with `parseAndValidateSegments`.
3. **Short clips skip it.** For clips of 60 s or less, keep today's single pass, so short clips see no change in cost or behavior.
4. **Cost control.** Two calls per long clip instead of one. Surface this in the progress UI ("Scanning… / Refining…"), and allow the local Ollama mode (0001) to cap N1.
5. **Caching.** Cache pass-1 results per file hash + model, so re-analysis after a settings change skips pass 1.

## Files to change

| File | Change |
|---|---|
| `src/services/videoCompressor.ts` | `calculateCoarseTimestamps`, `calculateRegionTimestamps`, near-duplicate filter |
| `src/services/gatewayClient.ts` | `scanRegions()` prompt + parser; `analyzeVideoHighlights` orchestrates both passes |
| `src/App.tsx` | Progress states |
| i18n | Progress strings |

## Verification

- `cd reportist-video && npm run typecheck`
- Manual: a 10-minute clip → pass 1 covers the full timeline, pass-2 cuts land inside the chosen regions. A 30 s clip behaves as it does on the baseline.

## Risks & open questions

- A second request doubles the chance of rate limits on free models. Use the existing retry and fallback, and degrade to a single pass on failure.
- Should the analyzer queue (0004) support the two-pass protocol, or only the direct paths?

## Decision

_Pending._

## Implementation notes

_Pending._
