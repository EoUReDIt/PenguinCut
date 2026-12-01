// src/services/musicBeatAnalysis.ts
// On-device music beat & energy-peak analyzer for opt-in music-assisted clipping.
// - Pure DSP/snapping logic runs without DOM/WebAudio so eval-highlights.mjs can verify it deterministically.
// - Browser helper decodes user-provided audio at 16 kHz mono via Web Audio decodeAudioData.

import type { HighlightMode, HighlightSegment, MusicBeatSummary } from '../types/video.ts';
import { restoreTargetBand } from './highlightPolicy.ts';

const FRAME_SEC = 0.02; // 20ms hop -> 50 frames/sec
const MIN_BEAT_GAP_SEC = 0.25; // up to 240 BPM ceiling
const MIN_PEAK_GAP_SEC = 2.4; // prominent energy drops / choruses
const MAX_MUSIC_FILE_BYTES = 120 * 1024 * 1024;
const ANALYSIS_SAMPLE_RATE = 16000;

const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Pure PCM -> rhythmic beat timestamps, prominent energy peaks, and estimated BPM.
 */
export function analyzeMusicPcm(
  samples: Float32Array,
  sampleRate: number,
  trackName?: string
): MusicBeatSummary {
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : ANALYSIS_SAMPLE_RATE;
  const durationSec = round1(samples.length / safeRate);
  const hop = Math.max(1, Math.round(safeRate * FRAME_SEC));
  const frameCount = Math.floor(samples.length / hop);
  const frameSec = hop / safeRate;

  if (frameCount < 12) {
    return {
      durationSec,
      estimatedBpm: 0,
      beatTimesSec: [],
      energyPeaksSec: [],
      trackName,
    };
  }

  // 1) Frame RMS energy envelope
  const rms = new Float32Array(frameCount);
  let maxRms = 0;
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const offset = f * hop;
    for (let k = 0; k < hop; k++) {
      const v = samples[offset + k];
      sum += v * v;
    }
    const val = Math.sqrt(sum / hop);
    rms[f] = val;
    if (val > maxRms) maxRms = val;
  }

  if (maxRms < 1e-4) {
    return {
      durationSec,
      estimatedBpm: 0,
      beatTimesSec: [],
      energyPeaksSec: [],
      trackName,
    };
  }

  // Normalize RMS to 0..1
  for (let f = 0; f < frameCount; f++) rms[f] /= maxRms;

  // 2) Positive onset flux (half-wave rectified energy rise + slight high-contrast emphasis)
  const flux = new Float32Array(frameCount);
  for (let f = 1; f < frameCount; f++) {
    const diff = rms[f] - rms[f - 1];
    flux[f] = diff > 0 ? diff : 0;
  }

  // 3) Adaptive local mean over ~0.8s window for onset peak picking
  const halfWin = Math.max(4, Math.round(0.4 / frameSec));
  const prefix = new Float32Array(frameCount + 1);
  for (let f = 0; f < frameCount; f++) prefix[f + 1] = prefix[f] + flux[f];

  const minBeatFrames = Math.max(1, Math.round(MIN_BEAT_GAP_SEC / frameSec));
  const beatTimesSec: number[] = [];
  let lastBeatFrame = -minBeatFrames;

  for (let f = 1; f < frameCount - 1; f++) {
    const cur = flux[f];
    if (cur <= 0.025) continue;
    if (cur < flux[f - 1] || cur < flux[f + 1]) continue;

    const a = Math.max(0, f - halfWin);
    const b = Math.min(frameCount, f + halfWin + 1);
    const localMean = (prefix[b] - prefix[a]) / Math.max(1, b - a);
    const threshold = Math.max(0.035, localMean * 1.65);

    if (cur >= threshold && f - lastBeatFrame >= minBeatFrames) {
      beatTimesSec.push(round2(f * frameSec));
      lastBeatFrame = f;
    }
  }

  // 4) Estimate BPM via onset-flux autocorrelation across 65..175 BPM
  const estimatedBpm = estimateBpmFromFlux(flux, frameSec, beatTimesSec);

  // 5) Prominent energy peaks / drops (smoothed ~0.5s energy curve)
  const smoothHalf = Math.max(3, Math.round(0.25 / frameSec));
  const rmsPrefix = new Float32Array(frameCount + 1);
  for (let f = 0; f < frameCount; f++) rmsPrefix[f + 1] = rmsPrefix[f] + rms[f];
  const smooth = new Float32Array(frameCount);
  let meanSmooth = 0;
  for (let f = 0; f < frameCount; f++) {
    const a = Math.max(0, f - smoothHalf);
    const b = Math.min(frameCount, f + smoothHalf + 1);
    smooth[f] = (rmsPrefix[b] - rmsPrefix[a]) / Math.max(1, b - a);
    meanSmooth += smooth[f];
  }
  meanSmooth /= frameCount;

  const peakCandidates: Array<{ time: number; strength: number }> = [];
  for (let f = 2; f < frameCount - 2; f++) {
    const v = smooth[f];
    if (v < meanSmooth * 1.15) continue;
    if (v >= smooth[f - 1] && v >= smooth[f + 1] && v >= smooth[f - 2] && v >= smooth[f + 2]) {
      const time = round2(f * frameSec);
      // Anchor peak to nearest detected beat within 0.2s if available so cuts land cleanly on the downbeat
      const nearestBeat = findNearestInSorted(beatTimesSec, time, 0.2);
      peakCandidates.push({ time: nearestBeat ?? time, strength: v });
    }
  }

  peakCandidates.sort((a, b) => b.strength - a.strength);
  const energyPeaksSec: number[] = [];
  for (const cand of peakCandidates) {
    if (energyPeaksSec.every((t) => Math.abs(t - cand.time) >= MIN_PEAK_GAP_SEC)) {
      energyPeaksSec.push(cand.time);
    }
  }
  energyPeaksSec.sort((a, b) => a - b);

  return {
    durationSec,
    estimatedBpm,
    beatTimesSec,
    energyPeaksSec,
    trackName,
  };
}

