# 0010 — Cross-video highlight budget

| Field | Value |
|---|---|
| Status | Implemented |
| Area | `reportist-video` |
| Proposal PR | [#12](https://github.com/EoUReDIt/PenguinCut/pull/12) |
| Implementation PR | [#25](https://github.com/EoUReDIt/PenguinCut/pull/25) |
| Depends on | 0006 (target total) |

## Summary

Choose highlights across **all** clips in a project instead of giving every clip its own fixed share. Great clips get more screen time, dull clips get less or none, and the total meets the user's target length.

## Current behavior

The `App.tsx` loop analyzes clips one at a time. Each gets 1–3 cuts under its own `maxAllowedTotal`. A 2-minute highlight-rich clip and a 5 s accidental recording are budgeted independently, so the accidental one still gets a cut.

## Implementation plan

1. **Scores.**
   - Extend the prompt to return a `score` (0–1) per segment and a `clipInterest` (0–1) per clip. Store them on `HighlightSegment` (optional fields; old responses default to 0.5).
   - Ask the model for a few *extra* candidates beyond the final count. This gives the global step something to choose from.
2. **Global selection.** After all clips are analyzed, run `selectGlobal(segmentsByClip, targetTotalSec, policy)`:
   1. guarantee one cut per clip where `clipInterest ≥ threshold` (keeps the story continuous);
   2. fill the remaining budget greedily by `score / duration`, capped per clip;
   3. keep chronological order.
3. **UI.**
   - Mark dropped candidates as "not used" in the timeline, so the user can re-add them with one click.
   - Add a "Balance clips evenly" toggle for users who want today's behavior.
4. **Fallback clips** (`smart-local-fallback`) get score 0.3, so real AI picks win.

## Files to change

| File | Change |
|---|---|
| `src/types/video.ts` | `score?`, `clipInterest?`, `unused?` |
| `src/services/gatewayClient.ts` | Prompt + parser fields |
| `src/services/highlightSelection.ts` | **New** `selectGlobal` |
| `src/App.tsx`, timeline components | Apply the selection, show unused candidates |

## Verification

- `cd reportist-video && npm run typecheck`
- Manual: one strong clip + one dull clip with a 60 s target → most of the time goes to the strong clip. With "Balance evenly" on, the output matches the baseline.

## Risks & open questions

- Free models' scores may be noisy. Validate with the 0005 harness before making this the default.

## Decision

Accepted by the owner in chat on 2026-11-29 ("cycle through the PRs"). Plan steps 1–4 are done, with these changes:

- **Only with a target length and ≥ 2 clips.** "Auto" (no target) and single-clip projects keep the old per-clip behavior; there is no shared budget to split.
- **On by default, with "Balance clips evenly" to turn it off.** The risk note asked to validate with the 0005 harness first; the harness covers the deterministic selection, but **not live model scores**. When every score is the default 0.5 the fill spreads time by how full each clip is, which is close to the old proportional split, so noisy or missing scores degrade towards today's behavior rather than away from it.
- **Extra candidates come from a bigger per-clip budget, not a new prompt count.** Each clip is analyzed with its 0006 budget × 1.5 (never above the clip cap), so the existing count/length machinery asks for more cuts. The prompt's interval rules are unchanged.
- **Fill order is score, then clip interest, then the least-filled clip**, not `score / duration`: cut lengths are already bounded by the story policy, and dividing by duration favored very short cuts.
- **Per-clip cap:** one clip can take at most 70 % of the target when two or more clips are guaranteed a cut (and never more than its own clip cap).
- **No `unused?` flag on segments.** Unused candidates are a separate `FinalVideoResult.unusedSegments` list, shown in a collapsible strip above the timeline. Clicking one puts it back in time order among that clip's cuts. This keeps every renderer and exporter unchanged (they never see unused cuts).
- Interest threshold 0.35; if no clip reaches it, the most interesting clip still gets one cut.

## Implementation notes

- `src/services/highlightSelection.ts` (new, pure functions):
  - `shouldUseGlobalSelection(target, clipCount, balance)`, `candidateBudget(budget, duration, mode)`;
  - `selectGlobal(candidates, durations, target, {mode})`: target capped by total footage, ±5 % band; step 1 guarantees each clip with `clipInterest ≥ 0.35` its best-scoring cut; step 2 fills greedily within the band and the per-clip cap; returns `selected` (original order), `unused`, seconds per clip and dropped clips;
  - `reinsertCandidate(segments, candidate)`: after the last earlier cut of the same clip, else before its first cut, else at the end; `null` on overlap;
  - "Balance clips evenly" setting `penguincut_balance_clips_v1` (**off by default**, so cross-video selection is on).
- `highlightPolicy.ts`: exported `clipCapSec()` (the per-clip cap the 0006 allocation already used).
- `types/video.ts`: `HighlightSegment.score?`, `clipInterest?`; `FinalVideoResult.unusedSegments?`.
- `gatewayClient.ts`: both prompts ask for `clipInterest` (whole clip) and a `score` per segment, using the full range. The parser clamps both to 0–1; a missing score is 0.5; the three fallback paths set 0.3; `clipInterest` is copied onto every segment of the clip.
- `App.tsx`: uses `candidateBudget` for the analysis budget (so the analysis cache still matches), runs `selectGlobal` **before** `fitSegmentsToTarget` (which still enforces ±5 %, followed by 0007/0008), logs "🎯 Picked cuts across all clips: N of M candidates (K clips left out)", and drops a removed clip's unused candidates.
- `UnusedCandidatesStrip.tsx` (new) in `CenterStudioView.tsx`; styles in `studioV2.css`; settings toggle in `StudioV2SettingsModal.tsx`; i18n in 6 locales.
- `src/eval/selectionEval.ts`: 26 checks, run by `npm run verify:highlights`: strong vs dull clip, below-threshold clip dropped, equal scores spread evenly, 70 % share cap, fallback cuts lose to AI picks but keep their guaranteed cut, order preserved, threshold fallback, reinsert placement and overlap refusal, candidate budget headroom and cap, the on/off gating, and the parser's score / clipInterest defaults and clamping.
- **Not tested against a live model**, so the real spread of model scores is unknown. If they turn out noisy, raise `INTEREST_THRESHOLD` or switch the default to "Balance clips evenly".
