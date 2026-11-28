# 0005 — How the highlight cuts work (deep dive) + improvements

| Field | Value |
|---|---|
| Status | Proposed (research / reference) |
| Area | `reportist-video` |
| Proposal PR | this PR |
| Implementation PR | — |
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

_Pending (reference doc; the improvements are decided in their own proposals)._

## Implementation notes

_Pending._