function estimateBpmFromFlux(
  flux: Float32Array,
  frameSec: number,
  beatTimesSec: number[]
): number {
  const minLag = Math.max(1, Math.round(60 / 175 / frameSec));
  const maxLag = Math.min(Math.floor(flux.length / 2), Math.round(60 / 65 / frameSec));
  let bestLag = 0;
  let bestScore = 0;

  if (maxLag > minLag + 2) {
    const limit = Math.min(flux.length, Math.round(45 / frameSec)); // first 45s is plenty for stable tempo
    for (let lag = minLag; lag <= maxLag; lag++) {
      let acc = 0;
      const n = limit - lag;
      for (let i = 0; i < n; i++) {
        acc += flux[i] * flux[i + lag];
      }
      const norm = acc / Math.max(1, n);
      if (norm > bestScore) {
        bestScore = norm;
        bestLag = lag;
      }
    }
  }

  if (bestLag > 0 && bestScore > 1e-4) {
    return Math.round(60 / (bestLag * frameSec));
  }

  // Fallback to median inter-beat interval
  if (beatTimesSec.length >= 3) {
    const diffs: number[] = [];
    for (let i = 1; i < beatTimesSec.length; i++) {
      const d = beatTimesSec[i] - beatTimesSec[i - 1];
      if (d >= 0.3 && d <= 1.1) diffs.push(d);
    }
    if (diffs.length > 0) {
      diffs.sort((a, b) => a - b);
      const med = diffs[Math.floor(diffs.length / 2)];
      return Math.max(60, Math.min(180, Math.round(60 / med)));
    }
  }

  return 0;
}

function findNearestInSorted(sorted: ReadonlyArray<number>, target: number, maxDist: number): number | null {
  if (sorted.length === 0) return null;
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  let best: number | null = null;
  let bestDist = maxDist + 1e-6;
  for (const idx of [lo - 1, lo, lo + 1]) {
    if (idx < 0 || idx >= sorted.length) continue;
    const d = Math.abs(sorted[idx] - target);
    if (d <= bestDist) {
      bestDist = d;
      best = sorted[idx];
    }
  }
  return best;
}

export interface BeatSnapOptions {
  mode: HighlightMode;
  durationsById: Readonly<Record<string, number>>;
  targetTotalSec?: number;
  /** Offset in seconds before the first highlight cut (e.g., intro duration). Default 0. */
  timelineOffsetSec?: number;
  /** Maximum nudge distance in seconds for each transition. Default 0.45s. */
  snapWindowSec?: number;
  /** Stride through detected beats (1 = every beat, 2 = every 2nd beat for broader phrasing). Default 1. */
  beatStride?: number;
  /** When true, prefers snapping transitions before high-scoring cuts onto musical energy peaks. Default true. */
  preferPeaks?: boolean;
}

export interface BeatSnapResult {
  segments: HighlightSegment[];
  snappedCount: number;
}

/**
 * Snaps cut transition boundaries in output-timeline space onto detected music beats and energy peaks.
 * Strictly preserves source video bounds, non-overlap within the same source video, minimum cut length,
 * and the ±5% target duration guardrail when targetTotalSec is specified.
 */
