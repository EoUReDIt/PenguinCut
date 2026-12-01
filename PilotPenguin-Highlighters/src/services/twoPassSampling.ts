// src/services/twoPassSampling.ts
// 제안 0009: 긴 영상(60초 초과, 스토리 모드)은 두 번에 나눠 분석한다.
//   1차(훑어보기): 전체 타임라인을 저해상도로 듬성듬성 → 모델이 유망한 구간 K개를 고른다.
//   2차(자세히): 고른 구간만 촘촘히 샘플링해 기존 스토리/긴 편집 프롬프트를 돌린다.
// 이 파일은 순수 함수만 둔다 (DOM·네트워크 없음) → src/eval/twoPassEval.ts가 검사한다.
import type { ExtractedFrame, HighlightMode } from '../types/video.ts';

export const TWO_PASS_STORAGE_KEY = 'penguincut_two_pass_sampling_v1';
/** 이 길이(초) 이하 영상은 기존 1회 분석 그대로 */
export const TWO_PASS_MIN_DURATION_SEC = 60;
/** 1차 프레임 너비(px). 기존 스토리 프레임(420px)보다 작게 */
export const COARSE_FRAME_WIDTH = 384;

export function getStoredTwoPassSampling(): boolean {
  try {
    return globalThis.localStorage?.getItem(TWO_PASS_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setStoredTwoPassSampling(on: boolean): void {
  try {
    globalThis.localStorage?.setItem(TWO_PASS_STORAGE_KEY, on ? '1' : '0');
  } catch {
    // 저장 실패는 무시 (기본값 켬)
  }
}

export function shouldUseTwoPassSampling(
  duration: number,
  highlightMode: HighlightMode,
  enabled = getStoredTwoPassSampling()
): boolean {
  return enabled && highlightMode === 'story' && Number.isFinite(duration) && duration > TWO_PASS_MIN_DURATION_SEC;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** 1차: N1 = clamp(길이/10초, 12, 32) (모바일은 최대 16) 프레임을 전체에 고르게 */
export function calculateCoarseTimestamps(duration: number, isMobile = false): number[] {
  const n = Math.max(12, Math.min(isMobile ? 16 : 32, Math.round(duration / 10)));
  const start = Math.max(0.3, duration * 0.01);
  const end = Math.max(start, Math.min(duration - 0.3, duration * 0.99));
  const step = n > 1 ? (end - start) / (n - 1) : 0;
  return Array.from({ length: n }, (_, i) => round1(start + i * step));
}

export interface ScanRegion {
  start: number;
  end: number;
  score: number;
  reason?: string;
}

/** 고를 구간 수 K: 기본 3, 긴 편집(0006 목표 길이)은 컷 수에 맞춰 최대 6 */
export function getRegionCount(targetMaxCount?: number): number {
  if (!targetMaxCount || targetMaxCount <= 0) return 3;
  return Math.max(3, Math.min(6, Math.ceil(targetMaxCount / 2)));
}

/** 구간 하나의 최소 길이(초): 2차에서 6~8장을 의미 있게 뿌릴 수 있도록 */
const MIN_REGION_SEC = 8;

/**
 * 모델의 1차 응답(`{"segments":[{start,end,score,reason}]}`)을 구간으로 정리한다.
 * 범위 밖·역순은 버리고, 짧은 구간은 중심 기준으로 늘리고, 겹치면 합친 뒤 점수 순 상위 K개.
 */
export function parseScanRegions(items: unknown[] | null | undefined, duration: number, k: number): ScanRegion[] {
  if (!Array.isArray(items) || duration <= 0) return [];
  const regions: ScanRegion[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const o = it as Record<string, unknown>;
    let start = Number(o.start);
    let end = Number(o.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (end < start) [start, end] = [end, start];
    start = Math.max(0, start);
    end = Math.min(duration, end);
    if (end - start < 0.1 && (start >= duration || end <= 0)) continue;
    const rawScore = Number(o.score);
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(1, rawScore)) : 0.5;
    regions.push({ start, end, score, reason: typeof o.reason === 'string' ? o.reason : undefined });
  }
  // 점수 순 상위 K개를 먼저 고른 뒤 늘리고 합친다 (합친 구간은 더 높은 점수를 갖는다)
  const top = regions.sort((a, b) => b.score - a.score).slice(0, k).map((r) => padRegion(r, MIN_REGION_SEC, duration));
  return mergeRegions(top);
}

function padRegion(r: ScanRegion, minLen: number, duration: number): ScanRegion {
  const len = r.end - r.start;
  if (len >= minLen || duration <= minLen) return { ...r, start: round1(r.start), end: round1(Math.min(duration, Math.max(r.end, r.start))) };
  const mid = (r.start + r.end) / 2;
  let start = mid - minLen / 2;
  let end = mid + minLen / 2;
  if (start < 0) {
    end -= start;
    start = 0;
  }
  if (end > duration) {
    start -= end - duration;
    end = duration;
  }
  return { ...r, start: round1(Math.max(0, start)), end: round1(Math.min(duration, end)) };
}

export function mergeRegions(regions: ScanRegion[]): ScanRegion[] {
  const sorted = [...regions].sort((a, b) => a.start - b.start);
  const out: ScanRegion[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end + 0.5) {
      last.end = Math.max(last.end, r.end);
      last.score = Math.max(last.score, r.score);
      if (!last.reason) last.reason = r.reason;
    } else {
      out.push({ ...r });
    }
  }
  return out;
}

/**
 * 긴 편집(0006): 구간 합이 목표 최대 예산의 1.3배보다 짧으면 모델이 목표를 채울 수 없다.
 * 각 구간을 비례로 양쪽에 넓혀(영상 범위 안) 합이 그 이상이 되게 한다.
 */
export function ensureRegionCoverage(regions: ScanRegion[], duration: number, maxBudgetSec?: number): ScanRegion[] {
  if (!maxBudgetSec || maxBudgetSec <= 0 || regions.length === 0) return regions;
  const need = Math.min(duration, maxBudgetSec * 1.3);
  let cur = regions.map((r) => ({ ...r }));
  for (let iter = 0; iter < 8; iter++) {
    const total = cur.reduce((s, r) => s + (r.end - r.start), 0);
    if (total >= need - 0.05) break;
    const grow = (need - total) / cur.length / 2 + 0.05;
    cur = mergeRegions(
      cur.map((r) => ({ ...r, start: round1(Math.max(0, r.start - grow)), end: round1(Math.min(duration, r.end + grow)) }))
    );
  }
  return cur;
}

/** 2차 프레임 상한: 데스크톱 36장, 모바일 18장 */
export function getFineFrameCap(isMobile = false): number {
  return isMobile ? 18 : 36;
}

/** 2차: 구간마다 N2 = 6~8장 (총량 상한 안에서) — 구간 길이에 비례해 나눈다 */
export function calculateRegionTimestamps(regions: ScanRegion[], isMobile = false): number[] {
  if (regions.length === 0) return [];
  const cap = getFineFrameCap(isMobile);
  const perRegion = Math.max(isMobile ? 4 : 6, Math.min(8, Math.floor(cap / regions.length)));
  const total = regions.reduce((s, r) => s + (r.end - r.start), 0) || 1;
  const budget = Math.min(cap, perRegion * regions.length);
  // 구간마다 최소 장수를 먼저 주고(총량이 상한을 넘지 않게), 나머지는 길이 비례 (구간당 최대 12장)
  const floorEach = Math.max(1, Math.min(4, Math.floor(budget / regions.length)));
  const spare = budget - floorEach * regions.length;
  const counts = regions.map((r) => Math.min(12, floorEach + Math.floor((spare * (r.end - r.start)) / total)));
  const out: number[] = [];
  regions.forEach((r, idx) => {
    const len = r.end - r.start;
    const n = counts[idx];
    const a = r.start + Math.min(0.2, len * 0.02);
    const b = r.end - Math.min(0.2, len * 0.02);
    const step = n > 1 ? (b - a) / (n - 1) : 0;
    for (let i = 0; i < n; i++) out.push(round1(a + i * step));
  });
  return Array.from(new Set(out)).sort((x, y) => x - y).slice(0, cap);
}

/**
 * 키프레임 디코더는 요청 시각에 가장 가까운 키프레임을 돌려주므로, 촘촘히 요청하면
 * 같은 키프레임이 여러 번 나올 수 있다. 0.25초 안의 중복은 하나만 남긴다.
 */
export function dedupeFrames(frames: ExtractedFrame[], minGapSec = 0.25): ExtractedFrame[] {
  const sorted = [...frames].sort((a, b) => a.timestamp - b.timestamp);
  const out: ExtractedFrame[] = [];
  for (const f of sorted) {
    const last = out[out.length - 1];
    if (last && (f.timestamp - last.timestamp < minGapSec || f.dataUrl === last.dataUrl)) continue;
    out.push(f);
  }
  return out;
}

/** 1차 결과 캐시 (같은 파일·모델·K로 다시 분석하면 1차를 건너뛴다). 탭이 살아 있는 동안만 */
const scanCache = new Map<string, ScanRegion[]>();
const SCAN_CACHE_LIMIT = 50;

export function scanCacheKey(parts: { fileKey: string; model: string; k: number; userPrompt?: string }): string {
  const promptPart = parts.userPrompt?.trim() ? `|p:${parts.userPrompt.trim().slice(0, 120)}` : '';
  return `${parts.fileKey}|${parts.model}|k${parts.k}${promptPart}`;
}

export function getCachedScan(key: string): ScanRegion[] | undefined {
  const hit = scanCache.get(key);
  return hit ? hit.map((r) => ({ ...r })) : undefined;
}

export function setCachedScan(key: string, regions: ScanRegion[]): void {
  if (scanCache.size >= SCAN_CACHE_LIMIT) {
    const oldest = scanCache.keys().next().value;
    if (oldest !== undefined) scanCache.delete(oldest);
  }
  scanCache.set(key, regions.map((r) => ({ ...r })));
}

export function clearScanCache(): void {
  scanCache.clear();
}

/** 1차(훑어보기) 프롬프트: 가벼운 지시 + 기존 응답 형식(segments)을 재사용해 전송 계층 검증을 그대로 통과시킨다 */
export function buildScanPrompt(params: {
  frameCount: number;
  videoName: string;
  duration: number;
  k: number;
  userPrompt?: string;
}): string {
  const { frameCount, videoName, duration, k, userPrompt } = params;
  const cleanPrompt = userPrompt?.trim().slice(0, 300);
  const directionNote = cleanPrompt
    ? `\n\nUSER CLIPPING DIRECTION (HIGH PRIORITY):\n${cleanPrompt}\nPrioritize regions matching this direction and avoid regions the user wants excluded.`
    : '';
  return `You are scanning a long video to find where the best moments are.
We have extracted ${frameCount} low-resolution keyframes spread evenly across the video "${videoName}" (Total Duration: ${duration} seconds).
Each keyframe is labeled with its exact timestamp in seconds.

YOUR OBJECTIVE:
Pick the ${k} most promising REGIONS of the timeline for a highlight edit: expressive faces, action, reactions, scenery changes, or story moments.
Skip idle, dark, blurry, or repetitive stretches.${directionNote}

RULES:
1. Return ${k} regions (fewer only if the video truly has fewer interesting parts). NEVER return an empty 'segments' array.
2. Each region is a time range [start, end] in seconds that roughly spans the interesting part (typically 10-60 seconds). Use the keyframe timestamps as anchors.
3. Regions MUST NOT overlap.
4. 'score' is 0.0-1.0: how strong the region is for a highlight.
5. 'reason' is a few words.
6. Output MUST BE strictly valid JSON with NO commentary or markdown formatting.

Format:
{
  "segments": [
    {"start": 42.0, "end": 75.0, "score": 0.9, "reason": "kids jumping into the pool"}
  ]
}`;
}

/** 2차 프롬프트에 덧붙이는 안내 (프레임이 일부 구간에서만 왔음을 알린다) */
export function buildRegionNote(regions: ScanRegion[]): string {
  const list = regions.map((r) => `${r.start.toFixed(1)}s-${r.end.toFixed(1)}s`).join(', ');
  return `These keyframes were sampled densely from the most promising regions of the video only: ${list}. Choose intervals INSIDE these regions, using the keyframe timestamps as anchors.`;
}
