# CHANGELOG

Every change to app behavior or to the agent workflow gets an entry here (step 6 of the workflow in [`docs/proposals/README.md`](../proposals/README.md)). The reference behavior is in [`BASELINE.md`](BASELINE.md).

## Entry format

```markdown
### YYYY-MM-DD: <short title>
- **Proposal:** NNNN (or "none")   **PR / branch:** #N or `branch-name`
- **Service(s):** reportist-video, …
- **What changed:** …
- **Baseline changed:** no | yes: <which section of BASELINE.md, old → new>
- **Verification:** commands run + result; manual checklist items checked
```

If `Baseline changed: no` but a BASELINE check fails, that's a regression.

---

## Unreleased

### 2026-12-01: WebCodecs codec-reclamation resilience & 9:16 portrait video alignment
- **Tracked in:** `docs/ISSUES.md` (`ISS-006`, `ISS-007`)   **PR / branch:** local workspace
- **Service(s):** PilotPenguin-Highlighters
- **What changed:**
  - **WebCodecs (`ISS-006`):** Added `src/services/webCodecsResilience.ts` and updated `src/services/videoStitcherWebCodecs.ts` to flush/close `VideoEncoder` immediately after video frame encoding (`STEP C`) before audio decoding/mixing (`STEP D`), lazily create/configure `AudioEncoder` only after `OfflineAudioContext.startRendering()` completes, auto-recover from mid-stream `Codec reclaimed due to inactivity` errors (up to 3x with keyframe sync), and release codecs/OPFS targets on any export failure.
  - **9:16 Alignment (`ISS-007`):** Added `PortraitFitMode` (`'blur-fit' | 'contain' | 'cover'`) and shared `computeFramePlacement()` in `src/services/previewCompositorBase.ts`. Portrait 9:16 now defaults to `'blur-fit'` (100% of 16:9 footage visible centered over a fast cross-browser blurred backdrop with zero cutoff) across live preview, WebCodecs export, and MediaRecorder export. Added global **9:16 Fit** chips (`Blur Fit` / `Fit` / `Fill`) in `PreviewDisplayToggles.tsx` and per-cut **9:16 Alignment** + horizontal crop slider in `CutInspectorPanel.tsx`.
- **Baseline changed:** yes (intentional UX fix — 9:16 portrait framing of 16:9 sources now defaults to uncropped `blur-fit` instead of center-crop `cover`; users can switch back to `Fill`/`cover` with one click).
- **Verification:** `npm run typecheck` ✅, `npm run verify:highlights` ✅ (includes 9 new unit checks for `0016`/`0017`), `npm run build` ✅.

### 2026-11-30: Stale title/caption reset, editable Outro Name, and `/ollama` reverse proxy
- **Proposal:** 0013, 0014, 0015 (proposed & implemented directly without PR access; tracked in `docs/ISSUES.md` as `ISS-001`–`ISS-003`)   **PR / branch:** local workspace
- **Service(s):** PilotPenguin-Highlighters, docker-compose
- **What changed:**
  - **0013 (`ISS-001`):** Added `src/services/projectTitleState.ts` and updated `src/App.tsx` to track AI-authored titles and video-set signatures, clear stale AI titles on full removal or back-to-back runs, reset stale contextual captions on reused clips across changed batches, and synthesize fresh project titles before `refineSubtitlesWithContext`.
  - **0014 (`ISS-002`):** Added `outroName` to `VideoOverlayOptions` + `introOutroStorage.ts`, added `resolveOutroDisplayName` across all 6 outro templates in `hyperframesIntroOutroRenderer.ts` (replacing the legacy `'Reportist'` fallback with `'PilotPenguin'`), and exposed an editable **Outro display name** field in `IntroOutroInspectorPanel.tsx`.
  - **0015 (`ISS-003`):** Added runtime-resolved `/ollama/` reverse proxy in `nginx/default.conf.template`, `OLLAMA_UPSTREAM` in `Dockerfile` and `docker-compose.yml`, `SAME_ORIGIN_OLLAMA_BASE_URL = '/ollama'` in `localAiClient.ts`, and a one-click **Use /ollama proxy** chip + HTTPS mixed-content guidance in `AiBackendSettings.tsx`.
