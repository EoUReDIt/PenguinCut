# HANDOFF

The baton between agents. **Read it after `AGENTS.md`, and rewrite "Current state" before you stop.** Keep it short: facts, branch names and next steps, not a diary. The history goes in `docs/changelog/CHANGELOG.md`.

## Current state

_Last updated: 2026-11-30 (renamed `reportist-video/` → `PilotPenguin-Highlighters/`, added `docker-compose.yml`, WSL precheck & root `README.md`)._

### Workspace Cleanup & Import Completion Changelog (`/delete/` Permanently Removed)

All items unrelated to the **PenguinCut AI video highlight clipper (`reportist-video/`)** were staged in `/delete/`, verified against a full build/eval scan, cataloged in [`docs/changelog/deleted-files.md`](docs/changelog/deleted-files.md) (**652 files** across 13 top-level entries), and permanently removed on 2026-11-29.

#### Completed `reportist-video/` Import Restoration
- Restored **all 153 missing files** from `https://github.com/EoUReDIt/PenguinCut` (`HEAD` `88232690`) that had been cut off alphabetically after `reportist-video/src/components/studio-v2/VideoContextMenu.tsx` by the 1,000-file initial import cap (including `vite.config.ts`, `tsconfig*.json`, `studio.html`, `vercel.json`, `src/main.tsx`, `src/services/*`, `src/hooks/*`, `src/types/*`, `src/i18n/*`, `src/data/*`, `src/eval/*`, `src/components/studio/*`, `src/components/ui/*`).
- All **473 active files** of `reportist-video/` are present and self-contained.
- The only remaining directory in the upstream repo past `reportist-video/` was root `scripts/` (`worktree-finish.ps1`, `worktree-setup.ps1`), which are monorepo PowerShell worktree scripts unrelated to the video editor and were not needed.
- Updated `reportist-video/vite.config.ts` to bind `host: '0.0.0.0'`, `port: 3000`, and `allowedHosts: true` for AI Studio preview hosting.
- Declared direct dependency `"@yusufceng1z/ding": "^0.0.4"` in `reportist-video/package.json` (imported by `src/services/toastService.ts`) so strict workspace isolation resolves it cleanly.
- Verified with zero remaining dependencies on removed items: `npm run typecheck`, `npm run build`, `npm run verify:highlights`, `npm run verify:frame-drop`, and `npm run verify:preview-fallback` all pass.

#### Completed Studio UX & Localization Repairs
- **Export-blocked guidance**: Added state-specific inline status badge and tooltip wrapper on the disabled Export MP4 button (`no-videos`, `needs-analysis`, `analyzing`, `removing-clip`, `exporting`).
- **AI unique titles & captions**: Fixed AI title synchronization to Studio overlays, added cross-clip unique title synthesis during analysis (`generateUniqueProjectTitle`), and added one-click `AI Title` / `AI Captions` regenerate controls in the preview display bar, intro inspector, and cut inspector.
- **Welcome modal reversed**: Made `Start a project` Option 1 (primary, closes directly into the empty Studio) and `Start a sample` Option 2 (secondary, starts the guided sample tour).
- **Removed Display Child Age**: Removed the Display Child Age toggle, birth-date input, and age-formatting behavior from Settings and active overlay date formatting while keeping recording dates intact.
- **Complete English localization**: Translated all 16 snowfield animal names, personas, companion chatter, topics, HUD buttons, toast ARIA labels, and all English UI dictionary entries in `src/i18n/ui/en.ts` (0 missing keys).
- **Build-scan fixes**: Replaced iframe-blocked `window.confirm()` on New Project reset with inline confirmation in `StudioV2SettingsModal`, and fixed stale `clippingPrompt`/`promptEnabled` hook dependencies in `handleRegenerateTitle` and `handleRegenerateCaptions`.

