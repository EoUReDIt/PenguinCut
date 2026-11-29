// src/services/audioCutAnalysis.ts
// 제안 0008: 컷 시작·끝이 말·소리 한가운데를 자르지 않도록 원본 오디오의 조용한 틈(silence gap)으로 옮긴다.
// - 순수 로직(computeEnvelope / detectSilenceGaps / avoidSpeechCuts)은 DOM 없이 검증된다 (src/eval/speechEval.ts).
// - 브라우저 부분(decodeClipEnvelope)은 Web Audio decodeAudioData를 한 번만 쓰고, 실패하면 null을 돌려준다.
// 0007 스냅 뒤에 실행한다. 둘이 충돌하면 음성이 이긴다 (말 중간 컷이 움직임 중간 컷보다 더 거슬린다).

import type { HighlightMode, HighlightSegment } from '../types/video.ts';
import { restoreTargetBand } from './highlightPolicy.ts';

export const SPEECH_SAFE_CUTS_STORAGE_KEY = 'penguincut_speech_safe_cuts_v1';

/** 기본 켜짐. '0'이면 끔. */
export function getStoredSpeechSafeCuts(): boolean {
  try {
    return localStorage.getItem(SPEECH_SAFE_CUTS_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setStoredSpeechSafeCuts(on: boolean): void {
  try {
    localStorage.setItem(SPEECH_SAFE_CUTS_STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* 저장 불가(사생활 보호 모드 등) — 이번 세션 기본값 사용 */
  }
}

// ───────────────────────── 순수 로직 ─────────────────────────

/** 20ms 프레임 RMS(dBFS) 포락선 */
export interface AudioEnvelope {
  frameSec: number;
  db: Float32Array;
}

export const ENVELOPE_FRAME_SEC = 0.02;
const DB_FLOOR = -100;

/** 모노 PCM → 프레임별 RMS dBFS */
export function computeEnvelope(samples: Float32Array, sampleRate: number, frameSec = ENVELOPE_FRAME_SEC): AudioEnvelope {
  const hop = Math.max(1, Math.round(sampleRate * frameSec));
  const n = Math.floor(samples.length / hop);
  const db = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let sum = 0;
    const o = f * hop;
    for (let k = 0; k < hop; k++) {
      const v = samples[o + k];
      sum += v * v;
    }
    const rms = Math.sqrt(sum / hop);
    db[f] = rms > 1e-5 ? Math.max(DB_FLOOR, 20 * Math.log10(rms)) : DB_FLOOR;
  }
  return { frameSec: hop / sampleRate, db };
}

export interface SilenceGap {
  start: number;
  end: number;
}

/** 조용한 틈으로 인정하는 최소 길이 (단어 사이 짧은 멈춤·파열음보다 길게) */
const MIN_GAP_SEC = 0.2;
/** 소리 구조가 없다고 보는 동적 범위 (계속 같은 음악·바람소리·무음) */
const MIN_DYNAMIC_RANGE_DB = 15;

const percentile = (xs: Float32Array, p: number): number => {
  const sorted = Float32Array.from(xs).sort();
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)))];
};

const DIGITAL_SILENCE_DB = -90;

function quietestWindowDb(db: Float32Array, win: number): number | null {
  let best: number | null = null;
  let sum = 0;
  let count = 0;
  const live = (v: number) => v > DIGITAL_SILENCE_DB;
  for (let i = 0; i < db.length; i++) {
    if (live(db[i])) {
      sum += db[i];
      count++;
    }
    if (i >= win && live(db[i - win])) {
      sum -= db[i - win];
      count--;
    }
    if (i >= win - 1 && count >= Math.ceil(win / 2)) {
      const mean = sum / count;
      if (best === null || mean < best) best = mean;
    }
  }
  return best;
}

/**
 * 적응형 잡음 바닥으로 '소리 있음' 프레임을 고르고, 그 사이 MIN_GAP_SEC 이상 조용한 구간을 돌려준다.
 * 동적 범위가 작으면(소리 구조가 없으면) 빈 배열 → 아무 컷도 옮기지 않는다.
 */
