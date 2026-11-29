# 0010 — Cross-video highlight budget

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` |
| Proposal PR | this PR |
| Implementation PR | — |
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

_Pending._

## Implementation notes

_Pending._
