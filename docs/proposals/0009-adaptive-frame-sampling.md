# 0009 — Adaptive two-pass frame sampling

| Field | Value |
|---|---|
| Status | Implemented |
| Area | `reportist-video` |
| Proposal PR | [#11](https://github.com/EoUReDIt/PenguinCut/pull/11) |
| Implementation PR | [#24](https://github.com/EoUReDIt/PenguinCut/pull/24) |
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

Accepted by the owner in chat on 2026-11-29 ("cycle through the PRs"). Plan steps 1–5 are done, with these changes:

- **Story mode only.** Quick-cut already samples densely (24 frames) for ~1 s cuts; a scan pass adds cost without helping the montage.
- **Open question answered: pass 1 skips the analyzer queue.** It goes straight to local / direct key / gateway; pass 2 uses the queue as before. The queue (0004) needs no protocol change.
- **Pass 1 reuses the `{"segments":[…]}` answer shape** (`start`, `end`, `score`, `reason`), so the existing transport (streaming, non-stream fallback, empty-answer retries) validates it unchanged.
- **Failure → single pass, not an error.** If pass 1 fails or returns no usable region, analysis continues on the coarse frames (up to 32 at 384 px, more coverage than the old 14). Errors that need a settings change (hosting off, key rejected, Ollama down) are still raised immediately.
- **Long-form coverage guard (0006).** If the picked regions together are shorter than 1.3 × the target's max budget, they are widened, so a 3-minute target can still be filled.
- **Pre-filter: only keyframe-collapse dedupe** (frames < 0.25 s apart or with identical images). The perceptual-hash and blur filters are deferred: the coarse pass is already ≤ 32 small frames.
- **Cache key is file name + size + mtime + model + K**, kept in memory for the tab's lifetime, not a content hash (hashing a multi-GB file costs more than the request it saves).
- Ollama: `prepareLocalFrames` (0001) already caps the frame count and size for both passes.

## Implementation notes

- `src/services/twoPassSampling.ts` (new, pure functions):
  - `shouldUseTwoPassSampling` (story, > 60 s, toggle on);
  - `calculateCoarseTimestamps`: N1 = clamp(round(d / 10), 12, 32), 16 on mobile;
  - `getRegionCount`: K = 3, or clamp(ceil(maxCount / 2), 3, 6) with a target length;
  - `parseScanRegions`: drops invalid items, clamps, top K by score, pads each to ≥ 8 s, merges overlaps;
  - `ensureRegionCoverage`, `calculateRegionTimestamps` (a floor of 4 frames per region, the rest split by length, ≤ 36 frames, ≤ 18 on mobile), `dedupeFrames`;
  - `buildScanPrompt`, `buildRegionNote` (added to the pass-2 prompt), and the in-memory scan cache.
- `gatewayClient.ts`: the transport (local → direct → hosted assert → queue → gateway) is now one `runPrompt()` used by both passes. `analyzeVideoHighlights` takes `refineFrames`, `scanCacheFileKey` and `onTwoPass` (`scan` / `refine` / `fallback` events).
- `videoCompressor.ts`: `extractVideoFramesForAnalysis` takes an optional `{timestamps, targetWidth}` override, used in both the WebCodecs and `<video>` paths.
- `App.tsx`: for long story clips it extracts the coarse frames first, passes a `refineFrames` callback, and logs "Scanning…" / "Picked N promising sections…" / "Scan failed, single pass".
- Settings → "Analyze long videos in two passes" (`penguincut_two_pass_sampling_v1`, **on by default**), i18n in 6 locales.
- `src/eval/twoPassEval.ts`: 18 checks, run by `npm run verify:highlights`:
  - 12 pure checks;
  - 6 orchestration checks that run the real `analyzeVideoHighlights` with a stubbed `fetch` and a dummy direct key: request order and frame counts, frames inside the regions, cache skip, network failure and empty-scan fallbacks, ≤ 60 s single request.
  - The eval caught a real bug: on mobile, rounding overshot the 18-frame cap and starved the last region. Fixed with the per-region floor.
- Real-decoder check: a 90 s ffmpeg clip in headless Chromium. The coarse pass gave 12 frames at 384 px in 39 ms; the fine pass gave 15 frames at 420 px, all inside the two requested regions. **Not tried against a live model.** Whether the scan picks good regions is to be measured with the 0005 harness once there are real clips and a key.
