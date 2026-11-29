# BASELINE: how the original app works

This is the reference behavior of PenguinCut (`reportist-video`) **before** any proposal (0001–0012) was implemented, recorded on 2026-11-28 from `main`.

Use it to detect regressions. If a change alters a number or behavior here **on purpose**, update this file in the same commit and record it in [`CHANGELOG.md`](CHANGELOG.md) with `Baseline changed: yes`. Any other drift from this file is a regression.

> `reportist-video` has no unit tests; its only automated check is `npm run typecheck`. This file, the grep checks and the manual checklist at the bottom are the regression net.

## 1. Pipeline overview

```
upload ─► metadata ─► keyframe sampling ─► vision LLM (cut proposal JSON)
       ─► parseAndValidateSegments (trim / crop / budget) ─► chapter bridges + intro/outro
       ─► subtitle refine ─► BGM fit + mix ─► WebCodecs encode (mp4-muxer) ─► result
```

## 2. Invariants

### 2.1 Keyframe sampling (`services/videoCompressor.ts`)
| Mode | Desktop | Mobile |
|---|---|---|
| story (emotional highlight) | 14 frames | 10 frames |
| quick-cut | 24 frames | 18 frames |

### 2.2 Prompt targets (`services/gatewayClient.ts`, around line 655)
| | story | quick-cut |
|---|---|---|
| Cut length | 1.5–4.5 s (short clips ≤ 4 s scale down) | 0.8–1.3 s (clips ≤ 2.6 s scale down) |
| Total budget max | `max(3, min(10, 0.35·dur))` | `max(1.2, min(15, 1.15·range.max))` |
| Total budget min | `max(1.8, min(max−0.5, 0.15·dur))` | `max(0.8, min(max−0.4, 0.9·range.min))` |

The prompt asks the model to act as an "elite cinematic video director" and return 1–3 cuts in story mode.

### 2.3 Validation (`parseAndValidateSegments`, around line 1180)
- story: a cut **> 5.5 s** is trimmed to **4.0 s** around its midpoint.
- quick-cut: a cut **> 1.6 s** is trimmed to **1.0 s** around its midpoint.
- Crop anchors: top `0.15`, center `0.5`, bottom `0.85`; left `0.15`, right `0.85`.
- Total length cap (`maxAllowedTotal`):
  - story `max(3.5, min(12, 0.45·dur))`
  - quick-cut `max(2, min(15, 0.5·dur))`
  - Trailing cuts are dropped until under the cap. **At least one cut is always kept.**

### 2.4 Retries and fallback (`App.tsx`, around line 1153)
- `maxVideoAttempts = 2` per video.
- After both fail, the video gets `model: 'smart-local-fallback'` (local heuristic, `useQueue: false`). Every video yields output.

### 2.5 Assembly
- Chapter bridges between videos; intro/outro cards each ≤ 6 s.
- A short gain ramp at every cut boundary (no clicks).

### 2.6 Subtitle refine (`services/subtitleRefineService.ts`)
- `REFINE_CHUNK_SIZE = 20`, `REFINE_REQUEST_TIMEOUT_MS = 20_000`, `REFINE_TOTAL_BUDGET_MS = 180_000`.

### 2.7 BGM (`services/audioMixUtils.ts`)
- When the source/target ratio is within ±15 %: `stretch` mode (WSOLA). Otherwise: `loop` mode with crossfade.
- A true-peak limiter on the master bus (ratio 12).

### 2.8 Encoding
- WebCodecs with `prefer-hardware`, muxed by `mp4-muxer`.