export function detectSilenceGaps(env: AudioEnvelope): SilenceGap[] {
  const { db, frameSec } = env;
  if (db.length < 10) return [];
  // 잡음 바닥 = 가장 조용한 0.2초 창의 평균. 말이 거의 쉬지 않는 영상(틈 < 10%)에서도
  // 백분위수와 달리 말소리 쪽으로 끌려 올라가지 않는다. 디지털 무음(≤ −90 dB, 파일 앞뒤 0 샘플)은 제외.
  const floor = quietestWindowDb(db, Math.max(1, Math.round(MIN_GAP_SEC / frameSec)));
  if (floor === null) return [];
  const peak = percentile(db, 0.95);
  if (peak - floor < MIN_DYNAMIC_RANGE_DB) return [];
  const threshold = floor + Math.max(10, 0.35 * (peak - floor));
  const minFrames = Math.ceil(MIN_GAP_SEC / frameSec - 1e-6);
  const gaps: SilenceGap[] = [];
  let runStart = -1;
  for (let i = 0; i <= db.length; i++) {
    const quiet = i < db.length && db[i] <= threshold;
    if (quiet && runStart < 0) runStart = i;
    if (!quiet && runStart >= 0) {
      if (i - runStart >= minFrames) gaps.push({ start: runStart * frameSec, end: i * frameSec });
      runStart = -1;
    }
  }
  return gaps;
}

export interface SpeechMove {
  segmentId: string;
  edge: 'start' | 'end';
  from: number;
  to: number;
}

export interface SpeechOptions {
  mode: HighlightMode;
  durationsById: Readonly<Record<string, number>>;
  /** 양방향 탐색 반경(초). 기본 0.75 */
  window?: number;
  /** 근처에 틈이 없을 때 컷을 늘려서 찾는 최대 거리(초). 기본 2.0 */
  extendWindow?: number;
  targetTotalSec?: number;
}

const ceil1 = (x: number) => Math.ceil(x * 10 - 1e-6) / 10;
const floor1 = (x: number) => Math.floor(x * 10 + 1e-6) / 10;
const r1 = (x: number) => Math.round(x * 10) / 10;
const MIN_STORY_CUT = 1.5;
/** 말 시작 직전·끝 직후 여유 */
const PAD = 0.1;

const inGap = (gaps: SilenceGap[], t: number) => gaps.some((g) => t >= g.start - 1e-6 && t <= g.end + 1e-6);

/** 컷 시작 후보: 틈 끝(소리 시작) 직전, 틈 안쪽 0.1초 격자 */
const startTargetOf = (g: SilenceGap) => Math.max(ceil1(g.start), floor1(g.end - PAD));
/** 컷 끝 후보: 틈 시작(소리 끝) 직후, 틈 안쪽 0.1초 격자 */
const endTargetOf = (g: SilenceGap) => Math.min(floor1(g.end), ceil1(g.start + PAD));

function pickTarget(
  gaps: SilenceGap[],
  targetOf: (g: SilenceGap) => number,
  from: number,
  window: number,
  extend: number,
  extendDir: -1 | 1
): number | null {
  const cands = gaps
    .map(targetOf)
    .filter((t) => Number.isFinite(t))
    .map((t) => ({ t, d: Math.abs(t - from) }));
  const near = cands.filter((c) => c.d <= window + 1e-6).sort((a, b) => a.d - b.d)[0];
  if (near) return near.t;
  // 근처에 없으면 컷을 늘리는 방향으로만 더 찾는다 (시작은 앞으로, 끝은 뒤로)
  const far = cands
    .filter((c) => c.d <= extend + 1e-6 && Math.sign(c.t - from) === extendDir)
    .sort((a, b) => a.d - b.d)[0];
  return far ? far.t : null;
}

/**
 * story 모드 컷의 시작·끝이 소리 한가운데에 있으면 가장 가까운 조용한 틈으로 옮긴다.
 * - 이미 틈 안이면 그대로. ±window 안에 없으면 컷을 늘려 ±extendWindow까지 찾는다.
 * - 원본 범위·같은 영상의 이웃 컷·최소 1.5초·목표 ±5%를 넘으면 그 이동은 되돌린다.
 * - quick-cut(≈1초 컷)은 건드리지 않는다: 1초 컷을 옮기거나 늘리면 몽타주 리듬이 깨진다.
 */
