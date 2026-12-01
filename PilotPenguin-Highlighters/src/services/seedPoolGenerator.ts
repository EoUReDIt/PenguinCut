// src/services/seedPoolGenerator.ts
// Generates a bounded pool of up to 4 genuinely distinct, reasonable highlight edits
// instantaneously from the already-analyzed candidate pool (zero extra AI API calls).
// Pure deterministic functions so eval-highlights.mjs can verify invariants without DOM.

import type {
  HighlightMode,
  HighlightSeedVariation,
  HighlightSegment,
  MusicBeatSummary,
  SeedStrategyKey,
} from '../types/video.ts';
import { fitSegmentsToTarget } from './highlightPolicy.ts';
import { snapSegmentsToMusicBeats } from './musicBeatAnalysis.ts';

export const MAX_SEED_POOL_SIZE = 4;

const round1 = (x: number) => Math.round(x * 10) / 10;

const scoreOf = (s: HighlightSegment) =>
  typeof s.score === 'number' && Number.isFinite(s.score) ? Math.max(0, Math.min(1, s.score)) : 0.5;

const clipInterestOf = (s: HighlightSegment) =>
  typeof s.clipInterest === 'number' && Number.isFinite(s.clipInterest)
    ? Math.max(0, Math.min(1, s.clipInterest))
    : 0.5;

export interface SeedPoolOptions {
  mode: HighlightMode;
  durationsById: Readonly<Record<string, number>>;
  targetTotalSec?: number;
  /** Optional sort order comparator (e.g. chronological recorded time) */
  sortSegments?: (segments: HighlightSegment[]) => HighlightSegment[];
  /** Optional music beat/peak map for music-assisted snapping */
  musicBeatMap?: MusicBeatSummary | null;
  /** Optional intro duration offset in seconds for music beat alignment */
  introDurationSec?: number;
}

interface SeedBlueprint {
  strategyKey: SeedStrategyKey;
  label: string;
  rationale: string;
  musicRationale: string;
  segments: HighlightSegment[];
  beatSyncCount: number;
}

function cloneSegments(list: ReadonlyArray<HighlightSegment>, suffix?: string): HighlightSegment[] {
  return list.map((s) => ({
    ...s,
    id: suffix ? `${s.id}_${suffix}` : s.id,
  }));
}

function segmentOverlapSec(a: HighlightSegment, b: HighlightSegment): number {
  if (a.sourceVideoId !== b.sourceVideoId) return 0;
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  return Math.max(0, end - start);
}

/**
 * Computes how similar two edits are (0 = completely different, 1 = identical).
 * Combines source-interval overlap ratio with cut sequence order similarity.
 */
export function computeTimelineSimilarity(
  a: ReadonlyArray<HighlightSegment>,
  b: ReadonlyArray<HighlightSegment>
): number {
  if (a.length === 0 && b.length === 0) return 1;
  if (a.length === 0 || b.length === 0) return 0;

  const totalA = a.reduce((sum, s) => sum + Math.max(0.1, s.duration), 0);
  const totalB = b.reduce((sum, s) => sum + Math.max(0.1, s.duration), 0);

  let overlap = 0;
  for (const sa of a) {
    for (const sb of b) {
      overlap += segmentOverlapSec(sa, sb);
    }
  }
  const union = Math.max(0.1, totalA + totalB - overlap);
  const intervalJaccard = Math.min(1, overlap / union);

  // Order similarity: check if first cut & relative sequence match
  const maxLen = Math.max(a.length, b.length);
  let samePos = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (
      a[i].sourceVideoId === b[i].sourceVideoId &&
      Math.abs(a[i].start - b[i].start) <= 0.35 &&
      Math.abs(a[i].end - b[i].end) <= 0.35
    ) {
      samePos += 1;
    }
  }
  const orderRatio = samePos / maxLen;

  return intervalJaccard * 0.72 + orderRatio * 0.28;
}

/**
 * Computes leftover unused candidates not overlapping the chosen timeline segments.
 */
function deriveUnusedPool(
  chosen: ReadonlyArray<HighlightSegment>,
  allCandidates: ReadonlyArray<HighlightSegment>
): HighlightSegment[] {
  const unused: HighlightSegment[] = [];
  for (const cand of allCandidates) {
    const overlapsChosen = chosen.some(
      (s) =>
        s.sourceVideoId === cand.sourceVideoId &&
        segmentOverlapSec(s, cand) > Math.min(s.duration, cand.duration) * 0.35
    );
    if (!overlapsChosen) {
      unused.push({ ...cand });
    }
  }
  return unused;
}

/**
 * Tightens cut lengths slightly around the center/peak to create snappier rhythm
 * while respecting mode minimum durations and video bounds.
 */
