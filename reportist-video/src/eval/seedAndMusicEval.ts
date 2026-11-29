// src/eval/seedAndMusicEval.ts
// Deterministic pure-logic checks for on-device music beat/peak analysis
// and the bounded up-to-4 alternative cut seed pool generator.

import type { HighlightSegment } from '../types/video.ts';
import { analyzeMusicPcm, snapSegmentsToMusicBeats } from '../services/musicBeatAnalysis.ts';
import {
  buildSeedPool,
  computeTimelineSimilarity,
  MAX_SEED_POOL_SIZE,
} from '../services/seedPoolGenerator.ts';

export interface SeedMusicCheckResult {
  name: string;
  ok: boolean;
  got?: unknown;
  expect?: unknown;
  note?: string;
}

/** Synthesize 120 BPM percussive clicks (every 0.5s) with louder accents every 4s. */
function makeSyntheticTrack(durationSec: number, sampleRate = 16000): Float32Array {
  const len = Math.floor(durationSec * sampleRate);
  const pcm = new Float32Array(len);
  const beatStep = 0.5; // 120 BPM
  for (let t = 0.5; t < durationSec - 0.1; t += beatStep) {
    const isDrop = Math.abs((t % 4.0) - 0.5) < 0.05;
    const amp = isDrop ? 0.95 : 0.45;
    const startIdx = Math.floor(t * sampleRate);
    const pulseLen = Math.floor(0.06 * sampleRate);
    for (let k = 0; k < pulseLen && startIdx + k < len; k++) {
      const env = Math.exp(-k / (sampleRate * 0.015));
      pcm[startIdx + k] += amp * env * Math.sin((2 * Math.PI * 180 * k) / sampleRate);
    }
  }
  return pcm;
}

function makeSeg(
  id: string,
  videoId: string,
  start: number,
  end: number,
  score: number,
  clipInterest = 0.7
): HighlightSegment {
  return {
    id,
    sourceVideoId: videoId,
    sourceVideoName: `${videoId}.mp4`,
    start,
    end,
    duration: Math.round((end - start) * 10) / 10,
    reason: `moment ${id}`,
    score,
    clipInterest,
  };
}

export function runSeedAndMusicChecks(): SeedMusicCheckResult[] {
  const results: SeedMusicCheckResult[] = [];

  // 1) Synthetic 120 BPM track detects BPM near 120, multiple beats, and prominent energy peaks
  const track = makeSyntheticTrack(20, 16000);
  const beatMap = analyzeMusicPcm(track, 16000, 'test-120bpm.wav');
  results.push({
    name: 'music analyzer detects ~120 BPM on synthetic 0.5s beat track',
    ok: beatMap.estimatedBpm >= 112 && beatMap.estimatedBpm <= 128,
    got: beatMap.estimatedBpm,
    expect: '112..128 BPM',
  });
  results.push({
    name: 'music analyzer detects beats and spaced energy peaks',
    ok: beatMap.beatTimesSec.length >= 20 && beatMap.energyPeaksSec.length >= 2,
    got: { beats: beatMap.beatTimesSec.length, peaks: beatMap.energyPeaksSec.length },
    expect: '>= 20 beats and >= 2 peaks',
  });

  // 2) Beat snapping nudges cut boundaries while honoring source bounds & ±5% target band
  const durationsById = { v1: 24, v2: 24, v3: 24 };
  const baseCuts = [
    makeSeg('c1', 'v1', 2.0, 5.2, 0.7), // dur 3.2 -> cut at 3.2s (near 3.0/3.5 beat)
    makeSeg('c2', 'v2', 4.0, 7.3, 0.9), // high score -> prefers peak/beat
    makeSeg('c3', 'v3', 1.5, 5.0, 0.65),
  ];
  const targetTotalSec = 10.0;
  const snapped = snapSegmentsToMusicBeats(baseCuts, beatMap, {
    mode: 'story',
    durationsById,
    targetTotalSec,
    snapWindowSec: 0.45,
  });
  const snappedTotal = snapped.segments.reduce((s, c) => s + c.duration, 0);
  const inBounds = snapped.segments.every(
    (c) => c.start >= 0 && c.end <= durationsById[c.sourceVideoId as keyof typeof durationsById] && c.duration >= 1.2
  );
  results.push({
    name: 'beat snapping moves transitions while preserving bounds & ±5% target band',
    ok:
      snapped.snappedCount >= 1 &&
      inBounds &&
      snappedTotal >= targetTotalSec * 0.95 - 0.05 &&
      snappedTotal <= targetTotalSec * 1.05 + 0.05,
    got: { snappedCount: snapped.snappedCount, total: Math.round(snappedTotal * 10) / 10, inBounds },
    expect: 'snappedCount >= 1, inBounds=true, total in 9.5..10.5s',
  });

  // 3) Rich multi-video candidate pool generates up to 4 genuinely distinct variations
  const richPrimary = [
    makeSeg('p1', 'v1', 1.0, 4.5, 0.72, 0.8),
    makeSeg('p2', 'v2', 3.0, 7.0, 0.94, 0.9),
    makeSeg('p3', 'v3', 2.0, 5.5, 0.68, 0.75),
  ];
  const richUnused = [
    makeSeg('u1', 'v1', 10.0, 13.5, 0.81, 0.8),
    makeSeg('u2', 'v2', 12.0, 15.5, 0.79, 0.9),
    makeSeg('u3', 'v3', 14.0, 17.5, 0.74, 0.75),
  ];
  const pool = buildSeedPool(richPrimary, [...richPrimary, ...richUnused], {
    mode: 'story',
    durationsById,
    musicBeatMap: beatMap,
  });
  let maxPairSimilarity = 0;
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      maxPairSimilarity = Math.max(
        maxPairSimilarity,
        computeTimelineSimilarity(pool[i].segments, pool[j].segments)
      );
    }
  }
  results.push({
    name: 'rich candidate pool builds 3..4 distinct non-duplicate seeds',
    ok: pool.length >= 3 && pool.length <= MAX_SEED_POOL_SIZE && maxPairSimilarity <= 0.88,
    got: { count: pool.length, maxPairSimilarity: Math.round(maxPairSimilarity * 100) / 100 },
    expect: '3..4 seeds with pairwise similarity <= 0.88',
  });

  // 4) Short single-clip video gracefully collapses without fabricating duplicate seeds
  const tinyClip = [makeSeg('tiny1', 'vshort', 0.2, 2.4, 0.8, 0.7)];
  const tinyPool = buildSeedPool(tinyClip, tinyClip, {
    mode: 'story',
    durationsById: { vshort: 2.6 },
  });
  results.push({
    name: 'short single-clip footage collapses honestly without fake duplicate seeds',
    ok: tinyPool.length === 1 && tinyPool[0].segments.length === 1,
    got: tinyPool.length,
    expect: 1,
  });

  return results;
}