export function avoidSpeechCuts(
  segments: ReadonlyArray<HighlightSegment>,
  gapsById: Readonly<Record<string, SilenceGap[] | undefined>>,
  opts: SpeechOptions
): { segments: HighlightSegment[]; moves: SpeechMove[] } {
  const out = segments.map((s) => ({ ...s }));
  const originals = segments.map((s) => ({ start: s.start, end: s.end, duration: s.duration }));
  const movesBySeg = new Map<number, SpeechMove[]>();
  if (opts.mode === 'quick-cut') return { segments: out, moves: [] };
  const window = opts.window ?? 0.75;
  const extend = Math.max(window, opts.extendWindow ?? 2.0);

  for (let i = 0; i < out.length; i++) {
    const seg = out[i];
    const gaps = gapsById[seg.sourceVideoId];
    if (!gaps || gaps.length === 0) continue;
    const srcDur = opts.durationsById[seg.sourceVideoId] ?? seg.end;
    const sibs = out.filter((o, j) => j !== i && o.sourceVideoId === seg.sourceVideoId);
    const leftBound = Math.max(0, ...sibs.filter((o) => o.end <= seg.start + 1e-6).map((o) => o.end));
    const rightBound = Math.min(srcDur, ...sibs.filter((o) => o.start >= seg.end - 1e-6).map((o) => o.start));
    const moves: SpeechMove[] = [];
    let start = seg.start;
    let end = seg.end;

    if (!inGap(gaps, seg.start)) {
      const t = pickTarget(gaps, startTargetOf, seg.start, window, extend, -1);
      if (t !== null && t >= leftBound - 1e-6 && t >= 0) {
        start = t;
        moves.push({ segmentId: seg.id, edge: 'start', from: seg.start, to: t });
      }
    }
    if (!inGap(gaps, seg.end)) {
      const t = pickTarget(gaps, endTargetOf, seg.end, window, extend, 1);
      if (t !== null && t <= rightBound + 1e-6 && t <= srcDur + 1e-6) {
        end = t;
        moves.push({ segmentId: seg.id, edge: 'end', from: seg.end, to: t });
      }
    }
    // 최소 길이: 줄어드는 이동부터 되돌린다
    if (end - start < MIN_STORY_CUT - 1e-6) {
      const shrinking = moves.filter((m) => (m.edge === 'start' ? m.to > m.from : m.to < m.from));
      for (const m of shrinking) {
        if (end - start >= MIN_STORY_CUT - 1e-6) break;
        if (m.edge === 'start') start = seg.start;
        else end = seg.end;
        moves.splice(moves.indexOf(m), 1);
      }
      if (end - start < MIN_STORY_CUT - 1e-6) continue;
    }
    if (moves.length === 0) continue;
    out[i] = { ...seg, start: r1(start), end: r1(end), duration: r1(end - start) };
    movesBySeg.set(i, moves);
  }

  for (const idx of restoreTargetBand(out, originals, movesBySeg.keys(), opts.targetTotalSec)) {
    movesBySeg.delete(idx);
  }
  const moves = [...movesBySeg.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, m]) => m);
  return { segments: out, moves };
}

// ───────────────────────── 브라우저 디코딩 ─────────────────────────

const IS_MOBILE_DEVICE =
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

/** decodeAudioData는 파일 전체를 메모리에 올리므로 이보다 큰 파일은 건너뛴다 */
export const MAX_AUDIO_ANALYSIS_BYTES = 600 * 1024 * 1024;
const ANALYSIS_SAMPLE_RATE = 16000;

export function isSpeechAnalysisSupported(): boolean {
  if (IS_MOBILE_DEVICE) return false;
  if (typeof window === 'undefined') return false;
  return Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
}

/**
 * 영상 파일의 오디오를 16kHz로 한 번 디코딩해 20ms 포락선을 만든다.
 * 오디오 트랙이 없거나, 너무 크거나, 디코딩이 실패·시간 초과되면 null.
 */
export async function decodeClipEnvelope(
  file: Blob,
  opts: { signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<AudioEnvelope | null> {
  if (!isSpeechAnalysisSupported() || file.size === 0 || file.size > MAX_AUDIO_ANALYSIS_BYTES) return null;
  const Ctor =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      for (let k = 0; k < len; k++) mono[k] += ch[k] / decoded.numberOfChannels;
    }
    return computeEnvelope(mono, decoded.sampleRate);
  } catch {
    return null;
  } finally {
    void ctx.close().catch(() => {});
  }
}