function tightenPacing(
  segments: ReadonlyArray<HighlightSegment>,
  mode: HighlightMode,
  durationsById: Readonly<Record<string, number>>,
  factor: number
): HighlightSegment[] {
  const minDur = mode === 'quick-cut' ? 0.7 : 1.5;
  return segments.map((seg) => {
    const targetDur = Math.max(minDur, round1(seg.duration * factor));
    if (targetDur >= seg.duration - 0.15) return { ...seg };
    const trimTotal = seg.duration - targetDur;
    // Trim slightly more from the trailing tail than the opening reaction
    const newStart = round1(seg.start + trimTotal * 0.35);
    const srcDur = durationsById[seg.sourceVideoId] ?? seg.end;
    const newEnd = round1(Math.min(srcDur, newStart + targetDur));
    const finalDur = round1(newEnd - newStart);
    if (finalDur < minDur - 1e-6) return { ...seg };
    return {
      ...seg,
      start: newStart,
      end: newEnd,
      duration: finalDur,
    };
  });
}

/**
 * Shifts a segment to a non-overlapping nearby window inside the same source video when
 * there are no spare unused AI candidates for that clip (only if the video has ample room).
 */
function buildAlternateWindowForSegment(
  seg: HighlightSegment,
  srcDur: number,
  occupied: ReadonlyArray<HighlightSegment>,
  mode: HighlightMode
): HighlightSegment | null {
  const minDur = mode === 'quick-cut' ? 0.8 : 1.5;
  if (!Number.isFinite(srcDur) || srcDur < seg.duration * 2.1 || seg.duration < minDur) {
    return null;
  }

  const desiredDur = Math.min(seg.duration, Math.max(minDur, round1(seg.duration * 0.9)));
  const candidates: Array<[number, number]> = [
    [round1(seg.end + 0.6), round1(seg.end + 0.6 + desiredDur)],
    [round1(seg.start - 0.6 - desiredDur), round1(seg.start - 0.6)],
    [round1(srcDur * 0.65 - desiredDur / 2), round1(srcDur * 0.65 + desiredDur / 2)],
    [round1(srcDur * 0.25 - desiredDur / 2), round1(srcDur * 0.25 + desiredDur / 2)],
  ];

  for (const [start, end] of candidates) {
    if (start < 0 || end > srcDur || end - start < minDur) continue;
    const collides = occupied.some(
      (o) => o.sourceVideoId === seg.sourceVideoId && start < o.end - 0.1 && o.start < end - 0.1
    );
    if (!collides) {
      return {
        ...seg,
        id: `${seg.id}_alt`,
        start,
        end,
        duration: round1(end - start),
      };
    }
  }
  return null;
}

function finalizeCandidateList(
  segments: HighlightSegment[],
  opts: SeedPoolOptions,
  snapConfig?: { beatStride: number; preferPeaks: boolean; snapWindowSec: number }
): { segments: HighlightSegment[]; beatSyncCount: number } {
  let list = segments.map((s) => ({ ...s }));
  if (opts.targetTotalSec && opts.targetTotalSec > 0 && list.length > 0) {
    list = fitSegmentsToTarget(list, opts.durationsById, opts.targetTotalSec, opts.mode);
  }
  let beatSyncCount = 0;
  if (opts.musicBeatMap && snapConfig && list.length > 1) {
    const snapped = snapSegmentsToMusicBeats(list, opts.musicBeatMap, {
      mode: opts.mode,
      durationsById: opts.durationsById,
      targetTotalSec: opts.targetTotalSec,
      timelineOffsetSec: opts.introDurationSec ?? 0,
      beatStride: snapConfig.beatStride,
      preferPeaks: snapConfig.preferPeaks,
      snapWindowSec: snapConfig.snapWindowSec,
    });
    list = snapped.segments;
    beatSyncCount = snapped.snappedCount;
  }
  return { segments: list, beatSyncCount };
}

/**
 * Builds up to 4 distinct, non-duplicate highlight variations from the analyzed clip pool.
 * Seed 1 is always the primary balanced cut. Seeds 2–4 explore distinct editorial angles
 * and are only included when they meaningfully differ from already-accepted variations.
 */
