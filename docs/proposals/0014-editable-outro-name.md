# 0014 — Editable Outro Name & End-Card Branding

| Field | Value |
|---|---|
| Status | Implemented |
| Area | `PilotPenguin-Highlighters` |
| Proposal PR | none (no PR access) — tracked as `ISS-002` in `docs/ISSUES.md` |
| Implementation PR | — |
| Depends on | — |

## Summary

Adds a dedicated editable **Outro Name** field in the Studio Outro Inspector so creators can customize the creator/channel name rendered in all 6 outro motion templates across live preview, template thumbnails, and MP4 export—removing the hardcoded legacy `'Reportist'` fallback.

## Current behavior

- `PilotPenguin-Highlighters/src/services/hyperframesIntroOutroRenderer.ts` renders `options?.channelText` across all 6 outro templates (`modern-endcard`, `minimal-fade`, `curtain-split`, `slide-panel`, `typewriter-credits`, `light-burst`), and `modern-endcard` falls back to `'Reportist'`.
- `PilotPenguin-Highlighters/src/components/studio-v2/IntroOutroInspectorPanel.tsx` only exposes an input for `outroText` ("Closing Message") and has no control to edit the name shown on outro scenes.

## Implementation plan

1. Add `outroName?: string` to `VideoOverlayOptions` in `PilotPenguin-Highlighters/src/types/video.ts`.
2. Persist `outroName` defaults in `PilotPenguin-Highlighters/src/services/introOutroStorage.ts` (`getStoredOutroName`, `setStoredOutroName`, and `StoredIntroOutroDefaults`).
3. Include `outroName` in `createDefaultOverlayOptions()` (`src/components/studio-v2/types.ts`) and `handleOverlayOptionsChange()` equality check (`src/App.tsx`).
4. Add a pure exported helper `resolveOutroDisplayName(options?: VideoOverlayOptions, fallback?: string)` in `src/services/hyperframesIntroOutroRenderer.ts` and update all 6 outro template renderers to use it (falling back from `outroName` → `channelText`, and `'PilotPenguin'` instead of `'Reportist'` when `modern-endcard` needs an initial badge).
5. Add an editable **Outro Name** `<input>` inside `IntroOutroInspectorPanel.tsx` (updating `overlayOptions.outroName`, persisting via `setStoredOutroName`, refreshing `TemplateThumb`, and triggering `holdRepresentative()` for immediate live preview).
6. Add English localization entries in `src/i18n/ui/en.ts`.
7. Add deterministic checks for `resolveOutroDisplayName` in `src/eval/projectImprovementsEval.ts`.

## Files to change

| File | Change |
|---|---|
| `PilotPenguin-Highlighters/src/types/video.ts` | Add `outroName?: string` to `VideoOverlayOptions` |
| `PilotPenguin-Highlighters/src/services/introOutroStorage.ts` | Add `getStoredOutroName` / `setStoredOutroName` persistence |
| `PilotPenguin-Highlighters/src/components/studio-v2/types.ts` | Include `outroName` in `createDefaultOverlayOptions` |
| `PilotPenguin-Highlighters/src/App.tsx` | Include `prev.outroName === newOpts.outroName` in `handleOverlayOptionsChange` |
| `PilotPenguin-Highlighters/src/services/hyperframesIntroOutroRenderer.ts` | Add `resolveOutroDisplayName` and wire all 6 outro templates (preview + MP4 export) |
| `PilotPenguin-Highlighters/src/components/studio-v2/IntroOutroInspectorPanel.tsx` | Render editable Outro Name input and live thumbnail preview |
| `PilotPenguin-Highlighters/src/i18n/ui/en.ts` | Add English translations for Outro Name label/placeholder/hint |

## Verification

- `npm run typecheck`
- `npm run verify:highlights`
- `npm run build`
- Manual check: select Outro on timeline → edit Outro Name → verify live preview updates immediately and persists on reload; verify MP4 export renders the edited name.

## Risks & open questions

- None; backward compatible because empty `outroName` gracefully falls back to `channelText`.

## Decision

Proposed and implemented directly under the no-PR workflow (`docs/proposals/README.md`) per user request (`ISS-002`, 2026-11-30).

## Implementation notes

- Added `outroName?: string` to `VideoOverlayOptions`, persisted defaults in `introOutroStorage.ts`, and included it in `createDefaultOverlayOptions` + `App.tsx` equality checks.
- Added `resolveOutroDisplayName` in `hyperframesIntroOutroRenderer.ts` and updated all 6 outro templates (replacing the legacy `'Reportist'` fallback with `'PilotPenguin'`), powering thumbnails, live preview, and MP4 export.
- Added editable Outro Name input in `IntroOutroInspectorPanel.tsx` + English translations in `src/i18n/ui/en.ts`.
- Verified with `npm run typecheck`, `npm run verify:highlights`, and `npm run build`.