#### Completed Guided Prompting, Music-Assisted Clipping & 4-Seed Variation Pool
- **Clipping Prompt toggle (`UploadQueueDock`, `gatewayClient`, `twoPassSampling`, `subtitleRefineService`)**: Added an opt-in toggle (OFF by default) directly above the AI Auto-Cut button to enter up to 300 characters of clipping direction that steers two-pass region scans, frame highlight selection, and AI title/caption refinement, and unlocks `Re-run AI Auto-Cut` whenever settings change.
- **Music-Assisted Clipping toggle (`musicBeatAnalysis.ts`, `UploadQueueDock`, `CenterStudioView`, `App.tsx`)**: Added an opt-in toggle (OFF by default) directly above AI Auto-Cut to attach a music file (auto-synced to Studio BGM), run on-device Web Audio 16 kHz onset-flux beat & energy-peak detection, and snap cut transitions onto beats/peaks while preserving target duration guardrails (±5%).
- **Bounded 4-Seed Variation Pool (`seedPoolGenerator.ts`, `SeedPoolBar.tsx`, `CenterStudioView`, `App.tsx`)**: Generates up to 4 distinct, deduplicated editorial cuts instantaneously from the analyzed clip pool (Balanced Story, High-Energy Rhythm, Alternate Takes, Hook-First Montage), exposed above the timeline via a `Regenerate` button + clickable seed slots `1–4` with plain-language rationales and per-slot preservation of manual edits.
- **Automated Verification (`src/eval/seedAndMusicEval.ts`)**: Added deterministic unit checks to `npm run verify:highlights` covering synthetic 120 BPM beat/peak detection, bounded beat snapping, 4-seed deduplication, and single-clip honest pool collapse.
- **AI Analysis Progress Bar with Live ETA (`analysisEta.ts`, `App.tsx`, `CenterStudioView.tsx`, `UploadQueueDock.tsx`, `studioV2.css`)**: Added monotonic 0–100% progress scaling across worker (0–86%) and post-processing (86–100%) phases, smooth remaining-time estimation (`computeInitialAnalysisPriorSec` + `estimateAnalysisRemainingSec` + 500ms post-processing ticker), and tabular percentage + countdown progress bars above the preview stage and in the left upload dock.

#### Permanently Removed (Full 652-File List in `docs/changelog/deleted-files.md`)
- `reportist-admin/` (204 files) — Next.js stock research / 13-guru web app.
- `reportist-analyzer/` (136 files) — Python FastAPI stock screener & optional analysis queue.
- `.agents/` (123 files) — Monorepo coding-agent skills and eval harnesses.
- `reportist-ai-gateway/` (59 files) — Optional Bun + Elysia hosted AI gateway proxy.
- `reportist-chat/` (43 files) — Vite stock chat web app.
- `reportist-game/` (40 files) — Vite stock game/quiz web app.
- `docs/` (39 files) — Unrelated stock contract, domain, migration, and safety docs.
- `.github/` (3 files) — Monorepo Vercel / Hugging Face CI/CD workflows.
- `.githooks/` (1 file) — Monorepo pre-commit hook.
- `reportist-logo-120x120.png`, `reportist-logo-circle-120x120.png`, `reportist-logo-fill-120x120.png` (3 files) — Root Reportist stock-app logos.
- `reportist-video-bun.lock` (1 file) — Unused Bun lockfile.

#### Preserved & Active Structure for `PilotPenguin-Highlighters` (renamed from `reportist-video`)
- `PilotPenguin-Highlighters/` — Complete AI video highlight clipper app (landing pages + Studio + highlight pipeline + eval harness; package name `pilotpenguin-highlighters`).
- `brand-assets/` — PenguinCut avatar assets referenced by `PilotPenguin-Highlighters/docs/launch/README.md` and `PilotPenguin-Highlighters/docs/youtube-upload-kit.md`.
- `docs/changelog/` — Includes `docs/changelog/eval/highlights-results.json` written by `PilotPenguin-Highlighters/scripts/eval-highlights.mjs`, plus `BASELINE.md` and `CHANGELOG.md`.
- `docs/proposals/` — PenguinCut proposals `0001`–`0012`.
- `docs/architecture/` — `cloudflare-pages.md`, `coolify.md`, `deployment.md`, `gpu-acceleration.md` (cover `PilotPenguin-Highlighters` deployment, endpoints, and hardware notes).
- `docs/rules/` & `docs/README.md` — Repo conventions (`coding-standards.md`, `git-convention.md`, `lint-config.md`).
- `README.md`, `HANDOFF.md`, `AGENTS.md`, `.env.example`, `.gitignore`, `.gitattributes` — Root docs (original source attribution, deviations, precheck, Coolify & Docker Compose guides) & config.
- `docker-compose.yml` — Home-lab Docker Compose stack for PenguinCut (`penguincut`) with optional `ollama` profile (`OLLAMA_ORIGINS=*`).
- `scripts/precheck.ps1`, `scripts/precheck.sh` — Beginner-friendly PowerShell & Bash/WSL home-lab preflight checks (WSL1/2, Coolify, Docker, proxy, ports, disk/RAM, `docker-compose.yml`, build files, registries, and optional Ollama).
- `package.json` — Root npm workspace wrapper pointed at `PilotPenguin-Highlighters` (`--host 0.0.0.0 --port 3000`).

