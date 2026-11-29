# 0006 — Adjustable video length (30 s – 3 min)

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` |
| Proposal PR | this PR |
| Implementation PR | — |
| Depends on | 0005 (reference); works better with 0007, 0008 and 0009 |

## Summary

Today each cut is 1.5–4.5 s and each clip contributes at most about 10–12 s. Users want longer edits, with cuts or whole videos between **30 s and 3 min**. This adds a **target length** setting and a `long-form` mode, and makes every cap derive from it.

## Open question (decide before implementing)

"30 s – 3 min" can mean either:

- **(A) Each cut** may be 30 s – 3 min. This is a "scene" or "long-take" edit; few cuts, long segments.
- **(B) The finished video** should be 30 s – 3 min in total. The cuts are made to fit that.

The plan supports both through two settings. The defaults are left to the decision.

## Current caps (all must change together)

| Where | Today |
|---|---|
| Prompt (`analyzeVideoHighlights`) | story 1.5–4.5 s per cut, 1–3 cuts, budget ≤ min(10 s, 35 %); "NEVER longer than 5.0 s"; quick-cut 0.8–1.3 s, ≤ 15 s |
| Validator (`parseAndValidateSegments`) | trims > 5.5 s → 4.0 s (quick-cut > 1.6 → 1.0); `maxAllowedTotal` story `max(3.5, min(12, 0.45·dur))` |
| Fallback cuts | short fixed windows |
| Sampling (`calculateSampleTimestamps`) | 14 or 24 frames, too sparse to find 30–180 s scenes in long clips |
| Intro/outro (`ProStudioView.tsx`) | ≤ 6 s (fine as is) |
| Manual (`SegmentTrimModal`) | already up to the full source duration |

## Implementation plan

1. **Settings.** Add to the studio settings (`StudioV2SettingsModal.tsx`, stored in `highlightModeStorage.ts` or similar):
   - `cutLength: { min: number; max: number }` in seconds, from 1 to 180. Presets: Snappy (1.5–4.5), Medium (5–15), Long (30–180);
   - `targetTotalSec?: number`, from 30 to 180, or "auto".
2. **New mode.** `HighlightMode` gains `'long-form'`, which defaults to the Long preset. `story` and `quick-cut` keep their behavior unless the user changes `cutLength`.
3. **One policy object.** Add `src/services/highlightPolicy.ts` with `getHighlightPolicy(mode, settings, duration)`. It returns:

   `{ minCut, maxCut, maxCuts, minBudget, maxBudget, trimAbove, trimTo, minGap }`

   The prompt, the validator and the fallback all read this object instead of hard-coded numbers. That way the three can never drift apart again, which is what made long cuts impossible.
4. **Prompt.** Generate the interval and budget sentences from the policy. For `long-form`, ask for **scene-level** intervals: "a continuous scene with a beginning, peak and resolution, between {minCut}s and {maxCut}s".
5. **Validator.**
   - Replace the fixed 5.5 s / 4.0 s trim with `trimAbove = maxCut × 1.2` and `trimTo = maxCut`.
   - `maxAllowedTotal` = policy `maxBudget`.
   - Allow a cut to equal the whole clip when the clip is shorter than `minCut`.
6. **Whole-video target (B).** After every video is analyzed, if `targetTotalSec` is set:
   - **Too long:** drop the lowest-scored cuts across all videos.
   - **Too short:** extend each cut symmetrically, up to its source bounds, to cover the gap.

   This connects to 0010.
7. **Sampling.** For `long-form` or long clips, raise the frame budget, or use 0009's two-pass sampling so the model can see scene boundaries.
8. **Fallback.** `smart-local-fallback` uses the policy: for long-form, take evenly spaced windows of `minCut`.

## Files to change

| File | Change |
|---|---|
| `src/types/video.ts` | `HighlightMode` + `'long-form'`; settings types |
| `src/services/highlightPolicy.ts` | **New** single source of truth |
| `src/services/gatewayClient.ts` | Prompt + validator + fallback read the policy |
| `src/services/videoCompressor.ts` | Frame budget per policy |
| `src/components/studio-v2/StudioV2SettingsModal.tsx` + i18n | Presets, sliders, target total |
| `src/App.tsx` | Post-pass for `targetTotalSec` |

## Verification

- `cd reportist-video && npm run typecheck`
- Unit-style check: `getHighlightPolicy('long-form', {min:30,max:180}, 600)` produces no trim below 180 s.
- Manual: a 10-minute clip in Long mode gives cuts ≥ 30 s; with Snappy, the output matches the baseline in `docs/changelog/` (no regression).

## Risks & open questions

- Long cuts make audio matter much more: mid-sentence starts become obvious, so 0008 is strongly recommended.
- Encoding time grows linearly with the output length. That is fine on a desktop GPU; consider a warning on mobile.
- Subtitle refine was designed for one caption per short cut. For long cuts, consider several captions per cut, or speech-to-text later.

## Decision

_Pending: choose A, B, or both, and the default preset._

## Implementation notes

_Pending._