### 2.9 AI routing
- `DEFAULT_GATEWAY_URL` = `VITE_GATEWAY_URL` or `''`. An empty value means same-origin `/v1`, which `reportist-video/vercel.json` rewrites to the **upstream** `seedtick-ai-gateway.vercel.app`.
- `DEFAULT_ANALYZER_QUEUE_URL` = `VITE_ANALYZER_QUEUE_URL` or the upstream HF Space.
- The queue is used only when all of these hold: `useQueue`, no BYOK key, `VITE_ANALYZER_QUEUE_ENABLED` is not false, and no cooldown is active.
- Since 0004, "the queue is enabled" defaults to **off** unless `VITE_ANALYZER_QUEUE_URL` is set (or `VITE_ANALYZER_QUEUE_ENABLED=true`); the Settings toggle overrides this. With no env vars, video analysis calls the gateway directly.
- Since 0004, the analyzer's `/api/queue/*` accepts:
  - `Bearer <QUEUE_SECRET>`, or
  - an `Origin` in `QUEUE_ALLOWED_ORIGINS`, with ≤ `QUEUE_ENQUEUE_RATE_LIMIT` enqueues per IP per minute (default 20; over it → 429).

  Otherwise it returns 401. `redis/exec` returns 404 unless `QUEUE_REDIS_EXEC_ENABLED`, and then needs the secret.
- BYOK keys live in localStorage under `reportist_user_ai_key_config_v1`.
- Since 0003, a BYOK config with `transport: 'direct'` (the default for new saves on openrouter/openai/gemini/claude/custom) calls the provider from the browser and never reaches the gateway; `remember: false` keeps it in sessionStorage instead. Configs without `transport` still use the gateway pass-through.
- Since 0011, no client bundle contains a gateway secret (`DEFAULT_GATEWAY_SECRET` = `''`); `Authorization` is sent only when a self-hoster sets one. The old value is still in git history. **Never copy it.**
- Gateway auth (since 0011) accepts any of these:
  1. a public path;
  2. `Bearer <GATEWAY_SECRET>` (non-empty);
  3. an `Origin` in `GATEWAY_ALLOWED_ORIGINS`, at ≤ `GATEWAY_ORIGIN_RATE_LIMIT` requests per IP per minute (default 20; over it → 429).
  
  Otherwise it returns 401. With an empty allow-list, it accepts the secret only.
- Since 0002 these defaults come from `src/services/endpointConfig.ts` and can be overridden at runtime (Settings → AI backend, localStorage `reportist_endpoints_v1`). With no override the routing above is unchanged.

### 2.10 Whole-video target length (`services/highlightPolicy.ts`, since 0006)
- Setting `penguincut_target_length_v1`: `auto` | 30 | 60 | 90 | 120 | 180. **Default 60.**
- `auto`: §2.2 and §2.3 apply unchanged.
- Numeric target `T`:
  - per-video budget is proportional to length, capped at 0.92·dur (story) or 0.38·dur (quick-cut);
  - after analysis the sum of all cuts is fitted to `T ± 5 %` (≤ footage cap);
  - at least 1 cut per video is always kept.
- Intro, outro and bridges aren't counted in `T`.

### 2.11 Shot-boundary snapping (`services/shotBoundary.ts`, since 0007)
- Setting `penguincut_snap_cuts_v1`, **on by default**; skipped on mobile or without WebCodecs.
- Runs after §2.10's fit, on the final cuts. Story mode:
  - start → first frame after a hard cut within ±1.0 s, else a calm point within ±0.5 s;
  - end → last frame before a hard cut, else a calm point.
- Quick-cut mode: a cut that straddles a hard cut is shifted (same length), never trimmed.
- Never: leaves the clip, overlaps another cut from the same video, makes a story cut < 1.5 s, or pushes the total outside `T ± 5 %` if it was inside.
- Static footage produces no moves. Any decode error → the original cuts.

### 2.12 Speech-safe cut edges (`services/audioCutAnalysis.ts`, since 0008)
- Setting `penguincut_speech_safe_cuts_v1`, **on by default**. Story mode only; skipped on mobile, without Web Audio, or for files > 600 MB.
- Runs after §2.11. A story cut edge in sound (not inside a ≥ 0.2 s pause) moves into the nearest pause within ±0.75 s, else the cut is extended up to 2 s to reach one.
- Same guards as §2.11. Clips with < 15 dB of dynamic range (or no audio) produce no moves. Any decode error → cuts unchanged.

