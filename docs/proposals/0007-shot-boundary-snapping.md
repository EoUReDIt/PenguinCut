# 0007 — Shot-boundary snapping

| Field | Value |
|---|---|
| Status | Implemented |
| Area | `reportist-video` |
| Proposal PR | [#9](https://github.com/EoUReDIt/PenguinCut/pull/9) |
| Implementation PR | [#22](https://github.com/EoUReDIt/PenguinCut/pull/22) |
| Depends on | — (improves 0006) |

## Summary

Snap each AI-chosen cut start and end to the nearest real shot change or low-motion point. This makes cuts feel deliberate instead of landing mid-motion. Detection runs locally on the frames the app already decodes, with no extra model.

## Current behavior

The model returns timestamps based only on the sampled stills (`calculateSampleTimestamps`). `parseAndValidateSegments` clamps, trims and merges them, but **never looks at the video content near the cut points**.

## Implementation plan

1. **Detector.** Add `src/services/shotBoundary.ts`:
   - Decode low-resolution frames (e.g. 64×36 grayscale) at 4–5 fps within ±1.5 s of each proposed cut point. Reuse `mp4KeyframeDecoder.ts` and `offlineFrameDecoder.ts` and an `OffscreenCanvas`.
   - Score each frame transition with a luma-histogram difference (chi-square) plus mean absolute pixel difference.
   - A **hard cut** is a peak above an adaptive threshold (median + k·MAD).
   - A **calm point** is a local minimum of motion energy.
2. **Snapping rule.** For each segment edge:
   - snap to a hard cut within ±1.0 s if one exists;
   - otherwise snap to a calm point within ±0.5 s;
   - otherwise keep the original time.

   Re-check the policy's min and max cut length (see 0006) after snapping.
3. **Cost.** Only a few seconds around each edge get decoded, roughly 2–3 cuts × 2 edges × 3 s × 5 fps ≈ 90 tiny frames per clip. Run it in a worker if one is available.
4. **Wiring.** Call it after `parseAndValidateSegments` in the `App.tsx` analysis loop. It applies to both AI segments and `smart-local-fallback` segments.
5. **Toggle.** Add "Snap cuts to scene changes" to the settings, on by default, plus a debug log line showing how far each edge moved.

## Files to change

| File | Change |
|---|---|
| `src/services/shotBoundary.ts` | **New** |
| `src/App.tsx` | Call the snapper after validation |
| Settings modal + i18n | Toggle |

## Verification

- `cd reportist-video && npm run typecheck`
- Manual: a clip with obvious hard cuts → output cut edges land on them. Compare against the 0005 eval harness.

## Risks & open questions

- Decoding cost on mobile: limit the window or turn it off when `IS_MOBILE_DEVICE` is true.
- Fades and dissolves don't produce sharp peaks. A calm-point fallback covers most of them.

## Decision

Accepted by the owner in chat on 2026-11-29 ("cycle through the PRs"). Changes from the plan:

- **Snap after the 0006 target fit, not right after `parseAndValidateSegments`.** The fit trims and drops cuts, so snapping first would be undone. The snapper has its own guard instead: if the total was inside `T ± 5 %` before snapping and is outside after, the biggest moves are reverted until it's back inside.
- **10 fps instead of 4–5 fps.** At 5 fps a hard cut can only be located to ±0.2 s, which is visible. The windows are still tiny (±1.5 s around each edge, merged when they overlap).
- **End edges land on the last frame of the outgoing shot** (`prevT`), so a cut never shows one frame of the next scene.
- **Quick-cut mode shifts the whole cut instead of moving edges.** Quick cuts are about 1 s long; trimming an edge would destroy them. If a scene change falls inside a quick cut, it's moved forward or back (keeping its length) so it sits entirely on one side, choosing the smaller shift within 1.0 s.
- **Desktop only.** It uses the existing WebCodecs `offlineFrameDecoder`; mobile, missing `VideoDecoder` or a decoder error skips snapping and keeps the original cuts.
- No worker: decoding ±1.5 s windows took about 0.2 s per clip in headless Chromium.

## Implementation notes

- `src/services/shotBoundary.ts` (new):
  - `measureEdgeSignal(file, edgeTimes, duration)` decodes 64×36 luma frames at 10 fps around each edge;
  - `scoreTransition` = histogram chi-square / 2 + mean abs diff / 255;
  - `detectBoundaries`: a hard cut is a local peak ≥ max(0.3, median + 6·MAD); a calm point is a local minimum ≤ 0.5·median, only when the window actually has motion (median ≥ 0.04), so static footage never moves;
  - `snapSegments`: story mode moves the start to a hard cut within ±1.0 s, else a calm point within ±0.5 s; the end goes to the last frame before a hard cut, else a calm point. A move is reverted if it leaves the clip, overlaps another cut from the same video, or makes the cut shorter than 1.5 s (calm moves are undone first).
- `App.tsx`: runs after `fitSegmentsToTarget` and before sorting. Status "Aligning cut edges to scene changes...", one log line with the count and average shift, `console.debug('[shotBoundary] moves', …)` with every move. Any failure → original cuts (aborts still abort).
- Settings → "Snap cuts to scene changes" (`penguincut_snap_cuts_v1`, **on by default**), i18n in 6 locales.
- `src/eval/snapEval.ts`: 8 deterministic checks on synthetic frames (hard-cut snap, out-of-range ignored, static noise → no moves, calm point, min-length undo, sibling overlap, quick-cut shift, target guard). `npm run verify:highlights` runs them and fails if any check fails.
- Real-decoder check: an ffmpeg H.264 clip with scene changes at 10.4 s and 20.0 s, run through `measureEdgeSignal` in headless Chromium. Both hard cuts were found exactly; the cut [10.0, 19.4] became [10.4, 19.9] in 216 ms. This was not tried on real phone footage (fades, VFR).
