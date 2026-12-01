# HANDOFF

The baton between agents. **Read it after `AGENTS.md`, and rewrite "Current state" before you stop.** Keep it short: facts, active files, verification commands, next steps, and gotchas—not a diary. Detailed history lives in [`docs/changelog/CHANGELOG.md`](docs/changelog/CHANGELOG.md).

---

## Current State

_Last updated: 2026-12-01._

### 1. Workspace Identity & Key Paths
- **App folder:** `PilotPenguin-Highlighters/` *(renamed from `reportist-video/`; npm package name: `pilotpenguin-highlighters`)*.
- **Origin & deviation:** Standalone, self-hosted fork of PenguinCut (`penguincut.com` / Seedtick / [`EoUReDIt/PenguinCut`](https://github.com/EoUReDIt/PenguinCut)). All 652 unrelated monorepo files (`reportist-admin`, `reportist-analyzer`, `reportist-ai-gateway`, `reportist-chat`, `reportist-game`, stock docs) were permanently deleted on 2026-11-29 (cataloged in [`docs/changelog/deleted-files.md`](docs/changelog/deleted-files.md)).
- **Source-of-truth docs (no GitHub Issue/PR access):**
  - Open issues & backlog: [`docs/ISSUES.md`](docs/ISSUES.md) (`ISS-001`–`ISS-007`; open: `ISS-004`, `ISS-005`)
  - Proposals (`0001`–`0015`): [`docs/proposals/README.md`](docs/proposals/README.md)
  - Regression baseline & changelog: [`docs/changelog/BASELINE.md`](docs/changelog/BASELINE.md), [`docs/changelog/CHANGELOG.md`](docs/changelog/CHANGELOG.md)
  - Home-lab & deployment docs: [`README.md`](README.md), [`docs/architecture/coolify.md`](docs/architecture/coolify.md), [`docs/architecture/cloudflare-pages.md`](docs/architecture/cloudflare-pages.md), [`docs/architecture/gpu-acceleration.md`](docs/architecture/gpu-acceleration.md)
- **Home-lab deployment assets:**
  - `docker-compose.yml` — Runs `penguincut` on port `8080` (`PENGUINCUT_PORT`) with `OLLAMA_UPSTREAM` wired to `http://ollama:11434`, plus optional `--profile ollama` (`OLLAMA_ORIGINS=*`).
  - `scripts/precheck.sh` (Linux / WSL1 & WSL2 / Git Bash) & `scripts/precheck.ps1` (Windows PowerShell + optional `-SshHost`) — Beginner-friendly preflight checks for Docker, WSL2 integration, Coolify containers/proxy, ports, disk/RAM, `docker-compose.yml`, build files, registries, and Ollama.

### 2. Verification Commands & Latest Passing Status
Run from repository root:
```bash
npm run typecheck           # tsc -b --noEmit (also aliased as `npm run lint`)
npm run verify:highlights   # 10 fixtures + 113 deterministic checks (all passing)
npm run build               # SEO page generation + tsc -b + vite build
bash -n scripts/precheck.sh # Bash syntax check for precheck script
```
**Last verified (2026-12-01):**
- `npm run typecheck` ✅
- `npm run build` ✅
- `npm run verify:highlights` ✅ (`10 fixtures · violations 0 · mean recall 83.5% · mean |target err| 8.8%`; all check suites green including `music-beat & 4-seed pool: 5/5` and `improvements: 19/19` covering `ISS-001`–`ISS-003`, `ISS-006`, `ISS-007`)
- Dev server on port `3000` (`npm run dev`) ✅

### 3. Completed Work Summary
- **Proposals `0001`–`0012` (merged into `main-forked` via #29):** Local Ollama (`0001`), hosted gateway toggle (`0002`), direct BYOK keys (`0003`), optional analyzer queue (`0004`), highlight eval harness (`0005`), adjustable target video length 30s–3m (`0006`), shot-boundary snapping (`0007`), speech-safe cut edges (`0008`), two-pass adaptive sampling (`0009`), cross-video highlight budgeting (`0010`), gateway secret removal (`0011`), Cloudflare Pages + Access config (`0012`).
- **Studio UX & Creative Controls (2026-11-29):**
  - Export-blocked inline badges/tooltips, reversed Welcome modal (`Start a project` primary), removed Display Child Age, full English localization (`src/i18n/ui/en.ts`), replaced iframe-blocked `window.confirm()` with inline confirmation.
  - **Clipping Prompt** opt-in toggle above AI Auto-Cut (`UploadQueueDock.tsx`, `gatewayClient.ts`, `twoPassSampling.ts`, `subtitleRefineService.ts`).
  - **Music-Assisted Clipping** opt-in toggle with on-device Web Audio 16 kHz onset-flux beat/peak snapping (`musicBeatAnalysis.ts`).
  - **Bounded 4-Seed Variation Pool** (`seedPoolGenerator.ts`, `SeedPoolBar.tsx`) — instant `Regenerate` + slots `1–4` with per-slot manual edit preservation.
  - **Monotonic AI Progress Bar + Live ETA** (`analysisEta.ts`).
- **Home-Lab Tooling & Folder Rename (2026-11-30):**
  - Renamed `reportist-video/` → `PilotPenguin-Highlighters/` (`package-lock.json`, `bun.lock`, `package.json`, `docker-compose.yml`, `precheck.*`, `README.md`, `AGENTS.md` updated).
  - Created root `README.md` (source attribution, fork deviations, precheck, Coolify GUI, `docker-compose.yml`), `docker-compose.yml`, `scripts/precheck.ps1`, and WSL-aware `scripts/precheck.sh`.
- **Issue Tracker & Proposals `0013`–`0015` (2026-11-30):**
  - **`ISS-001` / `0013`:** Fresh titles & captions on back-to-back videos (`src/services/projectTitleState.ts`, `src/App.tsx`). Tracks `lastAiGeneratedTitleRef` + `lastAnalyzedVideoSigRef`, clears stale AI titles on full removal or new runs, resets stale contextual `subtitleTitle` on reused clips when video sets change, and synthesizes fresh titles before `refineSubtitlesWithContext`.
  - **`ISS-002` / `0014`:** Editable **Outro display name** (`outroName` in `src/types/video.ts`, `src/services/introOutroStorage.ts`, `src/components/studio-v2/types.ts`, `IntroOutroInspectorPanel.tsx`, and `resolveOutroDisplayName` across all 6 outro templates in `hyperframesIntroOutroRenderer.ts` — live preview, thumbnails, and MP4 export; legacy `'Reportist'` fallback replaced with `'PilotPenguin'`).
  - **`ISS-003` / `0015`:** Optional same-origin `/ollama/` reverse proxy (`nginx/default.conf.template` using runtime variable `$ollama_upstream` + Docker DNS resolver so nginx never crashes when Ollama is absent; `ENV OLLAMA_UPSTREAM` in `Dockerfile` and `docker-compose.yml`; `SAME_ORIGIN_OLLAMA_BASE_URL = '/ollama'` in `localAiClient.ts`; one-click **Use /ollama proxy** chip + HTTPS mixed-content hint in `AiBackendSettings.tsx`).
- **WebCodecs & 9:16 Alignment Fixes (2026-12-01):**
  - **`ISS-006`:** Fixed `[WebCodecs] VideoEncoder error: Codec reclaimed due to inactivity.` (`src/services/webCodecsResilience.ts`, `src/services/videoStitcherWebCodecs.ts`) by flushing/closing `VideoEncoder` immediately after `STEP C` (before audio decode/mix), creating `AudioEncoder` lazily after `OfflineAudioContext.startRendering()`, auto-recovering mid-stream reclamation up to 3× with keyframes, and releasing encoders/OPFS targets on any error.
  - **`ISS-007`:** Fixed 16:9 → 9:16 video cutoff across live preview and both exporters (`computeFramePlacement` in `src/services/previewCompositorBase.ts`, `videoStitcherWebCodecs.ts`, `videoStitcher.ts`, `PreviewDisplayToggles.tsx`, `CutInspectorPanel.tsx`). Portrait 9:16 now defaults to `blur-fit` (uncropped full video centered over a fast blurred backdrop), with `Blur Fit` / `Fit` / `Fill` toggles and per-cut horizontal crop alignment.

---

## Next Steps for the Next Agent

Follow the no-PR workflow: **`docs/ISSUES.md` → Draft `docs/proposals/NNNN-*.md` → Implement → Verify (`typecheck` + `verify:highlights` + `build`) → Update `ISSUES.md`, proposal, `CHANGELOG.md`, `HANDOFF.md`**.

### Open Backlog (`docs/ISSUES.md`)
1. **`ISS-004` (Medium, Open) — Save & Restore Editing Sessions**
   - **Goal:** Prevent losing manual timeline trims, clipping prompt, music beat settings, overlay options, and 4-seed edits on browser refresh; optionally support `.ppcut.json` export/import.
   - **Starting points:** `PilotPenguin-Highlighters/src/App.tsx` (state: `finalResult`, `currentOverlayOptions`, `currentHighlightMode`, guidance state), `src/components/studio-v2/CenterStudioView.tsx`, `src/services/opfsStorage.ts` (already exists for browser storage — check what it currently persists before adding a new store!).
   - **Next proposal number:** `docs/proposals/0016-session-save-restore.md`.
2. **`ISS-005` / `0008b` (Medium, Open) — Audio Loudness / Excitement Hints to AI Vision Model**
   - **Goal:** Extract a lightweight per-second loudness/energy profile from source videos and pass peak excitement timestamps/summary into the AI vision prompt so audio highlights (laughter, cheers, reactions) boost clip selection even when visually quiet.
   - **Starting points:** `PilotPenguin-Highlighters/src/services/audioCutAnalysis.ts` (already decodes 16 kHz mono audio), `src/services/gatewayClient.ts` (`analyzeVideoHighlights` prompt builder), `src/services/twoPassSampling.ts`.
   - **Next proposal number:** `docs/proposals/0017-audio-loudness-model-hints.md`.

### Owner Manual / Live-Environment Checks Still Pending
- **9:16 framing & WebCodecs export spot-check:** Switch a 16:9 clip to **9:16**, verify **Blur Fit** (default), **Fit**, and **Fill** (plus Cut Inspector horizontal crop slider) in live preview, and export an MP4 to confirm no `Codec reclaimed due to inactivity` error occurs.
- **Local Ollama & Coolify live test:** Run `bash scripts/precheck.sh` (or `.\scripts\precheck.ps1`), deploy via Coolify (Base Directory `/PilotPenguin-Highlighters` or Docker Compose `/docker-compose.yml`), set `OLLAMA_UPSTREAM`, and test Settings → AI Backend → **Use /ollama proxy** → **Find Models** with a vision model (`qwen2.5vl:7b`).
- **Hosted gateway (only if running one):** Rotate the old gateway secret (still in git history prior to `0011`) and set `GATEWAY_ALLOWED_ORIGINS`.

---

## Critical Gotchas

- **Root `package.json` scripts MUST use `npm --prefix PilotPenguin-Highlighters run ...`:** Do **not** switch back to `--workspace=...` — AI Studio's Bun shim (`bun run --filter=...`) fails to match mixed-case workspace folder names (`PilotPenguin-Highlighters`).
- **Keep `PilotPenguin-Highlighters/package-lock.json` in sync:** `Dockerfile` runs `npm ci`. Whenever you change dependencies or package metadata in `PilotPenguin-Highlighters/package.json`, run `npm --prefix PilotPenguin-Highlighters install --package-lock-only`.
- **Keep automation cycles bounded (no infinite loops):** Implement 1–3 issues per turn and stop cleanly with an updated `HANDOFF.md`. An unbounded "repeat until token limit" loop caused a context-compaction stall in an earlier session (see `loopinghandoff.md`).
- **No `window.alert` / `window.confirm` / `window.open`:** Blocked inside AI Studio preview iframes; always use inline UI states or modals.
- **Git branches & deploys:** Default fork branch is `main-forked` (no remote `main`). Pushing upstream `main` auto-deploys Vercel/HF; never push secrets or old gateway keys into docs, commits, or `VITE_*` variables.
- **Nginx `/ollama/` & `/v1/` proxy rules:** Never put a trailing slash on `GATEWAY_UPSTREAM` or `OLLAMA_UPSTREAM`. Keep `proxy_pass $ollama_upstream;` using an nginx variable + `resolver` so containers start cleanly when Ollama is not running.
- **Highlight pipeline invariants:**
  - Pure functions that import `gatewayClient.ts` require `import.meta.env`, so load them via Vite SSR (`createServer` + `ssrLoadModule`) in eval scripts (`scripts/eval-highlights.mjs`).
  - Any new AI transport/provider must go inside `runPrompt()` in `gatewayClient.ts` so both `0009` passes use it.
  - Any post-analysis edge adjustment must run **after** `fitSegmentsToTarget` and preserve `T ± 5%` via `restoreTargetBand()` (`highlightPolicy.ts`).
  - Any segment addition/removal must keep `FinalVideoResult.unusedSegments` and `seedPool` consistent (`handleRemove` / `handleRemoveVideos` in `App.tsx`).
- **WebCodecs encoder lifecycle (`videoStitcherWebCodecs.ts`):** Always flush & close `VideoEncoder` immediately after `STEP C` (before audio decoding/mixing in `STEP D`), and only instantiate `AudioEncoder` after `OfflineAudioContext.startRendering()` completes—leaving either encoder open while idle triggers Chromium's `Codec reclaimed due to inactivity` error.
- **Shared 9:16 framing math (`previewCompositorBase.ts`):** Live preview (`CenterPreviewStage.tsx`), WebCodecs export (`videoStitcherWebCodecs.ts`), MediaRecorder fallback (`videoStitcher.ts`), and `ProStudioView.tsx` all share `computeFramePlacement()` / `drawCompositorCoverFrame()`. Any new overlay option (like `portraitFitMode`) must also be compared in `handleOverlayOptionsChange` in `src/App.tsx`.
- **Config/build side effects:**
  - After editing `PilotPenguin-Highlighters/vercel.json`, run `npm --prefix PilotPenguin-Highlighters run pages:config` so `public/_redirects` and `public/_headers` match (`verify:highlights` enforces this).
  - `npm run build` runs `npm run seo`, which updates generated timestamps in `index.html` and `public/**/index.html` — revert those diffs unless doing SEO work.
  - AI provider mode (`reportist_ai_provider_mode_v1`) is `gateway` | `byok` | `local`. Picking a model in `ModelSelectorModal` switches out of `local` mode. Read BYOK keys via `getStoredUserApiKeyConfig()` (checks `sessionStorage` first), never `localStorage` directly.
