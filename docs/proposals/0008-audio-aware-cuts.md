# 0008 — Audio-aware cut points & beat sync

| Field | Value |
|---|---|
| Status | Proposed |
| Area | `reportist-video` |
| Proposal PR | this PR |
| Implementation PR | — |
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

_Pending._

## Implementation notes

_Pending._
