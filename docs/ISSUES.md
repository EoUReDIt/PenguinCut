# Open Issues & Improvement Tracker

Because agents operate without GitHub Issues/PR write access, this file serves as the single source of truth for bugs, UX gaps, and improvement ideas in **PilotPenguin-Highlighters** (renamed from `reportist-video`).

Workflow: **Open Issue (`docs/ISSUES.md`) → Proposal (`docs/proposals/NNNN-*.md`) → Implementation → Verification → Update Issue, Proposal, `CHANGELOG.md`, and `HANDOFF.md`**.

---

## Summary Table

| ID | Type | Title | Priority | Status | Proposal |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ISS-001` | Bug | Stale AI title & captions reused across back-to-back video analyses | High | Implemented | [0013](proposals/0013-reset-stale-title-captions.md) |
| `ISS-002` | Feature | Add editable Outro Name / creator branding field in Studio & MP4 export | High | Implemented | [0014](proposals/0014-editable-outro-name.md) |
| `ISS-003` | Improvement | Optional same-origin `/ollama` reverse proxy for HTTPS Coolify self-hosting | High | Implemented | [0015](proposals/0015-ollama-same-origin-proxy.md) |
| `ISS-004` | Improvement | Save & restore editing sessions (local persistence / project JSON import-export) | Medium | Open | — |
| `ISS-005` | Improvement | Audio loudness / excitement hints passed to AI vision model (`0008b`) | Medium | Open | [0008](proposals/0008-audio-aware-cuts.md) |
| `ISS-006` | Bug | WebCodecs `VideoEncoder error: Codec reclaimed due to inactivity` during MP4 export | High | Implemented | — |
| `ISS-007` | Bug | 16:9 videos cut off when switched to 9:16 portrait mode (preview & export) | High | Implemented | — |

---

## Issue Details

### `ISS-001` — Stale AI title & captions reused across back-to-back video analyses
- **Type:** Bug
- **Severity:** High
- **Reported:** 2026-11-30 (carried over from `loopinghandoff.md`)
- **Symptoms:**
  1. Analyzing Video A automatically populates `currentOverlayOptions.titleText` with Video A's AI title.
  2. When the user removes Video A or uploads Video B and runs AI Auto-Cut again, `isDefaultOrEmptyTitle` sees Video A's non-generic title and skips both `generateUniqueProjectTitle` and syncing the new title.
  3. Contextual subtitle refinement (`refineSubtitlesWithContext`) runs before fresh project title generation, and reused/stale `subtitleTitle` values can persist across changed clip sets.
  4. Removing all videos via `handleRemoveVideos` clears `finalResult` but leaves the previous AI-generated `titleText` stuck on screen.
- **Proposal:** [`docs/proposals/0013-reset-stale-title-captions.md`](proposals/0013-reset-stale-title-captions.md)

### `ISS-002` — Editable Outro Name / creator branding field in Studio & MP4 export
- **Type:** Feature / UX Gap
- **Severity:** High
- **Reported:** 2026-11-30 (carried over from `loopinghandoff.md`)
- **Symptoms:**
  - All 6 outro motion templates in `hyperframesIntroOutroRenderer.ts` render `options.channelText` as the end-card name (with `modern-endcard` falling back to legacy `'Reportist'`), but `IntroOutroInspectorPanel.tsx` only exposes `outroText` ("Closing Message") and provides no input to edit the name shown in outro scenes.
- **Proposal:** [`docs/proposals/0014-editable-outro-name.md`](proposals/0014-editable-outro-name.md)

### `ISS-003` — Optional same-origin `/ollama` reverse proxy for HTTPS Coolify self-hosting
- **Type:** Improvement (Self-Hosting / Home-Lab)
- **Severity:** High
- **Reported:** 2026-11-30
- **Symptoms:**
  - When PenguinCut is deployed in Coolify behind HTTPS (`https://studio.example.com`), browsers block direct `fetch()` calls to `http://<lan-ip>:11434` due to mixed-content rules even when `OLLAMA_ORIGINS=*` is set.
  - Adding an optional `/ollama/*` reverse proxy in `nginx/default.conf.template` (using Docker runtime DNS resolution so nginx never crashes when Ollama is absent) + a one-click `Use /ollama proxy` option in `AiBackendSettings.tsx` eliminates CORS and HTTPS mixed-content blockers.
- **Proposal:** [`docs/proposals/0015-ollama-same-origin-proxy.md`](proposals/0015-ollama-same-origin-proxy.md)

### `ISS-004` — Save & restore editing sessions (project JSON export/import & persistence)
- **Type:** Improvement
- **Severity:** Medium
- **Reported:** 2026-11-30
- **Notes:** Refreshing the browser tab currently discards manual timeline trims, custom clipping prompts, music beat maps, and seed pool adjustments.

### `ISS-005` — Audio loudness / excitement hints passed to AI vision model (`0008b`)
- **Type:** Improvement
- **Severity:** Medium
- **Reported:** 2026-11-29 (deferred from Proposal `0008`)
- **Notes:** Pass a lightweight per-second loudness/excitement summary (cheers, laughter, reactions) into the vision prompt so the AI catches high-energy audio moments that look visually quiet.

### `ISS-006` — WebCodecs `VideoEncoder error: Codec reclaimed due to inactivity` during MP4 export
- **Type:** Bug
- **Severity:** High
- **Reported:** 2026-12-01
- **Root cause & fix:** `videoEncoder` stayed open and idle during the entire `STEP D` audio decode/mix/render phase (10–40s), and `audioEncoder` stayed open during the entire video encoding phase (`STEP A–C`), causing Chromium to reclaim the idle hardware codec. Fixed in `videoStitcherWebCodecs.ts` + `webCodecsResilience.ts`: flush & close `videoEncoder` immediately after `STEP C`, lazily instantiate/configure `audioEncoder` only after `OfflineAudioContext.startRendering()` finishes, add automatic mid-stream `VideoEncoder` recovery (up to 3x with keyframe sync), and ensure failed exports always release encoders and OPFS targets.

### `ISS-007` — 16:9 videos cut off when switched to 9:16 portrait mode (preview & export)
- **Type:** Bug
- **Severity:** High
- **Reported:** 2026-11-30
- **Root cause & fix:** `drawCompositorCoverFrame()` unconditionally center-cropped 16:9 sources (`Math.max` cover scale), slicing off ~68% of the frame width in both live preview and MP4 export. Fixed in `previewCompositorBase.ts`, `videoStitcherWebCodecs.ts`, `videoStitcher.ts`, `PreviewDisplayToggles.tsx`, and `CutInspectorPanel.tsx`: 9:16 portrait mode now defaults to `blur-fit` (entire 16:9 video centered with zero cutoff over a fast cross-browser blurred backdrop), with one-click switching between `Blur Fit`, `Fit` (black bars), and `Fill` (cover crop + per-cut horizontal crop alignment slider).
