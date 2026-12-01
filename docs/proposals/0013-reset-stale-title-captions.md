# 0013 — Reset Stale AI Titles & Captions on Back-to-Back Analyses

| Field | Value |
|---|---|
| Status | Implemented |
| Area | `PilotPenguin-Highlighters` |
| Proposal PR | none (no PR access) — tracked as `ISS-001` in `docs/ISSUES.md` |
| Implementation PR | — |
| Depends on | — |

## Summary

Fixes a state-leak bug where analyzing a second video (or replacing videos back-to-back) keeps the previous video's AI-generated project title and risks stale caption context. Tracks whether the active title was AI-generated vs. user-typed so back-to-back analyses always generate fresh titles and captions for new footage while preserving intentional user edits.

## Current behavior

- In `PilotPenguin-Highlighters/src/App.tsx` (`handleStartProcessing`), after Video A finishes analyzing, `aiDiscoveredTitle` is written into `currentOverlayOptions.titleText`.
- On a subsequent analysis (Video B), `isDefaultOrEmptyTitle` only checks whether `overlayOpts.titleText` is empty, default, or generic. Because Video A's AI title is non-generic, `isDefaultOrEmptyTitle` evaluates to `false`, skipping both `generateUniqueProjectTitle` and `setCurrentOverlayOptions`.
- In `handleRemoveVideos`, deleting all analyzed videos clears `finalResult` (`null`), but leaves `currentOverlayOptions.titleText` populated with the deleted video's title.
- `refineSubtitlesWithContext` runs before `generateUniqueProjectTitle`, passing an empty or stale `videoTitle` instead of the newly generated title for the current batch.

## Implementation plan

1. Add a pure helper module `PilotPenguin-Highlighters/src/services/projectTitleState.ts` containing `shouldReplaceProjectTitle()` and `computeVideoSetSignature()` so title-replacement rules are deterministic and unit-tested.
2. In `PilotPenguin-Highlighters/src/App.tsx`:
   - Track `lastAiGeneratedTitleRef` (the most recent AI-assigned title) and `lastAnalyzedVideoIdsRef` (the video IDs of the last completed analysis).
   - When `handleRemoveVideos` empties all remaining segments/videos, clear `currentOverlayOptions.titleText` if it matches the last AI-generated title (preserving user-typed titles only when videos remain, or resetting on full empty).
   - At analysis start, detect whether the video set changed or the title was AI-generated (`shouldReplaceProjectTitle`), and clear stale AI-generated `titleText` before running title synthesis and subtitle refinement.
   - Generate/finalize `aiDiscoveredTitle` **before** calling `refineSubtitlesWithContext` so captions always receive the fresh project title for the current footage.
   - When the user clicks manual AI Title Regeneration in `CenterStudioView.tsx`, notify `App.tsx` (or update `lastAiGeneratedTitleRef`) so regenerated AI titles are also tracked as AI-authored rather than permanently locking future videos.
3. Add deterministic checks in `PilotPenguin-Highlighters/src/eval/projectImprovementsEval.ts` wired into `scripts/eval-highlights.mjs`.

## Files to change

| File | Change |
|---|---|
| `PilotPenguin-Highlighters/src/services/projectTitleState.ts` | New pure helper for title-replacement & video-set signature logic |
| `PilotPenguin-Highlighters/src/App.tsx` | Track last AI title & video set; clear stale AI title on full removal or back-to-back analysis; order fresh title generation before contextual subtitle refinement |
| `PilotPenguin-Highlighters/src/eval/projectImprovementsEval.ts` | Deterministic unit checks for `ISS-001`, `ISS-002`, and `ISS-003` |
| `PilotPenguin-Highlighters/scripts/eval-highlights.mjs` | Run `runProjectImprovementsChecks()` during `npm run verify:highlights` |

## Verification

- `npm run typecheck`
- `npm run verify:highlights`
- `npm run build`
- Manual check: analyze Video A → confirm unique title/captions → remove Video A, add Video B → re-run AI Auto-Cut → confirm Video B gets a fresh title/captions; type a manual custom title → re-run on same clip → confirm manual title is preserved.

## Risks & open questions

- If a user deliberately types a custom title before analyzing a completely new video, preserving manual titles when the user edited the field while replacing AI-authored titles matches standard editor expectations.

## Decision

Proposed and implemented directly under the no-PR workflow (`docs/proposals/README.md`) per user request (`ISS-001`, 2026-11-30).

## Implementation notes

- Added `PilotPenguin-Highlighters/src/services/projectTitleState.ts` (`shouldReplaceProjectTitle`, `computeVideoSetSignature`).
- Updated `PilotPenguin-Highlighters/src/App.tsx` to track `lastAiGeneratedTitleRef` and `lastAnalyzedVideoSigRef`, clear stale AI titles when all videos are removed or a new analysis starts, reset stale contextual `subtitleTitle` on reused clips when the video set changes, and synthesize fresh project titles before `refineSubtitlesWithContext`.
- Verified with `npm run typecheck`, `npm run verify:highlights` (10/10 improvement checks + 10/10 fixtures), and `npm run build`.