export function buildSeedPool(
  primarySegments: ReadonlyArray<HighlightSegment>,
  allCandidates: ReadonlyArray<HighlightSegment>,
  opts: SeedPoolOptions
): HighlightSeedVariation[] {
  if (primarySegments.length === 0) return [];

  const combinedCandidates: HighlightSegment[] = [];
  const seenIds = new Set<string>();
  for (const seg of [...primarySegments, ...allCandidates]) {
    if (!seenIds.has(seg.id)) {
      seenIds.add(seg.id);
      combinedCandidates.push({ ...seg });
    }
  }

  const sortIfEnabled = (list: HighlightSegment[]) =>
    opts.sortSegments ? opts.sortSegments(list) : list;

  const blueprints: SeedBlueprint[] = [];

  // ── Seed 1: Balanced Story (primary cut, optionally gently beat-aligned) ──
  const seed1Final = opts.musicBeatMap
    ? snapSegmentsToMusicBeats(primarySegments, opts.musicBeatMap, {
        mode: opts.mode,
        durationsById: opts.durationsById,
        targetTotalSec: opts.targetTotalSec,
        timelineOffsetSec: opts.introDurationSec ?? 0,
        beatStride: 1,
        preferPeaks: true,
        snapWindowSec: 0.4,
      })
    : { segments: cloneSegments(primarySegments), snappedCount: 0 };

  blueprints.push({
    strategyKey: 'balanced',
    label: '균형 스토리',
    rationale: '전체 흐름과 다양한 장면을 고르게 담은 기본 편집이에요',
    musicRationale: '전체 흐름을 유지하면서 전환을 음악 비트에 자연스럽게 맞췄어요',
    segments: seed1Final.segments,
    beatSyncCount: seed1Final.snappedCount,
  });

  // ── Seed 2: High-Energy Rhythm (top scores + tighter beat/peak-driven pacing) ──
  const hasMultipleCandidates = combinedCandidates.length > primarySegments.length || primarySegments.length >= 2;
  const hasMusicBeats = Boolean(opts.musicBeatMap && opts.musicBeatMap.beatTimesSec.length > 0);
  const targetRef =
    opts.targetTotalSec && opts.targetTotalSec > 0
      ? opts.targetTotalSec
      : primarySegments.reduce((s, x) => s + x.duration, 0);

  if (hasMultipleCandidates || hasMusicBeats) {
    const rankedByEnergy = [...combinedCandidates].sort(
      (a, b) =>
        scoreOf(b) * 0.75 +
        clipInterestOf(b) * 0.25 -
        (scoreOf(a) * 0.75 + clipInterestOf(a) * 0.25)
    );
    const tightenedEnergy = tightenPacing(rankedByEnergy, opts.mode, opts.durationsById, 0.78);
    const energyPicked: HighlightSegment[] = [];
    let energySum = 0;
    const energyCap = targetRef * 1.05;
    for (const cand of tightenedEnergy) {
      if (energyPicked.length > 0 && energySum + cand.duration > energyCap) continue;
      const collides = energyPicked.some((e) => segmentOverlapSec(e, cand) > 0.15);
      if (collides) continue;
      energyPicked.push(cand);
      energySum += cand.duration;
      if (energySum >= targetRef * 0.92 && energyPicked.length >= Math.min(3, primarySegments.length)) {
        break;
      }
    }
    const seed2Sorted = sortIfEnabled(
      energyPicked.length > 0
        ? energyPicked
        : tightenPacing(primarySegments, opts.mode, opts.durationsById, 0.78)
    );
    const seed2Final = finalizeCandidateList(seed2Sorted, opts, {
      beatStride: 1,
      preferPeaks: true,
      snapWindowSec: 0.55,
    });

    blueprints.push({
      strategyKey: 'high-energy',
      label: '하이텐션 리듬',
      rationale: '점수가 가장 높은 핵심 순간 위주로 컷을 짧고 박진감 있게 엮었어요',
      musicRationale: '강렬한 에너지 피크와 빠른 비트에 맞춰 템포를 끌어올렸어요',
      segments: seed2Final.segments,
      beatSyncCount: seed2Final.beatSyncCount,
    });
  }

  // ── Seed 3: Alternate Takes (favors unused candidates & secondary moments) ──
  const unusedFromSeed1 = deriveUnusedPool(seed1Final.segments, combinedCandidates);
  const altPicked: HighlightSegment[] = [];
  let altSum = 0;

  if (unusedFromSeed1.length > 0) {
    // Prioritize unused candidates first, then fill any remaining budget with top primary cuts
    const sortedUnused = [...unusedFromSeed1].sort((a, b) => scoreOf(b) - scoreOf(a));
    for (const u of sortedUnused) {
      if (altPicked.length > 0 && altSum + u.duration > targetRef * 1.05) continue;
      if (altPicked.some((e) => segmentOverlapSec(e, u) > 0.15)) continue;
      altPicked.push(u);
      altSum += u.duration;
    }
    const primaryByScore = [...primarySegments].sort((a, b) => scoreOf(b) - scoreOf(a));
    for (const p of primaryByScore) {
      if (altSum >= targetRef * 0.95) break;
      if (altPicked.some((e) => segmentOverlapSec(e, p) > 0.15)) continue;
      if (altSum + p.duration > targetRef * 1.08 && altPicked.length > 0) continue;
      altPicked.push({ ...p });
      altSum += p.duration;
    }
  } else {
    // No unused candidates: try alternate non-overlapping windows inside longer source videos
    const occupied = [...seed1Final.segments];
    for (const seg of seed1Final.segments) {
      const srcDur = opts.durationsById[seg.sourceVideoId] ?? seg.end;
      const altWin = buildAlternateWindowForSegment(seg, srcDur, occupied, opts.mode);
      if (altWin) {
        altPicked.push(altWin);
        occupied.push(altWin);
      } else {
        altPicked.push({ ...seg });
      }
    }
  }

  const seed3Sorted = sortIfEnabled(altPicked);
  const seed3Final = finalizeCandidateList(seed3Sorted, opts, {
    beatStride: 2,
    preferPeaks: false,
    snapWindowSec: 0.45,
  });

  blueprints.push({
    strategyKey: 'alternate-takes',
    label: '다른 장면 조합',
    rationale: '미사용 후보와 다른 구간을 우선 배치해 색다른 각도로 구성했어요',
    musicRationale: '미사용 후보와 다른 구간을 넓은 마디 비트에 맞춰 부드럽게 엮었어요',
    segments: seed3Final.segments,
    beatSyncCount: seed3Final.beatSyncCount,
  });

  // ── Seed 4: Hook-First Montage (leads with strongest climax as cold open) ──
  const hookBase = seed1Final.segments.map((s) => ({ ...s }));
  if (hookBase.length >= 2) {
    let bestIdx = 0;
    for (let i = 1; i < hookBase.length; i++) {
      const sCur = scoreOf(hookBase[i]);
      const sBest = scoreOf(hookBase[bestIdx]);
      if (sCur > sBest + 0.02 || (Math.abs(sCur - sBest) <= 0.02 && i > 0 && bestIdx === 0)) {
        bestIdx = i;
      }
    }
    // If best cut is already first, promote the second-strongest or last climax to create a distinct opening hook
    if (bestIdx === 0 && hookBase.length >= 2) {
      let secondIdx = 1;
      for (let i = 2; i < hookBase.length; i++) {
        if (scoreOf(hookBase[i]) >= scoreOf(hookBase[secondIdx])) secondIdx = i;
      }
      bestIdx = secondIdx;
    }
    const [hookCut] = hookBase.splice(bestIdx, 1);
    const tightenedRest = tightenPacing(hookBase, opts.mode, opts.durationsById, 0.9);
    const seed4Ordered = [hookCut, ...tightenedRest];
    const seed4Final = finalizeCandidateList(seed4Ordered, opts, {
      beatStride: 1,
      preferPeaks: true,
      snapWindowSec: 0.5,
    });

    blueprints.push({
      strategyKey: 'hook-first',
      label: '하이라이트 선공개',
      rationale: '가장 임팩트 있는 장면을 맨 앞에 배치해 초반 몰입감을 높였어요',
      musicRationale: '가장 강한 장면을 오프닝 훅으로 배치하고 비트에 맞춰 전개해요',
      segments: seed4Final.segments,
      beatSyncCount: seed4Final.beatSyncCount,
    });
  }

  // ── Deduplicate near-identical seeds so short footage never shows fake clones ──
  const accepted: HighlightSeedVariation[] = [];
  const hasMusic = Boolean(opts.musicBeatMap && opts.musicBeatMap.beatTimesSec.length > 0);

  for (const bp of blueprints) {
    if (accepted.length >= MAX_SEED_POOL_SIZE) break;
    if (bp.segments.length === 0) continue;

    if (accepted.length > 0) {
      const tooSimilar = accepted.some(
        (existing) => computeTimelineSimilarity(existing.segments, bp.segments) > 0.88
      );
      if (tooSimilar) continue;
    }

    const slotIndex = accepted.length;
    const useMusicCopy = hasMusic && bp.beatSyncCount > 0;
    accepted.push({
      id: `seed-${slotIndex + 1}-${bp.strategyKey}`,
      slotIndex,
      strategyKey: bp.strategyKey,
      label: bp.label,
      rationale: useMusicCopy ? bp.musicRationale : bp.rationale,
      segments: bp.segments,
      unusedSegments: deriveUnusedPool(bp.segments, combinedCandidates),
      beatSyncCount: bp.beatSyncCount > 0 ? bp.beatSyncCount : undefined,
      isUserEdited: false,
    });
  }

  return accepted;
}