### 2.13 Two-pass frame sampling (`services/twoPassSampling.ts`, since 0009)
- Setting `penguincut_two_pass_sampling_v1`, **on by default**. Story mode and clips > 60 s only; otherwise §2.1 applies unchanged.
- Pass 1: N1 = clamp(round(duration / 10), 12, 32) frames (16 on mobile) at 384 px across the whole clip; the model returns K regions (3, or up to 6 with a target length) in the usual `segments` shape. Not sent through the analyzer queue.
- Pass 2: ≤ 36 frames (18 on mobile) at the normal width, only inside the regions (each ≥ 8 s, widened to ≥ 1.3 × the target's max budget). The story prompt says the frames come from those regions.
- A failed or empty pass 1 → one pass on the coarse frames (log line). Hosting off, a rejected key or Ollama down still fail immediately. A pass-1 result is reused for the same file + model + K within the tab.

### 2.14 Cross-video selection (`services/highlightSelection.ts`, since 0010)
- Applies only with a target length, ≥ 2 clips, and "Balance clips evenly" (`penguincut_balance_clips_v1`) **off** (the default). Otherwise §2.3 / §2.10 per-clip budgets apply unchanged.
- Each clip is analyzed with min(clip cap, 1.5 × its §2.10 budget). Cuts carry `score` (0–1; missing → 0.5; fallback cuts → 0.3) and `clipInterest` (0–1; missing → 0.5).
- Selection runs before `fitSegmentsToTarget`: each clip with `clipInterest ≥ 0.35` keeps its best cut (if none qualifies, the most interesting clip does); the rest fills to T ± 5 % by score, with one clip ≤ 70 % of T (when ≥ 2 clips are guaranteed). Upload/time order is kept.
- Unused cuts are kept in `FinalVideoResult.unusedSegments` (never rendered or exported) and can be put back from the strip above the timeline; an overlapping one is just removed from the list.

## 3. Grep checks

Run from `reportist-video/src`. Each line should still match; if one doesn't, either the baseline changed on purpose (update this file) or it's a regression.

```bash
grep -n "IS_MOBILE_DEVICE ? 10 : 14" services/videoCompressor.ts
grep -n "end - start > 5.5" services/gatewayClient.ts
grep -n "end - start > 1.6" services/gatewayClient.ts
grep -n "Math.max(3.5, Math.min(12.0, safeDuration \* 0.45))" services/gatewayClient.ts
grep -n "Math.max(2.0, Math.min(15.0, safeDuration \* 0.5))" services/gatewayClient.ts
grep -n "maxVideoAttempts = 2" App.tsx
grep -n "'smart-local-fallback'" App.tsx services/gatewayClient.ts
grep -nE "REFINE_(CHUNK_SIZE|REQUEST_TIMEOUT_MS|TOTAL_BUDGET_MS)" services/subtitleRefineService.ts
grep -n "reportist_user_ai_key_config_v1" services/userApiKeyService.ts
```

Automated check (since 0005): `cd reportist-video && npm run verify:highlights` must print `저장된 결과와 동일 ✓` (identical to the stored results). It pins the Auto fallback cut `[10.2, 14.7]` for a 30 s clip and the §2.10 target fitting.

## 4. Manual regression checklist

Use the same 2–3 test clips every time (e.g. a 30 s talking clip, a 2 min action clip, a 5 s clip).

- [ ] Story mode: 1–3 cuts per video, each ≤ 5.5 s, total ≤ the cap in 2.3.
- [ ] Quick-cut mode: cuts of about 1 s; total ≤ the cap.
- [ ] A 5 s clip still produces at least one cut.
- [ ] With the network blocked, the result still renders (fallback path).
- [ ] Subtitles appear and the refine step finishes within 3 min.
- [ ] BGM matches the video length with no audible clicks at cuts.
- [ ] The MP4 plays in a desktop browser and on a phone.
- [ ] `npm run typecheck` passes in `reportist-video`.
