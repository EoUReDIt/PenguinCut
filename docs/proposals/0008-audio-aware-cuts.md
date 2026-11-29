# 0008 — Audio-aware cut points & beat sync

| Field | Value |
|---|---|
| Status | Implemented (speech-safe edges; beat sync deferred) |
| Area | `reportist-video` |
| Proposal PR | [#10](https://github.com/EoUReDIt/PenguinCut/pull/10) |
| Implementation PR | [#23](https://github.com/EoUReDIt/PenguinCut/pull/23) |
| Depends on | — (strongly recommended with 0006) |

## Summary

Use the clip's own audio, and the BGM, to place cut points:
- don't start or end mid-word;
- optionally land cuts on music beats.

Everything runs in the browser with Web Audio. No model is needed.

## Current behavior

- The model sees only still frames. Cut points ignore speech and sound completely.
- At render time, `videoStitcherWebCodecs.ts` applies a ~20 ms gain ramp per cut to avoid clicks, but a cut can still slice a word in half.
- The BGM (`audioSynth.ts`, `audioMixUtils.ts`) is fitted to the total length, but cuts are not aligned to its beats.

## Implementation plan

1. **Audio envelope.** Add `src/services/audioCutAnalysis.ts`:
   - decode each clip's audio once (`OfflineAudioContext` / `decodeAudioData`) at 16 kHz mono;
   - compute RMS energy in 20 ms frames, plus a simple voice-activity flag (energy above an adaptive noise floor and zero-crossing rate in the speech range);
   - output `silenceGaps: Array<{start, end}>`.
2. **Edge rule.**
   - Move each segment's start to the nearest silence-gap end within ±0.75 s, and each end to the nearest silence-gap start.
   - If there is no gap, extend to the next gap within the policy's max cut length.
   - Run this after the shot snapping of 0007. Speech wins when the two conflict, because a cut mid-word is more noticeable than a cut mid-motion.
3. **Beat sync** (optional, off by default).
   - For synthesized BGM, the beat grid is known from the preset tempo.
   - For uploaded music, estimate the tempo with onset-strength autocorrelation.
   - Then nudge the *timeline* boundaries (not the source in-points) by ≤ ±120 ms so cuts land on beats, adjusting neighboring segment durations.
4. **Audio to the model** (later, optional): send a compact loudness curve, e.g. 1 value per second, as text with the frames. The model can then prefer loud or exciting moments. This is cheap, but measure it with the 0005 harness first.
5. **Settings.** "Avoid cutting speech" (on) and "Cut on the beat" (off).

## Files to change

| File | Change |
|---|---|
| `src/services/audioCutAnalysis.ts` | **New** |
| `src/App.tsx` | Apply after validation and snapping |
| `src/services/audioMixUtils.ts` | Expose the beat grid for beat sync |
| Settings + i18n | Toggles |

## Verification

- `cd reportist-video && npm run typecheck`
- Manual: a talking-head clip → no cut starts or ends mid-word. With beat sync on, cuts align audibly.

## Risks & open questions

- Decoding the full audio of long clips uses memory. Process in chunks, or only ±2 s around edges, as in 0007.
- Noisy outdoor footage defeats a simple voice-activity detector. A WebAssembly VAD (e.g. Silero) could be a follow-up.

## Decision

Accepted by the owner in chat on 2026-11-29 ("cycle through the PRs"). Scope of this implementation:

- **Done: plan steps 1, 2 and the "Avoid cutting speech" toggle.**
- **Deferred: beat sync (step 3) and the loudness curve for the model (step 4).** The plan already marks both as optional or later:
  - beat sync changes the *timeline* boundaries in the stitcher, a separate, riskier change to the export path;
  - the loudness curve should first be measured with the 0005 harness using real clips and a key.

  Both stay open as follow-ups, ideally as a new proposal.

Changes from the plan:
- **Story mode only.** Quick cuts are about 1 s; moving or stretching them breaks the montage rhythm.
- **The noise floor comes from the quietest 0.2 s window**, not a percentile. In continuous talk the pauses are under 10 % of the clip, so a 10th-percentile floor lands inside the speech and finds no gaps. Digital silence (≤ −90 dB, zero samples at the file start or end) is excluded.
- **No zero-crossing voice detector.** "Don't cut through any sound" is the useful rule for vlogs; energy alone does that. A clip with no dynamic range (< 15 dB: constant music, wind, silence) gives no gaps and no moves.
- **Whole-file decode with a 600 MB cap** instead of ±2 s windows: `decodeAudioData` can't decode a byte range of an MP4. Bigger files, mobile, or a decode failure or timeout skip the step.

## Implementation notes

- `src/services/audioCutAnalysis.ts` (new):
  - `decodeClipEnvelope(file)`: one `decodeAudioData` at 16 kHz, mixed to mono, 20 ms RMS dB envelope;
  - `detectSilenceGaps`: threshold = floor + max(10 dB, 35 % of the range); gaps must be ≥ 0.2 s;
  - `avoidSpeechCuts`:
    - an edge already in a gap stays put;
    - a start in sound moves to just before the next sound (gap end − 0.1 s), an end in sound to just after it (gap start + 0.1 s), within ±0.75 s;
    - with no gap that close, the cut is **extended** (start earlier, end later) up to 2 s;
    - moves are reverted if they leave the clip, overlap another cut from the same video, make the cut shorter than 1.5 s, or push the total outside `T ± 5 %`.
- The ±5 % guard is now shared: `restoreTargetBand` in `highlightPolicy.ts`, used by 0007 and 0008.
- `App.tsx`: runs after the 0007 snap (speech wins when they disagree), before sorting. A status line, one log line with the count and average shift, and `console.debug('[audioCutAnalysis] moves', …)`. Failure → cuts unchanged.
- Settings → "Don't cut mid-word" (`penguincut_speech_safe_cuts_v1`, **on by default**), i18n in 6 locales.
- `src/eval/speechEval.ts`: 10 deterministic checks, run by `npm run verify:highlights`:
  - envelope cases: mid-word start and end, already in a pause, constant sound, extension, sibling overlap, quick-cut untouched, min length, target guard, digital silence at the start;
  - a PCM tone-burst case.
- Real-decoder check: an ffmpeg MP4 with AAC speech-like bursts and pauses at 5.0–5.4 s and 12.0–12.5 s, in headless Chromium. Both pauses were found exactly; [5.8, 11.6] became [5.3, 12.1] in 82 ms. Not tried on real phone audio (wind, music, crowd noise).
