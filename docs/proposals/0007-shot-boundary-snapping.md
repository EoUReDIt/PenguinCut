# 0007 — Shot-boundary snapping

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` |
| Proposal PR | this PR |
| Implementation PR | — |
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

_Pending._

## Implementation notes

_Pending._