export function snapSegmentsToMusicBeats(
  segments: ReadonlyArray<HighlightSegment>,
  beatMap: MusicBeatSummary | null | undefined,
  opts: BeatSnapOptions
): BeatSnapResult {
  const out = segments.map((s) => ({ ...s }));
  if (!beatMap || beatMap.durationSec <= 0 || out.length <= 1) {
    return { segments: out, snappedCount: 0 };
  }

  const stride = Math.max(1, Math.floor(opts.beatStride ?? 1));
  const rawBeats =
    stride > 1
      ? beatMap.beatTimesSec.filter((_, idx) => idx % stride === 0)
      : beatMap.beatTimesSec;
  const peaks = beatMap.energyPeaksSec;
  if (rawBeats.length === 0 && peaks.length === 0) {
    return { segments: out, snappedCount: 0 };
  }

  const snapWindow = Math.max(0.15, Math.min(0.85, opts.snapWindowSec ?? 0.45));
  const minCutDur = opts.mode === 'quick-cut' ? 0.6 : 1.2;
  const preferPeaks = opts.preferPeaks ?? true;
  const originals = out.map((s) => ({ start: s.start, end: s.end, duration: s.duration }));
  const modifiedIndices = new Set<number>();

  let timelineCursor = Math.max(0, opts.timelineOffsetSec ?? 0);

  for (let i = 0; i < out.length - 1; i++) {
    const seg = out[i];
    const nextSeg = out[i + 1];
    const currentCutOut = timelineCursor + seg.duration;
    // Wrap into looped track time if timeline exceeds music track length
    const loopCount = Math.floor(currentCutOut / beatMap.durationSec);
    const localTime = currentCutOut - loopCount * beatMap.durationSec;

    const nextScore = typeof nextSeg.score === 'number' ? nextSeg.score : 0.5;
    let targetLocal: number | null = null;

    // Prefer landing high-scoring upcoming cuts right on a musical energy peak (slightly wider reach)
    if (preferPeaks && nextScore >= 0.65 && peaks.length > 0) {
      targetLocal = findNearestInSorted(peaks, localTime, snapWindow * 1.2);
    }
    if (targetLocal === null && rawBeats.length > 0) {
      targetLocal = findNearestInSorted(rawBeats, localTime, snapWindow);
    }
    if (targetLocal === null && peaks.length > 0) {
      targetLocal = findNearestInSorted(peaks, localTime, snapWindow);
    }

    if (targetLocal !== null) {
      const desiredOut = loopCount * beatMap.durationSec + targetLocal;
      const delta = round1(desiredOut - currentCutOut);

      if (Math.abs(delta) >= 0.08 && Math.abs(delta) <= snapWindow * 1.25) {
        const srcDur = opts.durationsById[seg.sourceVideoId] ?? seg.end;
        const sibs = out.filter((o, j) => j !== i && o.sourceVideoId === seg.sourceVideoId);
        const rightBound = Math.min(
          srcDur,
          ...sibs.filter((o) => o.start >= seg.end - 1e-6).map((o) => o.start)
        );
        const leftBound = Math.max(
          0,
          ...sibs.filter((o) => o.end <= seg.start + 1e-6).map((o) => o.end)
        );

        let newStart = seg.start;
        let newEnd = round1(seg.end + delta);

        // If extending past rightBound, try shifting start earlier to gain the needed duration
        if (newEnd > rightBound + 1e-6) {
          const overflow = newEnd - rightBound;
          newEnd = round1(rightBound);
          newStart = round1(Math.max(leftBound, seg.start - overflow));
        }

        const newDuration = round1(newEnd - newStart);
        if (
          newDuration >= minCutDur - 1e-6 &&
          newStart >= leftBound - 1e-6 &&
          newEnd <= rightBound + 1e-6 &&
          Math.abs(newDuration - seg.duration) >= 0.08
        ) {
          out[i] = { ...seg, start: newStart, end: newEnd, duration: newDuration };
          modifiedIndices.add(i);
        }
      }
    }

    timelineCursor += out[i].duration;
  }

  // Enforce ±5% target length guardrail if user set a fixed target duration
  const reverted = restoreTargetBand(out, originals, modifiedIndices.values(), opts.targetTotalSec);
  for (const idx of reverted) modifiedIndices.delete(idx);

  return {
    segments: out,
    snappedCount: modifiedIndices.size,
  };
}

// ───────────────────────── Browser Audio Decoder ─────────────────────────

export function isMusicBeatAnalysisSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.AudioContext ||
      (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext
  );
}

/**
 * Decodes a user-provided music file on-device via Web Audio API and extracts beats + energy peaks.
 * Returns null gracefully if decoding fails, times out, or is aborted.
 */
export async function decodeMusicBeatMap(
  file: Blob & { name?: string },
  opts: { signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<MusicBeatSummary | null> {
  if (!isMusicBeatAnalysisSupported() || file.size === 0 || file.size > MAX_MUSIC_FILE_BYTES) {
    return null;
  }

  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let ctx: AudioContext;
  try {
    ctx = new Ctor({ sampleRate: ANALYSIS_SAMPLE_RATE });
  } catch {
    ctx = new Ctor();
  }

  try {
    const buf = await file.arrayBuffer();
    if (opts.signal?.aborted) return null;

    const decoded = await Promise.race([
      ctx.decodeAudioData(buf),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), opts.timeoutMs ?? 15000)),
    ]);

    if (!decoded || decoded.duration <= 0 || opts.signal?.aborted) return null;

    const len = decoded.length;
    const mono = new Float32Array(len);
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      const ch = decoded.getChannelData(c);
      for (let k = 0; k < len; k++) {
        mono[k] += ch[k] / decoded.numberOfChannels;
      }
    }

    return analyzeMusicPcm(mono, decoded.sampleRate, file.name);
  } catch {
    return null;
  } finally {
    void ctx.close().catch(() => {});
  }
}
