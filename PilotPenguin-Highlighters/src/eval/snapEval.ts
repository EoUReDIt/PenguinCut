// src/eval/snapEval.ts
// 제안 0007: 장면 전환 스냅(shotBoundary.ts) 결정적 자체 검사.
// 합성 흑백 프레임으로 신호를 만들고 detectBoundaries → snapSegments 결과를 기대값과 비교한다.
// npm run verify:highlights 가 함께 실행한다 (영상 파일·DOM 불필요).
import {
  ANALYSIS_HEIGHT,
  ANALYSIS_WIDTH,
  buildWindows,
  detectBoundaries,
  scoreTransition,
  snapSegments,
  type EdgeSignal,
  type SnapOptions,
} from '../services/shotBoundary.ts';
import type { HighlightSegment } from '../types/video.ts';

const N = ANALYSIS_WIDTH * ANALYSIS_HEIGHT;
const FPS = 10;

/** 결정적 의사 난수 (mulberry32) */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** time → 장면 밝기·움직임을 정하는 합성 영상 */
type Scene = (t: number) => { level: number; pos: number };

function frameAt(scene: Scene, t: number, seed: number): Uint8Array {
  const { level, pos } = scene(t);
  const rand = rng(seed);
  const f = new Uint8Array(N);
  const shift = Math.round(pos);
  for (let y = 0; y < ANALYSIS_HEIGHT; y++) {
    for (let x = 0; x < ANALYSIS_WIDTH; x++) {
      // 세로 줄무늬가 pos(px)만큼 흐른다 + 작은 센서 노이즈
      const stripe = ((x + shift) >> 3) % 2 === 0 ? 20 : -20;
      const v = level + stripe + Math.round((rand() - 0.5) * 6);
      f[y * ANALYSIS_WIDTH + x] = Math.max(0, Math.min(255, v));
    }
  }
  return f;
}

function signalFor(scene: Scene, edges: number[], duration: number): EdgeSignal {
  return buildWindows(edges, duration, 1.5).map(([a, b]) => {
    const steps = Math.floor((b - a) * FPS + 1e-6);
    const win = [];
    let prev: { t: number; f: Uint8Array } | null = null;
    for (let k = 0; k <= steps; k++) {
      const t = a + k / FPS;
      const f = frameAt(scene, t, Math.round(t * 1000) + 7);
      if (prev) win.push({ prevT: prev.t, t, score: scoreTransition(prev.f, f) });
      prev = { t, f };
    }
    return win;
  });
}

const seg = (id: string, start: number, end: number, video = 'v'): HighlightSegment => ({
  id,
  sourceVideoId: video,
  sourceVideoName: video,
  start,
  end,
  duration: Math.round((end - start) * 10) / 10,
  reason: '',
});

interface SnapCase {
  name: string;
  scene: Scene;
  duration: number;
  segments: HighlightSegment[];
  opts?: Partial<SnapOptions>;
  mode?: SnapOptions['mode'];
  /** 기대 [start, end] (컷 순서대로) */
  expect: Array<[number, number]>;
  /** 기대 하드 컷 개수 (선택) */
  expectHardCuts?: number;
  /** 허용 오차(초). 기본 0 — 샘플 간격(0.1초)보다 짧은 멈춤처럼 위치가 반 샘플 흔들릴 수 있는 경우만 */
  tolerance?: number;
}

/** 밝기 단계가 바뀌는 시각들 = 하드 컷 */
const cutsAt = (times: number[]): Scene => (t) => {
  const idx = times.filter((c) => t >= c).length;
  return { level: [60, 170, 100, 210, 40][idx % 5], pos: 0 };
};