---

### Previous Monorepo History (Done)
- English translation of the docs and a Coolify deployment guide: PR #1 (`claude/bold-ptolemy-nnkv97`), merged into `main-forked` after the stack (4 doc conflicts resolved by keeping the stack's content, in English).
- Proposal workflow and index: PR #2 (`claude/proposal-workflow`).
- Proposals 0001–0012 opened as docs-only PRs #3–#14 (one branch each, `claude/proposal-*`). See `docs/proposals/README.md`.
- Baseline and changelog: PR #15 (`claude/changelog-baseline`). Merge it together with #2.

- `claude/docs-integration`: `main` merged with #2, #15 and #3–#14, so the docs are in one place. Implementation branches stack on it.
- **0006 implemented**: PR #17 on `claude/impl-0006-video-length`. Owner decision: the *whole video* is 30 s – 3 min, default 60 s, "Auto" = old behavior. See the 0006 doc's implementation notes.
- **0005 eval harness implemented**: [#18](https://github.com/EoUReDIt/PenguinCut/pull/18) on `claude/impl-0005-eval-harness`, stacked on 0006. `npm run verify:highlights` is now part of `reportist-video` verification; run it after any change to the validator, policy or fallback.
- **0002 hosted gateway toggle implemented**: [#19](https://github.com/EoUReDIt/PenguinCut/pull/19) on `claude/impl-0002-gateway-toggle`, stacked on 0005. All endpoint reads go through `reportist-video/src/services/endpointConfig.ts`; new gateway call sites must use `getGatewayUrl()`/`assertHostedGatewayEnabled()`, not env vars.
- **0001 local Ollama implemented**: [#20](https://github.com/EoUReDIt/PenguinCut/pull/20) on `claude/impl-0001-ollama`, stacked on 0002. Provider mode `local` (`localAiClient.ts`); local routing runs before the hosted assert, so it works with hosting off. Not tested against a real Ollama.
- **0003 direct API keys implemented**: [#21](https://github.com/EoUReDIt/PenguinCut/pull/21) on `claude/impl-0003-direct-keys`, stacked on 0001. `directProviderClient.ts`; the direct block runs before the hosted assert in `gatewayClient` (like local mode). Not tested against real providers (CORS unverified).

- **0007 shot-boundary snapping implemented**: [#22](https://github.com/EoUReDIt/PenguinCut/pull/22) on `claude/impl-0007-shot-snapping`, stacked on 0003. `shotBoundary.ts` runs after `fitSegmentsToTarget` in `App.tsx`; snap checks live in `src/eval/snapEval.ts` and run with `verify:highlights`.
- **0008 audio-aware cuts implemented** (speech-safe edges only): [#23](https://github.com/EoUReDIt/PenguinCut/pull/23) on `claude/impl-0008-audio-cuts`, stacked on 0007. `audioCutAnalysis.ts` runs after the 0007 snap; checks in `src/eval/speechEval.ts`. Beat sync + loudness-to-model are deferred (listed as 0008b in the CHANGELOG Proposed table).
- **0009 two-pass sampling implemented**: [#24](https://github.com/EoUReDIt/PenguinCut/pull/24) on `claude/impl-0009-two-pass`, stacked on 0008. Pure helpers in `twoPassSampling.ts`; `gatewayClient.analyzeVideoHighlights` runs the scan through the shared `runPrompt()` transport. Checks in `src/eval/twoPassEval.ts` (they stub `fetch` with a dummy direct key). Not tested against a live model.

- **0010 cross-video selection implemented**: [#25](https://github.com/EoUReDIt/PenguinCut/pull/25) on `claude/impl-0010-cross-video`, stacked on 0009. `highlightSelection.ts` (`selectGlobal` runs before `fitSegmentsToTarget` in `App.tsx`); unused cuts live in `FinalVideoResult.unusedSegments`, not on the timeline. Checks in `src/eval/selectionEval.ts`. Not tested against a live model.

- **0011 gateway secret removal implemented**: [#26](https://github.com/EoUReDIt/PenguinCut/pull/26) on `claude/impl-0011-secrets`, stacked on 0010.
  - Clients send `Authorization` only via `gatewayAuthHeaders()`; there are no default secrets.
  - The gateway auth hook is now scoped. It had never run before, so **the gateway's auth is new behavior: deploy it with `GATEWAY_ALLOWED_ORIGINS` set, or browsers get 401.**
  - The owner must rotate the old secret.

- **0004 analyzer queue implemented** (options B + A-guards): [#27](https://github.com/EoUReDIt/PenguinCut/pull/27) on `claude/impl-0004-analyzer`, stacked on 0011.
  - The video queue is off unless `VITE_ANALYZER_QUEUE_URL` is set.
  - The analyzer's `/api/queue/*` needs `QUEUE_SECRET` or an Origin in `QUEUE_ALLOWED_ORIGINS` (fail-closed). `redis/exec` is off.

- **0012 Cloudflare Pages implemented** (config and docs only): [#28](https://github.com/EoUReDIt/PenguinCut/pull/28) on `claude/impl-0012-cloudflare`, stacked on 0004.
  - `public/_redirects`/`_headers` are generated from `vercel.json`.
  - `functions/v1/[[path]].ts` proxies to `GATEWAY_URL`.
  - The guide is `docs/architecture/cloudflare-pages.md`. The owner must do the dashboard and Access steps.

### In progress / next
- **Merged (2026-11-29):** [#29](https://github.com/EoUReDIt/PenguinCut/pull/29) merged the whole stack (#16 docs integration → #17 … #28, proposals 0001–0012) into the fork's default branch `main-forked` as merge commit `1ad8e43`. #16–#28 are closed as superseded.
- No open PRs. #2 (workflow) and #15 (baseline/changelog) were closed on 2026-11-29: they were already in `main-forked` through `claude/docs-integration` (#29).
- Left over:
  - 0008b (loudness-to-model hint; beat sync is now implemented via Music-Assisted Clipping);
  - owner actions: rotate the old gateway secret; set `GATEWAY_ALLOWED_ORIGINS` and deploy the gateway before the front-ends; `QUEUE_ALLOWED_ORIGINS` if keeping a Space; the Cloudflare dashboard steps;
  - live tests: live app testing done; still pending: local Ollama and home-lab / cloud deployment checks (Coolify, Vercel, Cloudflare).
- New work branches off `main-forked` (not the stack branches, which are done).

### Gotchas
- Pushing or merging to `main` **auto-deploys** (Vercel + Hugging Face). Leave work on branches.
- This fork's default branch is `main-forked`; there is no remote `main` (`git fetch origin main` fails). The owner says nothing (Vercel/HF) is linked to the fork. Direct pushes to `main-forked` are blocked by a ruleset, so changes land through a PR; its "approval from someone other than the last pusher" requirement was relaxed by the owner on 2026-11-29.
- The video app calls the **upstream owner's** gateway (the `vercel.json` `/v1` rewrite) and HF Space by default (see 0002).
- The old gateway secret is still in git history (removed from the code in 0011). Never copy secret values into docs, commits or PRs.
- Pure functions in `PilotPenguin-Highlighters` that import `gatewayClient.ts` need `import.meta.env`, so plain `node` can't run them. Load them through Vite SSR (`createServer` + `ssrLoadModule`); 0005's harness does this.
- AI provider mode (`reportist_ai_provider_mode_v1`) is `gateway` | `byok` | `local`. `ModelSelectorModal` sets `gateway`/`byok`, so picking a model there leaves local mode.
- `gatewayClient.ts`: any new transport (provider, queue change) goes inside `runPrompt()` so both 0009 passes use it.
- Anything new that adds or removes segments after analysis must also keep `FinalVideoResult.unusedSegments` consistent (see `handleRemove` in `App.tsx`).
- After editing `PilotPenguin-Highlighters/vercel.json`, run `npm run pages:config` and commit `public/_redirects` and `public/_headers` (`verify:highlights` checks that they match).
- `npm run build` in `PilotPenguin-Highlighters` reruns the SEO generator, which rewrites dates in `index.html` and `public/**/index.html`. Revert those unless the task is SEO.
- `PilotPenguin-Highlighters` verification: `npm run typecheck && npm run verify:highlights`. The harness covers only the deterministic code; still check model behavior manually against `docs/changelog/BASELINE.md` §4.
- Anything that changes cut edges after analysis must run **after** `fitSegmentsToTarget` (or the fit undoes it) and must keep the total within `T ± 5 %`; use `restoreTargetBand()` from `highlightPolicy.ts` (0007 and 0008 do).
- BYOK `transport` missing means **gateway** (legacy configs); only new saves default to `direct`. Read keys via `getStoredUserApiKeyConfig()` (it checks sessionStorage first), never localStorage directly.
