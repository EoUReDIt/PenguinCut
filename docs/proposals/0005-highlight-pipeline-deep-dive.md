# 0005 — How the highlight cuts work (deep dive) + improvements

| Field | Value |
|---|---|
| Status | Implemented (eval harness, offline part) |
| Area | `reportist-video` |
| Proposal PR | this PR |
| Implementation PR | [#18](https://github.com/EoUReDIt/PenguinCut/pull/18) |
| Depends on | — (0006–0010 build on it) |

## Summary

Why the auto-edits look so good: a step-by-step walk through the pipeline, what the model actually decides, and what the deterministic code does around it. It ends with a ranked list of improvements, each split into its own proposal.

## The pipeline, end to end

```
files ─► metadata ─► keyframe sampling ─► vision LLM (per video) ─► validator/trimmer
      ─► ordering + chapter bridges ─► subtitle refine (whole project) ─► BGM mix
      ─► WebCodecs encode (your GPU) ─► MP4
```

### 1. Metadata (`videoMetadata.ts`, `videoCompressor.ts:extractVideoMetadata`)

The app reads duration, rotation, recorded date (`extractMediaRecordedDate`) and GPS (`extractGpsFromVideoFile`), plus a reverse-geocoded `locationName`. Clips are ordered by `recordedTimestamp`, falling back to `file.lastModified`.

### 2. Keyframe sampling (`videoCompressor.ts:calculateSampleTimestamps`, `getAnalysisFrameBudget`)

| Mode | Desktop frames | Mobile frames | Spacing |
|---|---|---|---|
| `story` | up to 14 | up to 10 | even, for clips over 15 s |
| `quick-cut` | up to 24 | up to 18 | denser |

Frames are downscaled JPEG data-URLs, each with its timestamp. **The model never sees motion or audio, only these stills and their times.**

### 3. The model's job (`gatewayClient.ts:analyzeVideoHighlights`)

The prompt casts the model as an "elite cinematic video director". In `story` mode it is told to:

- pick **1–3 climax intervals**, each 1.5–4.5 s, with a total budget of about 15–35 % of the clip, capped at 10 s ("NEVER return an interval longer than 5.0 seconds");
- choose a **crop** per cut (`top`/`center`/`bottom`, `left`/`right`), which becomes the vertical-reframe offsets;
- pick `bestThumbnailTimestamp` and write a `videoTitle`;
- write a localized one-line `reason` per cut, which later becomes the subtitle.

`quick-cut` asks for many 0.8–1.3 s beats instead. The default models are free OpenRouter vision models (`FALLBACK_VIDEO_MODELS`); a live list comes from OpenRouter's `max_price=0` endpoint.

**Why it feels "awesome":**
- the model only *ranks moments* among stills, which vision LLMs do well (faces, action peaks, composition);
- short, tight cuts hide the fact that it can't see motion;
- auto crop plus captions plus music make each cut look edited.

### 4. Deterministic guard rails (`parseAndValidateSegments`)

1. Clamp to `[0, duration]`.
2. Trim any segment over 5.5 s down to 4.0 s around its midpoint (1.6 s → 1.0 s in quick-cut).
3. Map crop words to offsets (top 0.15, center 0.5, bottom 0.85; left 0.15, right 0.85).
4. Merge overlaps.
5. Enforce `maxAllowedTotal` by dropping the lowest-ranked segments:
   - story: `max(3.5, min(12, 0.45 × duration))`;
   - quick-cut: `max(2, min(15, 0.5 × duration))`.
6. If nothing valid comes back, generate fallback cuts. One cut is always guaranteed.

### 5. Resilience (`App.tsx` analysis loop)

- Each video gets 2 attempts, with stall detection on the streaming deltas.
- After that it uses `model: 'smart-local-fallback'`, a heuristic with no network, so a project always finishes.

### 6. Story assembly

- Chapter bridges (`chapterBridgeModel.ts`: date and location cards such as `flip-clock` and `winding-route`) appear between days or places.
- Intro and outro are capped at 6 s (`ProStudioView.tsx`).
- `SegmentTrimModal` lets the user extend any cut up to the full source duration by hand.

### 7. Subtitle refine (`subtitleRefineService.ts`)

The app sends every cut's caption, in order, back to the model, which rewrites them as one coherent vlog voice (`SubtitleTone`, default `vlog`). Requests go in chunks of 20, with a 20 s limit per request and 180 s in total.

### 8. Audio and render

- `audioSynth.ts` generates BGM presets.
- `audioMixUtils.ts` fits the BGM to the timeline with WSOLA stretch (±15 %) or crossfade loops, then runs a true-peak limiter.
- `videoStitcherWebCodecs.ts` encodes with `VideoEncoder` (`prefer-hardware`) and `mp4-muxer`, applying a ~20 ms gain ramp at each cut.

**All of this runs on the user's device**, which is why exports are fast on a strong GPU.

## Known weaknesses

| Weakness | Cause | Proposal |
|---|---|---|
| Cuts too short for "real" edits | Prompt budgets, 5.5 s trim rule, `maxAllowedTotal` | **0006** |
| Cuts start or end mid-shot | The model only knows the times of the sampled stills; cut points are never snapped to shot changes | **0007** |
| Cuts start or end mid-word, off-beat | No audio analysis | **0008** |
| Long clips get sparse coverage (14 frames for 10 min ≈ 1 frame every 43 s) | Fixed frame budget | **0009** |
| Each clip is judged alone; a boring clip still gets 1–3 cuts | Per-video budget only | **0010** |
| No way to measure regressions in cut quality | No eval set | below |

## Improvement: an evaluation harness (do first)

1. Add 5–10 short, license-free test clips (or local-only paths in `.gitignore`), each with hand-labeled "good moments".
2. Write a script that runs `calculateSampleTimestamps` → the model → `parseAndValidateSegments` and scores:
   - overlap with the labels;
   - total duration;
   - cuts landing within 0.3 s of a shot boundary (after 0007).
3. Store the results as JSON next to the changelog, so model or prompt changes can be compared.

## Decision

Accepted by the owner in chat on 2026-11-29 ("cycle through the PRs … complete the PRs").

- The eval harness is built **offline-first**: fixtures hold recorded or synthetic model responses plus hand labels, so it runs with no network, no clips and no API key.
- The live mode (real clips → `calculateSampleTimestamps` → model) is deferred. It needs license-free clips and a gateway or API key, and it is not deterministic, so it can't be a pass/fail check. Its fixtures will plug into the same format.
- The improvements listed above are decided in their own proposals (0006–0010).

## Implementation notes

**Run it:** `cd reportist-video && npm run verify:highlights`. Add `-- --update` only for an intended change, and commit the JSON diff along with it.

| Piece | Where |
|---|---|
| Scorer, pure TS and typechecked | `reportist-video/src/eval/highlightEval.ts` |
| Runner, which loads the real modules through Vite SSR | `reportist-video/scripts/eval-highlights.mjs` |
| Fixtures: response + labels + optional `expect` | `reportist-video/scripts/eval/fixtures/*.json` (10 of them) |
| Stored results to compare against | `docs/changelog/eval/highlights-results.json` |

**What it runs:** the same path as `App.tsx`:

1. `allocateVideoBudgets`, when a target is set;
2. `parseAndValidateSegments` for each video;
3. `fitSegmentsToTarget`.

**What it scores:**

- total seconds;
- error against the target;
- label recall and precision, as overlap seconds.

**Invariants:**

- every cut stays inside the source;
- no overlaps;
- the duration matches end − start;
- at least 1 cut per video;
- story cuts are ≤ 5.5 s on Auto;
- quick-cut gaps are ≥ 0.6 s on Auto;
- the fixture's `expect` pins hold, e.g. the baseline 30 s fallback stays `[10.2, 14.7]`.

**When it fails:** the run fails if any invariant is violated, or if any result differs from the stored JSON.

**Found and fixed while building it:**

- `fitSegmentsToTarget` ignored the per-video footage cap. With a 180 s target and 120 s of footage, it stretched every cut to the whole source, so the "highlight" was 100 % of the footage.
- It now caps the effective target at Σ cap, the same 0.92 / 0.38 ratio that `allocateVideoBudgets` uses. That fixture now gives 110 s.

**First results (schema 1):** 10 fixtures, 0 violations, mean label recall 83.5 %.

| Fixture | Target | Total | Error | Recall |
|---|---|---|---|---|
| story-target-60-trip | 60 | 59.4 s | −1.0 % | 79.7 % |
| story-target-30-oversupply | 30 | 29.7 s | −1.0 % | 94.0 % |
| story-target-180-short-footage | 180 | 110 s (footage cap) | −38.9 % | — |
| quickcut-target-30 | 30 | 31 s | +3.3 % | — |
| quickcut-target-60-empty | 60 | 60 s | 0 % | — |

**Limits:**

- The labels are synthetic.
- Label recall measures the validator and the fit step, not the model's judgement. Live fixtures (deferred, see Decision) will measure that.
- Shot-boundary scoring arrives with 0007.
