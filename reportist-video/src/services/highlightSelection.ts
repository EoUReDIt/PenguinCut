// src/services/highlightSelection.ts
// 제안 0010: 영상별 고정 몫 대신 프로젝트 전체에서 하이라이트를 고른다.
//   1) 흥미도(clipInterest)가 기준 이상인 영상은 최소 1컷 보장 (이야기 흐름 유지)
//   2) 남은 예산은 점수(score) 높은 후보부터 채운다 (영상별 상한 안에서)
//   3) 원래 순서(업로드 순 → 시간순)를 그대로 지킨다
// 순수 함수만 둔다 (DOM·네트워크 없음) → src/eval/selectionEval.ts가 검사한다.
import { clipCapSec } from './highlightPolicy.ts';
import type { HighlightMode, HighlightSegment } from '../types/video.ts';

export const BALANCE_CLIPS_STORAGE_KEY = 'penguincut_balance_clips_v1';

/** "영상마다 고르게 나누기": 켜면 기존(0006) 영상별 비례 예산 그대로 */
export function getStoredBalanceClips(): boolean {
  try {
    return globalThis.localStorage?.getItem(BALANCE_CLIPS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStoredBalanceClips(on: boolean): void {
  try {
    globalThis.localStorage?.setItem(BALANCE_CLIPS_STORAGE_KEY, on ? '1' : '0');
  } catch {
    // 저장 실패는 무시 (기본값 끔)
  }
}

/** 영상 전체 선택을 쓰는지: 목표 길이가 있고, 영상이 2개 이상이고, "고르게 나누기"가 꺼져 있을 때 */
export function shouldUseGlobalSelection(
  targetTotalSec: number | undefined,
  videoCount: number,
  balanceClips = getStoredBalanceClips()
): boolean {
  return !balanceClips && !!targetTotalSec && targetTotalSec > 0 && videoCount >= 2;
}

/** 후보 여유: 영상별 예산의 1.5배까지 후보를 받아 전체 선택이 고를 거리를 만든다 (영상 상한 이내) */
export const CANDIDATE_HEADROOM = 1.5;

export function candidateBudget(budget: number, duration: number, mode: HighlightMode): number {
  const cap = clipCapSec(duration, mode);
  if (!(budget > 0) || cap <= 0) return budget;
  return Math.round(Math.min(cap, Math.max(budget, budget * CANDIDATE_HEADROOM)) * 10) / 10;
}

export const DEFAULT_SCORE = 0.5;
export const FALLBACK_SCORE = 0.3;
/** 이 흥미도 미만인 영상은 1컷 보장을 받지 못한다 (점수 경쟁에서 이기면 들어갈 수는 있다) */
export const INTEREST_THRESHOLD = 0.35;
/** 영상 하나가 목표 길이에서 차지할 수 있는 최대 비율 (보장 영상이 2개 이상일 때) */
export const MAX_CLIP_SHARE = 0.7;

const scoreOf = (s: HighlightSegment) =>
  typeof s.score === 'number' && Number.isFinite(s.score) ? Math.max(0, Math.min(1, s.score)) : DEFAULT_SCORE;

export interface GlobalSelectionOptions {
  mode: HighlightMode;
  interestThreshold?: number;
  maxClipShare?: number;
}

export interface GlobalSelectionResult {
  selected: HighlightSegment[];
  unused: HighlightSegment[];
  /** 영상별 선택 합계(초) — 로그용 */
  secondsByClip: Record<string, number>;
  /** 1컷 보장을 받지 못해 아예 빠진 영상 */
  droppedClips: string[];
}

/**
 * 모든 영상의 후보 컷에서 목표 길이(±5%)에 맞게 고른다.
 * 후보 배열의 순서는 그대로 지킨다 (선택된 것만 남긴다). 실제 길이 맞춤은 뒤의 fitSegmentsToTarget이 한다.
 */
export function selectGlobal(
  candidates: ReadonlyArray<HighlightSegment>,
  durationsById: Readonly<Record<string, number>>,
  targetTotalSec: number,
  opts: GlobalSelectionOptions
): GlobalSelectionResult {
  const threshold = opts.interestThreshold ?? INTEREST_THRESHOLD;
  const clipIds = Array.from(new Set(candidates.map((c) => c.sourceVideoId)));
  const interestOf = new Map<string, number>();
  for (const id of clipIds) {
    const vals = candidates
      .filter((c) => c.sourceVideoId === id && typeof c.clipInterest === 'number' && Number.isFinite(c.clipInterest))
      .map((c) => c.clipInterest as number);
    interestOf.set(id, vals.length > 0 ? Math.max(0, Math.min(1, Math.max(...vals))) : DEFAULT_SCORE);
  }

  const footageCap = clipIds.reduce((s, id) => s + clipCapSec(durationsById[id] ?? 0, opts.mode), 0);
  const target = footageCap > 0 ? Math.min(targetTotalSec, footageCap) : targetTotalSec;
  const upper = target * 1.05;
  const lower = target * 0.95;

  // 보장 대상: 흥미도 기준 이상. 하나도 없으면 가장 흥미로운 영상 하나는 남긴다.
  let guaranteed = clipIds.filter((id) => (interestOf.get(id) ?? DEFAULT_SCORE) >= threshold);
  if (guaranteed.length === 0 && clipIds.length > 0) {
    guaranteed = [clipIds.reduce((best, id) => ((interestOf.get(id) ?? 0) > (interestOf.get(best) ?? 0) ? id : best))];
  }
  const share = guaranteed.length >= 2 ? (opts.maxClipShare ?? MAX_CLIP_SHARE) : 1;
  const capOf = (id: string) => Math.min(clipCapSec(durationsById[id] ?? 0, opts.mode) || Infinity, target * share);

  const chosen = new Set<number>();
  const secondsByClip: Record<string, number> = Object.fromEntries(clipIds.map((id) => [id, 0]));
  let total = 0;
  const take = (idx: number) => {
    chosen.add(idx);
    secondsByClip[candidates[idx].sourceVideoId] += candidates[idx].duration;
    total += candidates[idx].duration;
  };

  // 1) 보장: 영상마다 가장 점수 높은 후보 (같으면 긴 쪽)
  for (const id of guaranteed) {
    let best = -1;
    candidates.forEach((c, idx) => {
      if (c.sourceVideoId !== id) return;
      if (best < 0 || scoreOf(c) > scoreOf(candidates[best]) || (scoreOf(c) === scoreOf(candidates[best]) && c.duration > candidates[best].duration)) {
        best = idx;
      }
    });
    if (best >= 0) take(best);
  }

  // 2) 채우기: 점수 → 영상 흥미도 → 덜 채운 영상(예산 대비) 순. 점수가 모두 같으면 기존처럼 고르게 퍼진다.
  const rest = candidates.map((_, idx) => idx).filter((idx) => !chosen.has(idx));
  while (total < lower) {
    let pick = -1;
    let pickKey: [number, number, number] | null = null;
    for (const idx of rest) {
      if (chosen.has(idx)) continue;
      const c = candidates[idx];
      if (total + c.duration > upper) continue;
      if (secondsByClip[c.sourceVideoId] + c.duration > capOf(c.sourceVideoId) + 1e-6) continue;
      const fill = secondsByClip[c.sourceVideoId] / Math.max(1, clipCapSec(durationsById[c.sourceVideoId] ?? 0, opts.mode));
      const key: [number, number, number] = [scoreOf(c), interestOf.get(c.sourceVideoId) ?? DEFAULT_SCORE, -fill];
      if (!pickKey || key[0] > pickKey[0] || (key[0] === pickKey[0] && (key[1] > pickKey[1] || (key[1] === pickKey[1] && key[2] > pickKey[2])))) {
        pick = idx;
        pickKey = key;
      }
    }
    if (pick < 0) break;
    take(pick);
  }

  const selected: HighlightSegment[] = [];
  const unused: HighlightSegment[] = [];
  candidates.forEach((c, idx) => (chosen.has(idx) ? selected : unused).push({ ...c }));
  const droppedClips = clipIds.filter((id) => secondsByClip[id] <= 0);
  for (const id of Object.keys(secondsByClip)) secondsByClip[id] = Math.round(secondsByClip[id] * 10) / 10;
  return { selected, unused, secondsByClip, droppedClips };
}

/**
 * 쓰지 않은 후보를 타임라인에 다시 넣는다: 같은 영상 컷 사이의 시간순 자리에,
 * 같은 영상 컷이 없으면 맨 뒤에. 겹치는 컷이 있으면 넣지 않는다 (null).
 */
export function reinsertCandidate(
  segments: ReadonlyArray<HighlightSegment>,
  candidate: HighlightSegment
): HighlightSegment[] | null {
  const same = segments.filter((s) => s.sourceVideoId === candidate.sourceVideoId);
  if (same.some((s) => candidate.start < s.end && s.start < candidate.end)) return null;
  const out = [...segments];
  const afterIdx = out.reduce(
    (acc, s, idx) => (s.sourceVideoId === candidate.sourceVideoId && s.start < candidate.start ? idx : acc),
    -1
  );
  if (afterIdx >= 0) {
    out.splice(afterIdx + 1, 0, { ...candidate });
    return out;
  }
  const beforeIdx = out.findIndex((s) => s.sourceVideoId === candidate.sourceVideoId);
  out.splice(beforeIdx >= 0 ? beforeIdx : out.length, 0, { ...candidate });
  return out;
}
