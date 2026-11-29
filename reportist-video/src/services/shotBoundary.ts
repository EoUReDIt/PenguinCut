// src/services/shotBoundary.ts
// 제안 0007: AI가 고른 컷 경계를 실제 장면 전환(하드 컷) 또는 움직임이 적은 지점에 맞춘다.
// - 추가 모델 없이, 이미 쓰는 WebCodecs 디코더(offlineFrameDecoder)로 경계 주변 ±1.5초만
//   64×36 흑백으로 디코딩해 프레임 간 차이를 계산한다.
// - 순수 함수(scoreTransition / detectBoundaries / snapSegments)는 DOM 없이 동작하며
//   0005 하니스(src/eval/snapEval.ts)에서 검증한다.
import type { HighlightMode, HighlightSegment } from '../types/video.ts';

export const SNAP_CUTS_STORAGE_KEY = 'penguincut_snap_cuts_v1';

/** 설정: 기본 켜짐 */
export function getStoredSnapCuts(): boolean {
  try {
    return localStorage.getItem(SNAP_CUTS_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setStoredSnapCuts(on: boolean): void {
  try {
    localStorage.setItem(SNAP_CUTS_STORAGE_KEY, on ? '1' : '0');
  } catch {}
}

export const ANALYSIS_WIDTH = 64;
export const ANALYSIS_HEIGHT = 36;
const HIST_BINS = 32;

/** 한 프레임 전환(prevT → t)의 변화량. t는 뒤 프레임 시각. */
export interface TransitionSample {
  prevT: number;
  t: number;
  /** 0..~2: 히스토그램 카이제곱(0..1) + 평균 절대 픽셀 차이(0..1) */
  score: number;
}

/** 경계 주변 신호. 연속 구간(window)별로 샘플이 시간순으로 들어 있다. */
export type EdgeSignal = TransitionSample[][];

function lumaHistogram(luma: Uint8Array): Float64Array {
  const hist = new Float64Array(HIST_BINS);
  const shift = 8 - Math.log2(HIST_BINS);
  for (let i = 0; i < luma.length; i++) hist[luma[i] >> shift] += 1;
  for (let i = 0; i < HIST_BINS; i++) hist[i] /= luma.length || 1;
  return hist;
}

/** 두 흑백 프레임의 변화량 (같은 크기 가정). */
export function scoreTransition(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  const ha = lumaHistogram(a);
  const hb = lumaHistogram(b);
  let chi = 0;
  for (let i = 0; i < HIST_BINS; i++) {
    const s = ha[i] + hb[i];
    if (s > 0) chi += ((ha[i] - hb[i]) ** 2) / s;
  }
  let mad = 0;
  for (let i = 0; i < n; i++) mad += Math.abs(a[i] - b[i]);
  // chi는 0..2 범위이므로 절반으로 정규화
  return chi / 2 + mad / n / 255;
}

const median = (xs: number[]): number => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface Boundaries {
  /** 새 장면의 첫 프레임 시각 (컷 시작은 여기에, 컷 끝은 prevT 쪽에 맞춘다) */
  hardCuts: Array<{ prevT: number; t: number; score: number }>;
  /** 움직임이 가장 적은 지점들 (두 프레임 중간 시각) */
  calmPoints: number[];
}

/** 하드 컷 최소 변화량. 정지 화면의 미세 노이즈 피크를 하드 컷으로 오인하지 않게 한다. */
const MIN_HARD_CUT_SCORE = 0.3;
const MAD_K = 6;
/** 이 정도 움직임(중앙값)이 있을 때만 '차분한 지점'을 쓴다 */
const MIN_MOTION_FOR_CALM = 0.04;

/**
 * 하드 컷: 적응형 임계값(median + k·MAD, 최소 0.3)을 넘는 지역 최대.
 * 차분한 지점: 움직임이 있는 구간에서 중앙값의 절반 이하인 지역 최소.
 */
export function detectBoundaries(signal: EdgeSignal): Boundaries {
  const all = signal.flat();
  const scores = all.map((s) => s.score);
  const med = median(scores);
  const mad = median(scores.map((x) => Math.abs(x - med)));
  const threshold = Math.max(MIN_HARD_CUT_SCORE, med + MAD_K * Math.max(mad, 0.01));

  const hardCuts: Boundaries['hardCuts'] = [];
  const calmPoints: number[] = [];
  for (const win of signal) {
    for (let i = 0; i < win.length; i++) {
      const cur = win[i].score;
      const left = i > 0 ? win[i - 1].score : -Infinity;
      const right = i < win.length - 1 ? win[i + 1].score : -Infinity;
      if (cur >= threshold && cur >= left && cur > right) {
        hardCuts.push({ prevT: win[i].prevT, t: win[i].t, score: cur });
      }
      const l = i > 0 ? win[i - 1].score : Infinity;
      const r = i < win.length - 1 ? win[i + 1].score : Infinity;
      // 화면이 원래 거의 정지해 있으면(센서 노이즈뿐) 차분한 지점을 찾을 이유가 없다
      if (med >= MIN_MOTION_FOR_CALM && cur <= med * 0.5 && cur <= l && cur < r && Number.isFinite(l) && Number.isFinite(r)) {
        calmPoints.push((win[i].prevT + win[i].t) / 2);
      }
    }
  }
  return { hardCuts, calmPoints };
}

export interface SnapMove {
  segmentId: string;
  edge: 'start' | 'end' | 'shift';
  from: number;
  to: number;
  kind: 'hard-cut' | 'calm';
}

export interface SnapOptions {
  mode: HighlightMode;
  durationsById: Readonly<Record<string, number>>;
  /** 하드 컷을 찾는 반경 (초) */
  hardWindow?: number;
  /** 차분한 지점을 찾는 반경 (초) */
  calmWindow?: number;
  /** 0006 목표 길이. 주어지면 합계가 목표 ±5% 밖으로 나가는 스냅은 되돌린다. */
  targetTotalSec?: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const ceil1 = (x: number) => Math.ceil(x * 10 - 1e-6) / 10;
const floor1 = (x: number) => Math.floor(x * 10 + 1e-6) / 10;
const totalOf = (segs: ReadonlyArray<HighlightSegment>) => segs.reduce((s, x) => s + x.duration, 0);

/** 컷 최소 길이 (0006 정책의 MIN_FIT_CUT과 같은 1.5초; quick-cut은 길이를 바꾸지 않는다) */
const MIN_STORY_CUT = 1.5;

function nearest<T>(items: T[], value: (x: T) => number, target: number, radius: number): T | null {
  let best: T | null = null;
  let bestDist = Infinity;
  for (const it of items) {
    const d = Math.abs(value(it) - target);
    if (d <= radius && d < bestDist) {
      best = it;
      bestDist = d;
    }
  }
  return best;
}

/**
 * 컷 경계 스냅 (순수 함수). 컷 순서·id·자막은 그대로 두고 start/end만 옮긴다.
 * - story: 각 경계를 ±hardWindow 안의 하드 컷에, 없으면 ±calmWindow 안의 차분한 지점에 맞춘다.
 *   시작은 새 장면 첫 프레임(t)으로, 끝은 이전 장면 마지막 샘플(prevT) 직후로 맞춰
 *   다른 장면이 한 프레임도 섞이지 않게 한다.
 * - quick-cut: 길이(≈1초)는 유지하고, 컷 안에 하드 컷이 있으면 컷 전체를 한쪽으로 민다.
 * - 이웃 컷과 겹치거나, 원본 범위를 벗어나거나, 최소 길이보다 짧아지면 그 경계는 그대로 둔다.
 */
export function snapSegments(
  segments: ReadonlyArray<HighlightSegment>,
  boundariesById: Readonly<Record<string, Boundaries | undefined>>,
  opts: SnapOptions
): { segments: HighlightSegment[]; moves: SnapMove[] } {
  const hardWindow = opts.hardWindow ?? 1.0;
  const calmWindow = opts.calmWindow ?? 0.5;
  const out = segments.map((s) => ({ ...s }));
  const movesBySeg = new Map<number, SnapMove[]>();
  const originals = segments.map((s) => ({ start: s.start, end: s.end, duration: s.duration }));

  const siblingsOf = (idx: number) =>
    out.filter((o, j) => j !== idx && o.sourceVideoId === out[idx].sourceVideoId);

  for (let i = 0; i < out.length; i++) {
    const seg = out[i];
    const b = boundariesById[seg.sourceVideoId];
    if (!b) continue;
    const srcDur = opts.durationsById[seg.sourceVideoId] ?? seg.end;
    const sibs = siblingsOf(i);
    const leftBound = Math.max(0, ...sibs.filter((o) => o.end <= seg.start + 1e-6).map((o) => o.end));
    const rightBound = Math.min(srcDur, ...sibs.filter((o) => o.start >= seg.end - 1e-6).map((o) => o.start));
    const moves: SnapMove[] = [];

    if (opts.mode === 'quick-cut') {
      const len = seg.end - seg.start;
      const inside = b.hardCuts.filter((c) => c.t > seg.start + 0.05 && c.prevT < seg.end - 0.05);
      if (inside.length === 0) continue;
      const cut = inside.reduce((best, c) => (c.score > best.score ? c : best));
      // 컷 뒤 장면으로 밀기 (start = t) 또는 앞 장면으로 당기기 (end ≈ prevT)
      const forward = { start: ceil1(cut.t), end: ceil1(cut.t) + len };
      const backEnd = floor1(cut.prevT + 0.05);
      const backward = { start: backEnd - len, end: backEnd };
      const ok = (c: { start: number; end: number }) =>
        c.start >= leftBound - 1e-6 &&
        c.end <= rightBound + 1e-6 &&
        Math.abs(c.start - seg.start) <= hardWindow + 1e-6 &&
        !b.hardCuts.some((h) => h.t > c.start + 0.05 && h.prevT < c.end - 0.05);
      const options = [forward, backward].filter(ok);
      if (options.length === 0) continue;
      const pick = options.reduce((x, y) => (Math.abs(x.start - seg.start) <= Math.abs(y.start - seg.start) ? x : y));
      moves.push({ segmentId: seg.id, edge: 'shift', from: seg.start, to: r1(pick.start), kind: 'hard-cut' });
      out[i] = { ...seg, start: r1(pick.start), end: r1(pick.end), duration: r1(pick.end - pick.start) };
      movesBySeg.set(i, moves);
      continue;
    }

    let start = seg.start;
    let end = seg.end;
    const hs = nearest(b.hardCuts, (c) => c.t, seg.start, hardWindow);
    if (hs) {
      start = ceil1(hs.t);
      moves.push({ segmentId: seg.id, edge: 'start', from: seg.start, to: start, kind: 'hard-cut' });
    } else {
      const cs = nearest(b.calmPoints, (x) => x, seg.start, calmWindow);
      if (cs !== null) {
        start = r1(cs);
        moves.push({ segmentId: seg.id, edge: 'start', from: seg.start, to: start, kind: 'calm' });
      }
    }
    const he = nearest(b.hardCuts, (c) => c.prevT, seg.end, hardWindow);
    if (he) {
      end = floor1(he.prevT + 0.05);
      moves.push({ segmentId: seg.id, edge: 'end', from: seg.end, to: end, kind: 'hard-cut' });
    } else {
      const ce = nearest(b.calmPoints, (x) => x, seg.end, calmWindow);
      if (ce !== null) {
        end = r1(ce);
        moves.push({ segmentId: seg.id, edge: 'end', from: seg.end, to: end, kind: 'calm' });
      }
    }

    // 경계 검사: 범위 밖·이웃 겹침이면 그 경계만 되돌린다
    if (start < leftBound - 1e-6 || start < 0) {
      start = seg.start;
      removeMove(moves, 'start');
    }
    if (end > rightBound + 1e-6 || end > srcDur + 1e-6) {
      end = seg.end;
      removeMove(moves, 'end');
    }
    // 최소 길이: 짧아지면 덜 확실한 쪽(calm)부터 되돌린다
    if (end - start < MIN_STORY_CUT - 1e-6) {
      const order = [...moves].sort((x, y) => (x.kind === y.kind ? 0 : x.kind === 'calm' ? -1 : 1));
      for (const m of order) {
        if (end - start >= MIN_STORY_CUT - 1e-6) break;
        if (m.edge === 'start') start = seg.start;
        else end = seg.end;
        removeMove(moves, m.edge);
      }
      if (end - start < MIN_STORY_CUT - 1e-6) continue;
    }
    if (moves.length === 0) continue;
    out[i] = { ...seg, start: r1(start), end: r1(end), duration: r1(end - start) };
    movesBySeg.set(i, moves);
  }

  // 0006 목표 길이 보호: 스냅 전엔 ±5% 안이었는데 밖으로 나갔다면 변화가 큰 컷부터 되돌린다
  if (opts.targetTotalSec && opts.targetTotalSec > 0) {
    const lower = opts.targetTotalSec * 0.95;
    const upper = opts.targetTotalSec * 1.05;
    const before = originals.reduce((s, x) => s + x.duration, 0);
    const inBand = (t: number) => t >= lower - 1e-6 && t <= upper + 1e-6;
    if (inBand(before)) {
      const byImpact = [...movesBySeg.keys()].sort(
        (a, b) => Math.abs(out[b].duration - originals[b].duration) - Math.abs(out[a].duration - originals[a].duration)
      );
      for (const idx of byImpact) {
        if (inBand(totalOf(out))) break;
        out[idx] = { ...out[idx], ...originals[idx] };
        movesBySeg.delete(idx);
      }
    }
  }

  const moves = [...movesBySeg.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, m]) => m);
  return { segments: out, moves };
}

function removeMove(moves: SnapMove[], edge: SnapMove['edge']) {
  const k = moves.findIndex((m) => m.edge === edge);
  if (k >= 0) moves.splice(k, 1);
}

// ───────────────────────── 브라우저 디코딩 ─────────────────────────

const IS_MOBILE_DEVICE =
  typeof navigator !== 'undefined' &&
  (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** 모바일은 디코딩 비용·메모리 때문에 끈다 (제안 0007 위험 항목). */
export function isShotSnappingSupported(): boolean {
  return !IS_MOBILE_DEVICE && typeof VideoDecoder === 'function' && typeof document !== 'undefined';
}

/** 경계 시각 목록을 ±radius 창으로 묶는다 (겹치는 창은 합친다). */
export function buildWindows(edgeTimes: number[], duration: number, radius: number): Array<[number, number]> {
  const sorted = [...edgeTimes].filter(Number.isFinite).sort((a, b) => a - b);
  const wins: Array<[number, number]> = [];
  for (const t of sorted) {
    const a = Math.max(0, t - radius);
    const b = Math.min(duration, t + radius);
    if (b <= a) continue;
    const last = wins[wins.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else wins.push([a, b]);
  }
  return wins;
}

/**
 * 영상 파일에서 경계 주변 신호를 만든다. 디코더가 이 파일을 못 읽으면 null (스냅 생략).
 * deadline을 넘기면 지금까지 모은 창만 돌려준다.
 */
export async function measureEdgeSignal(
  file: Blob,
  edgeTimes: number[],
  duration: number,
  {
    signal,
    radius = 1.5,
    fps = 10,
    deadlineMs = 15_000,
  }: { signal?: AbortSignal; radius?: number; fps?: number; deadlineMs?: number } = {}
): Promise<EdgeSignal | null> {
  const { createOfflineFrameSource } = await import('./offlineFrameDecoder.ts');
  const canvas = document.createElement('canvas');
  canvas.width = ANALYSIS_WIDTH;
  canvas.height = ANALYSIS_HEIGHT;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const started = performance.now();
  const result: EdgeSignal = [];
  for (const [a, b] of buildWindows(edgeTimes, duration, radius)) {
    if (signal?.aborted) throw new Error('작업 취소');
    if (performance.now() - started > deadlineMs) break;
    const source = await createOfflineFrameSource(file, a, b, { signal });
    if (!source) return result.length > 0 ? result : null;
    const win: TransitionSample[] = [];
    let prev: { t: number; luma: Uint8Array } | null = null;
    try {
      const steps = Math.floor((b - a) * fps + 1e-6);
      for (let k = 0; k <= steps; k++) {
        const t = a + k / fps;
        const frame = await source.next(t);
        if (!frame) break;
        ctx.drawImage(frame.canvas, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
        const rgba = ctx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT).data;
        const luma = new Uint8Array(ANALYSIS_WIDTH * ANALYSIS_HEIGHT);
        for (let p = 0, q = 0; q < luma.length; p += 4, q++) {
          luma[q] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
        }
        if (prev) win.push({ prevT: prev.t, t, score: scoreTransition(prev.luma, luma) });
        prev = { t, luma };
      }
    } finally {
      source.close();
    }
    if (win.length > 0) result.push(win);
  }
  return result;
}
