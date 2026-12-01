// src/services/highlightPolicy.ts
// 제안 0006: 완성 영상 전체 목표 길이(30초~3분)를 기준으로 컷 길이/개수/예산을 정하는 단일 정책 모듈.
// - 'auto'는 기존(베이스라인) 동작을 그대로 유지한다.
// - 숫자 목표가 있으면 영상별 예산을 배분하고, 프롬프트·검증기·후처리(fitSegmentsToTarget)가 같은 정책을 읽는다.
import type { HighlightMode, HighlightSegment } from '../types/video.ts';

export type TargetLength = 'auto' | 30 | 60 | 90 | 120 | 180;

export const TARGET_LENGTH_OPTIONS: readonly TargetLength[] = ['auto', 30, 60, 90, 120, 180];
export const TARGET_LENGTH_STORAGE_KEY = 'penguincut_target_length_v1';
/** 소유자 결정(2026-11-29): 완성 영상은 30초~3분. 기본값은 60초. */
export const DEFAULT_TARGET_LENGTH: TargetLength = 60;
export const MIN_TARGET_SEC = 30;
export const MAX_TARGET_SEC = 180;

/** 영상 한 개가 목표 예산으로 내줄 수 있는 최대 비율 (원본을 통째로 쓰지 않도록) */
const STORY_CAP_RATIO = 0.92;
/** 1초 컷은 컷 사이 간격(≥1.5초)이 필요하므로 원본의 약 38%까지만 채울 수 있다. */
const QUICK_CUT_CAP_RATIO = 0.38;
const MIN_VIDEO_BUDGET = 1.5;
const MIN_FIT_CUT = 1.5;

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function normalizeTargetLength(value: unknown): TargetLength {
  if (value === 'auto') return 'auto';
  const num = typeof value === 'string' ? Number(value) : value;
  return (TARGET_LENGTH_OPTIONS as readonly unknown[]).includes(num)
    ? (num as TargetLength)
    : DEFAULT_TARGET_LENGTH;
}

export function getStoredTargetLength(): TargetLength {
  try {
    const saved = localStorage.getItem(TARGET_LENGTH_STORAGE_KEY);
    if (saved) return normalizeTargetLength(saved);
  } catch {
    // localStorage를 쓸 수 없는 환경은 기본값 사용
  }
  return DEFAULT_TARGET_LENGTH;
}

export function setStoredTargetLength(value: TargetLength): void {
  try {
    localStorage.setItem(TARGET_LENGTH_STORAGE_KEY, String(value));
  } catch {
    // ignore
  }
}

/** 'auto'면 undefined (베이스라인 동작), 숫자면 30~180초로 고정 */
export function resolveTargetSeconds(value: TargetLength): number | undefined {
  if (value === 'auto') return undefined;
  return clamp(value, MIN_TARGET_SEC, MAX_TARGET_SEC);
}

const capRatioFor = (mode: HighlightMode) =>
  mode === 'quick-cut' ? QUICK_CUT_CAP_RATIO : STORY_CAP_RATIO;

/** 영상 한 개가 완성 영상에 기여할 수 있는 최대 길이(초). allocateVideoBudgets·fitSegmentsToTarget와 같은 상한 */
export function clipCapSec(duration: number, mode: HighlightMode): number {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 0;
  return d > 0 ? Math.max(Math.min(d, MIN_VIDEO_BUDGET), d * capRatioFor(mode)) : 0;
}

/**
 * 전체 목표 길이를 영상 길이에 비례해 영상별 예산(초)으로 나눈다 (water-filling).
 * 원본 길이가 부족하면 각 영상의 상한(cap)까지만 채운다 — 원본보다 긴 영상은 만들 수 없다.
 */
export function allocateVideoBudgets(
  videos: ReadonlyArray<{ id: string; duration: number }>,
  targetSec: number,
  mode: HighlightMode
): Record<string, number> {
  const ratio = capRatioFor(mode);
  const items = videos.map((v) => {
    const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    return { id: v.id, duration: d, cap: Math.max(Math.min(d, MIN_VIDEO_BUDGET), d * ratio) };
  });
  const budgets: Record<string, number> = {};
  let remaining = targetSec;
  let open = items.filter((i) => i.duration > 0);
  for (const i of items) budgets[i.id] = 0;

  while (open.length > 0 && remaining > 0.05) {
    const weight = open.reduce((s, i) => s + i.duration, 0);
    if (weight <= 0) break;
    const saturated = open.filter((i) => (remaining * i.duration) / weight >= i.cap - budgets[i.id]);
    if (saturated.length === 0) {
      for (const i of open) budgets[i.id] += (remaining * i.duration) / weight;
      remaining = 0;
      break;
    }
    for (const i of saturated) {
      remaining -= i.cap - budgets[i.id];
      budgets[i.id] = i.cap;
    }
    open = open.filter((i) => !saturated.includes(i));
  }

  for (const i of items) {
    budgets[i.id] = i.duration > 0 ? round1(Math.max(Math.min(i.duration, MIN_VIDEO_BUDGET), budgets[i.id])) : 0;
  }
  return budgets;
}