- **Baseline changed:** no.
- **Verification:** `npm run typecheck` ✅, `npm run verify:highlights` ✅ (10/10 fixtures, 0 violations, `improvements (0013-0015): 10/10 checks ✓`), `npm run build` ✅.

### 2026-11-29: Cloudflare Pages + Access hosting support
- **Proposal:** 0012 (accepted by owner in chat; config and docs only, since agents can't reach Cloudflare)   **PR / branch:** [#28](https://github.com/EoUReDIt/PenguinCut/pull/28) `claude/impl-0012-cloudflare`
- **Service(s):** reportist-video
- **What changed:**
  - `public/_redirects` and `public/_headers` are generated from `vercel.json` (`npm run pages:config`);
  - the Pages Functions `functions/v1/[[path]].ts` and `functions/health.ts` replace Vercel's gateway rewrites. They forward to the runtime secret `GATEWAY_URL` (503 if it is unset, never the upstream gateway), add `GATEWAY_SECRET` server-side when the caller sent no `Authorization`, and drop the Access cookie and the `cf-*` headers;
  - new guide `docs/architecture/cloudflare-pages.md`.
- **Baseline changed:** no. Vercel routing (§2.9) is unchanged; the two generated files are inert on Vercel.
- **Verification:**
  - `npm run typecheck` ✅ (now includes `tsconfig.functions.json`);
  - `npm run verify:highlights` ✅ (adds "cloudflare pages" 20/20: proxy checks with a fake fetch, plus the generated files matching `vercel.json`);
  - `npm run build` ✅, and `dist/` contains `_redirects` and `_headers`.
  - Not deployed to Cloudflare: there is no account access, so the manual checklist in the guide is open.

### 2026-11-29: Analyzer queue off by default; queue routes authenticated
- **Proposal:** 0004 (accepted by owner in chat; options B + A-guards)   **PR / branch:** [#27](https://github.com/EoUReDIt/PenguinCut/pull/27) `claude/impl-0004-analyzer`
- **Service(s):** reportist-video, reportist-analyzer
- **What changed:**
  - video: the analyzer queue is off unless the build sets `VITE_ANALYZER_QUEUE_URL` (or `VITE_ANALYZER_QUEUE_ENABLED=true`), so analysis goes to the gateway directly and a fork never calls the upstream HF Space by default. The Settings toggle still overrides this;
  - analyzer: `/api/queue/*` now needs `Bearer QUEUE_SECRET` or an `Origin` from `QUEUE_ALLOWED_ORIGINS` (neither set → 401);
  - enqueueing from an Origin caller is limited per IP (`QUEUE_ENQUEUE_RATE_LIMIT`, default 20/min → 429);
  - `redis/exec` is off (404) unless `QUEUE_REDIS_EXEC_ENABLED`, and then needs the secret.
- **Baseline changed:** yes, §2.9 (queue condition: "`VITE_ANALYZER_QUEUE_ENABLED` is not false" → "the queue is enabled, by default only with an explicit queue URL").
- **Owner actions (only if keeping a Space):** set `QUEUE_ALLOWED_ORIGINS` on the Space; build the video app with `VITE_ANALYZER_QUEUE_URL`.
- **Verification:** analyzer `pytest -q`: 198 passed, 1 failed (`test_screener_run_route`, which needs a live external API that the sandbox blocks; it was failing before this change); `ruff check` ✅ on changed files. Video `npm run typecheck` ✅ and `npm run verify:highlights` ✅ (all checks unchanged). Not tested against a live Space.

### 2026-11-29: Gateway secret removed from client bundles; gateway auth actually enforced
- **Proposal:** 0011 (accepted by owner in chat)   **PR / branch:** [#26](https://github.com/EoUReDIt/PenguinCut/pull/26) `claude/impl-0011-secrets`
- **Service(s):** reportist-ai-gateway, reportist-video, reportist-game, reportist-chat
- **What changed:**
  - video, game and chat no longer ship a gateway secret; `Authorization` is sent only when a self-hoster enters one;
  - the gateway accepts secret-less browser calls from `GATEWAY_ALLOWED_ORIGINS` with a per-IP limit (`GATEWAY_ORIGIN_RATE_LIMIT`, default 20/min; over it → 429);
  - fixed a pre-existing bug: the auth hook was local to its plugin and never ran, so the gateway did not check the secret at all;
  - an empty Bearer no longer matches an empty server secret;
  - the pre-commit hook and `verify:highlights` block secret literals in client code.
- **Baseline changed:** yes, §2.9 (the "client bundle contains a hard-coded secret" line → no secret in bundles, plus gateway auth rules).
- **Owner actions:** rotate the old secret; set `GATEWAY_ALLOWED_ORIGINS` on the gateway and deploy it before the front-ends.
- **Verification:** gateway `bun run typecheck` ✅, `bun test` ✅ (159 pass), biome ✅ on changed files; video `npm run typecheck` ✅, `npm run verify:highlights` ✅ (adds gateway secret 7/7); game `npm run typecheck` ✅; chat `npm run lint` ✅ (pre-existing warnings only), `npm run typecheck` ✅; `vite build` of all three: 0 occurrences of the old secret. Not tested on a live Vercel deployment.

### 2026-11-29: Cross-video highlight selection
- **Proposal:** 0010 (accepted by owner in chat)   **PR / branch:** [#25](https://github.com/EoUReDIt/PenguinCut/pull/25) `claude/impl-0010-cross-video`
- **Service(s):** reportist-video
- **What changed:**
  - with a target length and two or more clips, cuts are picked across all clips instead of from each clip's fixed share: every interesting clip keeps at least one cut, the rest of the time goes to the best-scoring cuts (one clip ≤ 70 % of the target), and dull clips can be left out;
  - the model now returns a `score` per cut and a `clipInterest` per clip; each clip is analyzed with up to 1.5 × its share so there are spare candidates;
  - cuts that were not used appear in a "N unused candidates" strip above the timeline; one click puts a cut back;
  - Settings → "Balance clips evenly" restores the old per-clip split (off by default).
- **Baseline changed:** yes, a new §2.14 (§2.3 multi-clip budgets with a target). "Auto" length, a single clip, or "Balance clips evenly" on: unchanged.
- **Verification:** `npm run typecheck` ✅; `npm run verify:highlights` ✅ (10 fixtures unchanged, snapping 8/8, speech 10/10, two-pass 18/18, cross-video selection 26/26). Not run against a live model.

### 2026-11-29: Two-pass frame sampling for long clips
- **Proposal:** 0009 (accepted by owner in chat)   **PR / branch:** [#24](https://github.com/EoUReDIt/PenguinCut/pull/24) `claude/impl-0009-two-pass`
- **Service(s):** reportist-video
- **What changed:**
  - story clips longer than 60 s are first scanned with 12–32 small frames (384 px) spread over the whole timeline, and the model picks the 3–6 most promising regions;
  - only those regions are then sampled densely (≤ 36 frames, 420 px) for the usual story or long-form prompt;
  - two AI requests per long clip instead of one (the scan skips the analyzer queue); a failed scan falls back to one pass on the coarse frames;
  - re-analyzing the same file with the same model reuses the scan;
  - Settings → "Analyze long videos in two passes" (on by default).
- **Baseline changed:** yes, a new §2.13 (§2.1 frame sampling for story clips > 60 s). Clips ≤ 60 s, quick-cut mode, or the toggle off: unchanged.
- **Verification:** `npm run typecheck` ✅; `npm run verify:highlights` ✅ (10 fixtures unchanged, snapping 8/8, speech 10/10, two-pass 18/18); 90 s clip in headless Chromium: coarse and region frames extracted at the requested times and sizes ✅. Not run against a live model.

### 2026-11-29: Don't cut mid-word (audio-aware cut edges)
- **Proposal:** 0008 (accepted by owner in chat; beat sync deferred)   **PR / branch:** [#23](https://github.com/EoUReDIt/PenguinCut/pull/23) `claude/impl-0008-audio-cuts`
- **Service(s):** reportist-video
- **What changed:**
  - in story mode, after shot snapping, a cut start or end that lands in the middle of speech or sound moves to a nearby quiet moment (±0.75 s), or the cut is extended up to 2 s to reach one;
  - the clip's audio is decoded once in the browser (16 kHz envelope);
  - same guards as 0007 (bounds, no overlap, ≥ 1.5 s, target ±5 %);
  - Settings → "Don't cut mid-word" (on by default, desktop only, files ≤ 600 MB).
- **Baseline changed:** yes, a new §2.12 (story cut edges can move or extend by up to 2 s after §2.11). Quick-cut mode, the toggle off, or mobile: unchanged.
- **Verification:** `npm run typecheck` ✅; `npm run verify:highlights` ✅ (10 fixtures unchanged, snapping 8/8, speech 10/10); real AAC clip in headless Chromium: pauses found exactly ✅.

### 2026-11-29: Shot-boundary snapping
- **Proposal:** 0007 (accepted by owner in chat)   **PR / branch:** [#22](https://github.com/EoUReDIt/PenguinCut/pull/22) `claude/impl-0007-shot-snapping`
- **Service(s):** reportist-video
- **What changed:**
  - after the target-length fit, each cut's start and end are moved to a nearby scene change (within ±1.0 s) or a calm, low-motion moment (within ±0.5 s), measured locally by decoding tiny frames around each edge;
  - quick-cut mode shifts a cut that straddles a scene change instead of trimming it;
  - moves that would leave the clip, overlap another cut, make a cut shorter than 1.5 s or push the total outside the target ±5 % are undone;
  - Settings → "Snap cuts to scene changes" (on by default, desktop only).
- **Baseline changed:** yes, a new §2.11 (cut edges can move by up to 1.0 s after §2.3 / §2.10). With the toggle off, or on mobile, the behavior is unchanged.
- **Verification:** `npm run typecheck` ✅; `npm run verify:highlights` ✅ (10 fixtures unchanged, snapping 8/8); real H.264 clip in headless Chromium: hard cuts found exactly ✅.

### 2026-11-29: Direct API keys (BYOK straight to the provider)
- **Proposal:** 0003 (accepted by owner in chat)   **PR / branch:** [#21](https://github.com/EoUReDIt/PenguinCut/pull/21) `claude/impl-0003-direct-keys`
- **Service(s):** reportist-video
- **What changed:**
  - BYOK keys can go **directly** from the browser to OpenRouter, OpenAI, Gemini, Claude or a custom https endpoint, skipping the gateway, queue and gateway secret; this works with the hosted gateway off;
  - BYOK settings: Direct / Via gateway, destination note, "Remember on this device" (off = sessionStorage), "Test key";
  - a rejected key (401/403) is not retried; the log tells the user to check Settings and falls back to local cuts.
- **Baseline changed:** yes, §2.9 for **new** BYOK saves on supported providers (direct by default). Existing saved keys and gateway-only providers are unchanged.
- **Verification:** `npm run typecheck` ✅; `npm run verify:highlights` ✅; headless UI + routing check against a mock provider ✅. No real-provider run.

### 2026-11-29: Local AI provider (Ollama)
- **Proposal:** 0001 (accepted by owner in chat)   **PR / branch:** [#20](https://github.com/EoUReDIt/PenguinCut/pull/20) `claude/impl-0001-ollama`
- **Service(s):** reportist-video
- **What changed:**
  - new provider mode `local`: highlight analysis and subtitle refinement call the user's Ollama (`/v1/chat/completions`) directly, with fewer, smaller frames; no gateway, queue or secret;
  - Settings → AI backend → "Local AI (Ollama)": switch, URL, model detection (text-only models disabled), image amount, connection help;
  - Ollama unreachable → one attempt, a log line with what to check, then the existing local fallback cuts;
  - studio badge `Ollama · <model>`.
- **Baseline changed:** no with defaults (§2.9 is unchanged unless a user turns local AI on; then analysis and subtitles route to their Ollama).
- **Verification:** `npm run typecheck` ✅; `npm run verify:highlights` ✅; headless settings check against a mock Ollama (success and failure) ✅. No real-Ollama run.

### 2026-11-29: Hosted gateway toggle & configurable endpoints
- **Proposal:** 0002 (accepted by owner in chat)   **PR / branch:** [#19](https://github.com/EoUReDIt/PenguinCut/pull/19) `claude/impl-0002-gateway-toggle`
- **Service(s):** reportist-video, reportist-chat, reportist-game
- **What changed:**
  - new `endpointConfig.ts`: gateway/queue URL and on/off from runtime settings → `VITE_*` → built-in default;
  - Settings → AI analysis → "AI backend": hosted switch, gateway URL + connection test, queue switch + URL, current-route line;
  - hosted OFF: no gateway or queue requests at all; cuts from the local fallback, rule-based subtitles, local chat lines;
  - chat and game read `VITE_GATEWAY_URL`;
  - `.env.example` and `docs/architecture/deployment.md` document the variables.
- **Baseline changed:** no with defaults (§2.9 routing is identical while hosted is on and no override is set). Only a user who turns hosting off or sets a URL gets different routing.
- **Verification:** video `npm run typecheck` ✅ + `npm run verify:highlights` ✅; chat `npm run lint && npm run typecheck` ✅; game `npm run typecheck` ✅; headless settings render check ✅.

### 2026-11-29: Highlight eval harness (offline) + footage-cap fix
- **Proposal:** 0005 (accepted by owner in chat)   **PR / branch:** [#18](https://github.com/EoUReDIt/PenguinCut/pull/18)
- **Service(s):** reportist-video
- **What changed:**
  - `npm run verify:highlights` runs 10 fixtures (model response + labels) through the real `parseAndValidateSegments`, `allocateVideoBudgets` and `fitSegmentsToTarget`. It scores total, target error and label overlap, checks the invariants, and compares the output with `docs/changelog/eval/highlights-results.json`.
  - **Fix:** `fitSegmentsToTarget` now caps the target at the footage cap (Σ 0.92·dur for story, 0.38·dur for quick-cut). Before, a target longer than the footage stretched cuts to the whole source.
- **Baseline changed:** yes, only when a numeric target exceeds the footage cap (§2.10: "≤ footage cap" is now actually enforced in the post-pass). Auto is unchanged.
- **Verification:** `npm run typecheck` ✅; `npm run verify:highlights` ✅ (10 fixtures, 0 violations, equal to stored results).

### 2026-11-29: Whole-video target length (30 s – 3 min)
- **Proposal:** 0006 (accepted by owner in chat, option B)   **PR / branch:** [#17](https://github.com/EoUReDIt/PenguinCut/pull/17)
- **Service(s):** reportist-video
- **What changed:**
  - new Settings option "Final video length": Auto / 30 s / 1 min / 90 s / 2 min / 3 min, **default 1 min**;
  - the target is split across videos;
  - prompt, validator and fallback read `highlightPolicy.ts`;
  - a post-pass fits the total of all cuts to the target ±5 %, capped by the footage available.
- **Baseline changed:** **yes**, only when the target isn't "Auto":
  - §2.2: the prompt budget and counts come from the policy, with story cuts up to 4.5–20 s;
  - §2.3: the trim threshold is `1.25·maxInterval` and the total cap is `1.2·budget`;
  - new §2.10.
  - "Auto" keeps §2.2/§2.3 byte-for-byte.
  - Because the default is 60 s, a fresh install now makes longer videos.
- **Verification:** `npm run typecheck` ✅; Vite SSR check of the policy and fallback (numbers in the 0006 doc) ✅. Manual browser run not done.

### 2026-11-28: Baseline and changelog
- **Proposal:** none   **PR / branch:** `claude/changelog-baseline`
- **What changed:** added `BASELINE.md` (original behavior, invariants, grep checks, manual checklist) and this file.
- **Baseline changed:** yes (created).

### 2026-11-28: Agent workflow, HANDOFF.md and proposal index
- **Proposal:** none   **PR / branch:** [#2](https://github.com/EoUReDIt/PenguinCut/pull/2)
- **What changed:** `AGENTS.md` workflow (New agent → AGENTS.md → HANDOFF.md → Doc → …), `docs/proposals/` with template and index, `HANDOFF.md`. Docs only.
- **Baseline changed:** no.

### 2026-11-28: English docs and Coolify guide
- **Proposal:** none   **PR / branch:** [#1](https://github.com/EoUReDIt/PenguinCut/pull/1)
- **What changed:** translated the docs into English; added a Coolify self-hosting guide. Docs only.
- **Baseline changed:** no.

## Proposed (not implemented)

None of these change behavior yet. When one is implemented, move it to "Unreleased" with a full entry.

| # | Proposal | PR | Would change the baseline? |
|---|---|---|---|
| 0008b | Beat sync + loudness hint (deferred from 0008) | [#10](https://github.com/EoUReDIt/PenguinCut/pull/10) | 2.2, 2.5 |