const CASES: SnapCase[] = [
  {
    name: 'story: start/end snap to hard cuts',
    scene: cutsAt([10.35, 20.05]),
    duration: 40,
    segments: [seg('a', 10.0, 20.6)],
    expect: [[10.4, 20.0]],
    expectHardCuts: 2,
  },
  {
    name: 'story: hard cut farther than 1.0 s is ignored',
    scene: cutsAt([11.35]),
    duration: 40,
    segments: [seg('a', 10.0, 16.0)],
    expect: [[10.0, 16.0]],
  },
  {
    name: 'static noisy footage: no hard cuts, no moves',
    scene: () => ({ level: 120, pos: 0 }),
    duration: 30,
    segments: [seg('a', 5.0, 12.0)],
    expect: [[5.0, 12.0]],
    expectHardCuts: 0,
  },
  {
    name: 'story: calm point within 0.5 s when no hard cut',
    // 초당 30px 패닝이 6.25–6.35초에만 멈춘다 → 그 지점이 움직임 최소
    scene: (t) => ({ level: 120, pos: 30 * (Math.min(t, 6.25) + Math.max(0, t - 6.35)) }),
    duration: 30,
    segments: [seg('a', 6.0, 14.0)],
    expect: [[6.3, 14.0]],
    expectHardCuts: 0,
    tolerance: 0.1,
  },
  {
    name: 'story: snap that would make a cut shorter than 1.5 s is undone',
    scene: cutsAt([10.75, 11.05]),
    duration: 30,
    segments: [seg('a', 10.0, 11.8)],
    expect: [[10.0, 11.8]],
  },
  {
    name: 'story: never overlaps the next cut of the same video',
    scene: cutsAt([12.85]),
    duration: 30,
    segments: [seg('a', 5.0, 12.0), seg('b', 12.4, 18.0)],
    // a의 끝은 12.8로 가면 b와 겹치므로 그대로; b의 시작은 12.9로
    expect: [
      [5.0, 12.0],
      [12.9, 18.0],
    ],
  },
  {
    name: 'quick-cut: a cut straddling a scene change is shifted, length kept',
    mode: 'quick-cut',
    scene: cutsAt([5.55]),
    duration: 30,
    segments: [seg('a', 5.0, 6.0)],
    expect: [[4.5, 5.5]],
  },
  {
    name: 'target guard: snaps that push the total out of ±5 % are undone',
    scene: cutsAt([9.05]),
    duration: 60,
    segments: [seg('a', 10.0, 20.0)],
    opts: { targetTotalSec: 10 },
    // 시작 9.1(−0.9)로 가면 10.9초 → 10.5 초과 → 되돌림
    expect: [[10.0, 20.0]],
  },
];

export interface SnapCaseResult {
  name: string;
  ok: boolean;
  got: Array<[number, number]>;
  expect: Array<[number, number]>;
  hardCuts: number;
  note?: string;
}

export function runSnapChecks(): SnapCaseResult[] {
  return CASES.map((c) => {
    const edges = c.segments.flatMap((s) => [s.start, s.end]);
    const boundaries = detectBoundaries(signalFor(c.scene, edges, c.duration));
    const { segments } = snapSegments(c.segments, { v: boundaries }, {
      mode: c.mode ?? 'story',
      durationsById: { v: c.duration },
      ...c.opts,
    });
    const got = segments.map((s) => [s.start, s.end] as [number, number]);
    const tol = (c.tolerance ?? 0) + 1e-6;
    const sameCuts =
      got.length === c.expect.length &&
      got.every(([a, b], k) => Math.abs(a - c.expect[k][0]) <= tol && Math.abs(b - c.expect[k][1]) <= tol);
    const hardOk = c.expectHardCuts === undefined || boundaries.hardCuts.length === c.expectHardCuts;
    const durOk = segments.every((s) => Math.abs(s.duration - (s.end - s.start)) < 0.051);
    return {
      name: c.name,
      ok: sameCuts && hardOk && durOk,
      got,
      expect: c.expect,
      hardCuts: boundaries.hardCuts.length,
      note: !hardOk ? `hard cuts ${boundaries.hardCuts.length} ≠ ${c.expectHardCuts}` : !durOk ? 'duration mismatch' : undefined,
    };
  });
}