export interface SegmentPolicy {
  minInterval: number;
  maxInterval: number;
  minCount: number;
  maxCount: number;
  minBudget: number;
  maxBudget: number;
  /** 이 길이를 넘는 구간은 trimTo로 중앙 기준 트리밍 */
  trimAbove: number;
  trimTo: number;
  /** 영상당 총 컷 길이 상한 */
  maxAllowedTotal: number;
}

/** 영상 한 개의 목표 예산(budget)과 원본 길이(duration)에서 컷 정책을 계산한다. */
export function getTargetSegmentPolicy(
  budget: number,
  duration: number,
  mode: HighlightMode
): SegmentPolicy {
  const d = Math.max(0.2, duration);
  const b = clamp(budget, Math.min(d, MIN_VIDEO_BUDGET), d);

  if (mode === 'quick-cut') {
    const count = clamp(Math.round(b / 1.0), 1, 60);
    return {
      minInterval: 0.8,
      maxInterval: 1.3,
      minCount: Math.max(1, Math.floor(count * 0.8)),
      maxCount: count,
      minBudget: round1(b * 0.85),
      maxBudget: round1(Math.min(d, b * 1.1)),
      trimAbove: 1.6,
      trimTo: 1.0,
      maxAllowedTotal: round1(Math.min(d, Math.max(2, b * 1.2))),
    };
  }

  const maxInterval = round1(clamp(b / 2, 4.5, 20));
  const minInterval = round1(clamp(maxInterval * 0.4, 1.5, 8));
  const minCount = Math.max(1, Math.ceil(b / maxInterval));
  return {
    minInterval,
    maxInterval,
    minCount,
    maxCount: Math.max(minCount, Math.min(12, Math.ceil(b / minInterval))),
    minBudget: round1(b * 0.85),
    maxBudget: round1(Math.min(d * 0.95, b * 1.1)),
    trimAbove: round1(maxInterval * 1.25),
    trimTo: maxInterval,
    maxAllowedTotal: round1(Math.min(d, Math.max(3.5, b * 1.2))),
  };
}

const withBounds = (seg: HighlightSegment, start: number, end: number): HighlightSegment => {
  const s = round1(start);
  const e = round1(end);
  return { ...seg, start: s, end: e, duration: round1(e - s) };
};

const totalOf = (segs: ReadonlyArray<HighlightSegment>) => segs.reduce((s, x) => s + x.duration, 0);

/**
 * 영상 전체 후처리: 모든 영상의 컷을 합친 길이를 목표(±5%)에 맞춘다.
 * - 너무 길면: 긴 컷부터 비례 축소(최소 1.5초) → 그래도 길면 가장 짧은 컷 제거 (영상당 최소 1컷 유지)
 * - 너무 짧으면(story만): 원본/이웃 컷 경계 안에서 좌우 대칭 확장 (최대 3회)
 * 컷 순서·id·자막은 그대로 둔다.
 */
export function fitSegmentsToTarget(
  segments: ReadonlyArray<HighlightSegment>,
  durationsById: Readonly<Record<string, number>>,
  requestedTargetSec: number,
  mode: HighlightMode
): HighlightSegment[] {
  let result = segments.map((s) => ({ ...s }));
  if (result.length === 0 || !(requestedTargetSec > 0)) return result;
  // 원본이 목표보다 짧으면 allocateVideoBudgets와 같은 상한(영상별 cap 합)까지만 채운다.
  // (제안 0005 하니스가 발견: 상한이 없으면 180초 목표에서 원본 전체를 그대로 이어 붙였다)
  const ratio = capRatioFor(mode);
  const footageCap = Object.values(durationsById).reduce(
    (s, d) => s + (Number.isFinite(d) && d > 0 ? Math.max(Math.min(d, MIN_VIDEO_BUDGET), d * ratio) : 0),
    0
  );
  const targetSec = footageCap > 0 ? Math.min(requestedTargetSec, footageCap) : requestedTargetSec;
  const upper = targetSec * 1.05;
  const lower = targetSec * 0.95;

  if (totalOf(result) > upper) {
    // 1) 비례 축소 (1초 컷은 길이를 유지하고 제거만 한다)
    if (mode !== 'quick-cut') {
      const shrinkable = result.reduce((s, x) => s + Math.max(0, x.duration - MIN_FIT_CUT), 0);
      const excess = totalOf(result) - targetSec;
      if (shrinkable > 0) {
        const factor = Math.min(1, excess / shrinkable);
        result = result.map((seg) => {
          const cut = Math.max(0, seg.duration - MIN_FIT_CUT) * factor;
          if (cut <= 0) return seg;
          return withBounds(seg, seg.start + cut / 2, seg.end - cut / 2);
        });
      }
    }
    // 2) 가장 짧은 컷 제거 (영상당 최소 1컷 유지)
    while (totalOf(result) > upper) {
      const counts = new Map<string, number>();
      for (const s of result) counts.set(s.sourceVideoId, (counts.get(s.sourceVideoId) ?? 0) + 1);
      let dropIdx = -1;
      for (let i = 0; i < result.length; i++) {
        if ((counts.get(result[i].sourceVideoId) ?? 0) <= 1) continue;
        if (dropIdx < 0 || result[i].duration < result[dropIdx].duration) dropIdx = i;
      }
      if (dropIdx < 0) break;
      result.splice(dropIdx, 1);
    }
    return result;
  }

  if (mode === 'quick-cut' || totalOf(result) >= lower) return result;

  // 너무 짧음: story 컷을 대칭 확장
  for (let pass = 0; pass < 3 && totalOf(result) < lower; pass++) {
    const deficit = targetSec - totalOf(result);
    const perSeg = deficit / result.length;
    result = result.map((seg) => {
      const srcDuration = durationsById[seg.sourceVideoId] ?? seg.end;
      const siblings = result
        .filter((o) => o.sourceVideoId === seg.sourceVideoId && o.id !== seg.id)
        .map((o) => ({ start: o.start, end: o.end }));
      const leftBound = Math.max(0, ...siblings.filter((o) => o.end <= seg.start).map((o) => o.end));
      const rightBound = Math.min(srcDuration, ...siblings.filter((o) => o.start >= seg.end).map((o) => o.start));
      const roomLeft = Math.max(0, seg.start - leftBound);
      const roomRight = Math.max(0, rightBound - seg.end);
      let addLeft = Math.min(roomLeft, perSeg / 2);
      let addRight = Math.min(roomRight, perSeg / 2);
      // 한쪽이 막히면 남는 만큼 반대쪽으로 넘긴다
      addRight = Math.min(roomRight, addRight + (perSeg / 2 - addLeft));
      addLeft = Math.min(roomLeft, addLeft + (perSeg / 2 - addRight));
      if (addLeft + addRight < 0.05) return seg;
      // 반올림으로 이웃 컷/원본 경계를 넘지 않도록 안쪽으로 맞춘다
      const start = Math.max(leftBound, Math.ceil((seg.start - addLeft) * 10) / 10);
      const end = Math.min(rightBound, Math.floor((seg.end + addRight) * 10) / 10);
      return end > start ? withBounds(seg, start, end) : seg;
    });
  }
  return result;
}

/**
 * 컷 경계 후처리(0007 스냅, 0008 음성 회피)용 목표 길이 보호.
 * 처리 전 합계가 목표 ±5% 안이었는데 처리 후 밖으로 나갔다면, 길이 변화가 큰 컷부터
 * 원래 값으로 되돌려 다시 범위 안에 들어오게 한다. `out`을 직접 고치고 되돌린 인덱스를 돌려준다.
 */
export function restoreTargetBand(
  out: HighlightSegment[],
  originals: ReadonlyArray<Pick<HighlightSegment, 'start' | 'end' | 'duration'>>,
  changed: Iterable<number>,
  targetTotalSec: number | undefined
): number[] {
  if (!targetTotalSec || targetTotalSec <= 0) return [];
  const lower = targetTotalSec * 0.95;
  const upper = targetTotalSec * 1.05;
  const inBand = (t: number) => t >= lower - 1e-6 && t <= upper + 1e-6;
  if (!inBand(originals.reduce((sum, x) => sum + x.duration, 0))) return [];
  const byImpact = [...changed].sort(
    (a, b) => Math.abs(out[b].duration - originals[b].duration) - Math.abs(out[a].duration - originals[a].duration)
  );
  const reverted: number[] = [];
  for (const idx of byImpact) {
    if (inBand(totalOf(out))) break;
    out[idx] = { ...out[idx], start: originals[idx].start, end: originals[idx].end, duration: originals[idx].duration };
    reverted.push(idx);
  }
  return reverted;
}
