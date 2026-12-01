// src/eval/speechEval.ts
// 제안 0008: 말 중간 컷 회피(audioCutAnalysis.ts) 결정적 자체 검사.
// 합성 포락선/PCM으로 detectSilenceGaps → avoidSpeechCuts 결과를 기대값과 비교한다.
// npm run verify:highlights 가 함께 실행한다 (영상 파일·DOM 불필요).
import {
  avoidSpeechCuts,
  computeEnvelope,
  detectSilenceGaps,
  ENVELOPE_FRAME_SEC,
  type AudioEnvelope,
  type SpeechOptions,
} from '../services/audioCutAnalysis.ts';
import type { HighlightSegment } from '../types/video.ts';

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

/** loud 구간은 −20 dB 근처(음절처럼 출렁임), 나머지는 −60 dB 근처 잡음 */
function envelopeOf(loud: Array<[number, number]>, duration: number, seed = 1): AudioEnvelope {
  const n = Math.round(duration / ENVELOPE_FRAME_SEC);
  const rand = rng(seed);
  const db = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * ENVELOPE_FRAME_SEC;
    const on = loud.some(([a, b]) => t >= a - 1e-9 && t < b - 1e-9);
    db[i] = on ? -20 + 6 * Math.sin(t * 25) + (rand() - 0.5) * 4 : -60 + (rand() - 0.5) * 4;
  }
  return { frameSec: ENVELOPE_FRAME_SEC, db };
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

interface SpeechCase {
  name: string;
  env: AudioEnvelope;
  duration: number;
  segments: HighlightSegment[];
  mode?: SpeechOptions['mode'];
  opts?: Partial<SpeechOptions>;
  expect: Array<[number, number]>;
}

const TALK = envelopeOf(
  [
    [8, 10.2],
    [10.7, 15.2],
    [15.6, 30],
  ],
  40
);
const LONG_WORDS = envelopeOf(
  [
    [0, 8.2],
    [8.6, 17.5],
    [18, 30],
  ],
  30
);

const CASES: SpeechCase[] = [
  {
    name: 'start and end mid-word move into the nearest pause',
    env: TALK,
    duration: 40,
    segments: [seg('a', 10.9, 15.0)],
    // 시작은 틈 [10.2,10.7]의 끝 직전, 끝은 틈 [15.2,15.6]의 시작 직후
    expect: [[10.6, 15.3]],
  },
  {
    name: 'digital silence at the file start does not skew the noise floor',
    env: (() => {
      const e = envelopeOf(
        [
          [8, 10.2],
          [10.7, 15.2],
          [15.6, 30],
        ],
        40
      );
      e.db.fill(-100, 0, 50);
      return e;
    })(),
    duration: 40,
    segments: [seg('a', 10.9, 15.0)],
    expect: [[10.6, 15.3]],
  },
  {
    name: 'edges already inside a pause are left alone',
    env: TALK,
    duration: 40,
    segments: [seg('a', 10.3, 15.4)],
    expect: [[10.3, 15.4]],
  },
  {
    name: 'constant sound (no dynamic range): no moves',
    env: envelopeOf([[0, 30]], 30),
    duration: 30,
    segments: [seg('a', 5.0, 12.0)],
    expect: [[5.0, 12.0]],
  },
  {
    name: 'no pause within 0.75 s: the cut is extended up to 2 s to reach one',
    env: LONG_WORDS,
    duration: 30,
    segments: [seg('a', 10.0, 16.0)],
    expect: [[8.5, 17.6]],
  },
  {
    name: 'never overlaps the next cut of the same video',
    env: TALK,
    duration: 40,
    // a의 끝 10.3은 b 시작 10.2를 넘으므로 그대로
    segments: [seg('a', 5.0, 10.1), seg('b', 10.2, 14.0)],
    expect: [
      [5.0, 10.1],
      [10.2, 15.3],
    ],
  },
  {
    name: 'quick-cut mode is untouched',
    mode: 'quick-cut',
    env: TALK,
    duration: 40,
    segments: [seg('a', 10.9, 11.9)],
    expect: [[10.9, 11.9]],
  },
  {
    name: 'a move that would make the cut shorter than 1.5 s is undone',
    env: envelopeOf(
      [
        [0, 10.5],
        [10.9, 30],
      ],
      30
    ),
    duration: 30,
    segments: [seg('a', 10.2, 11.8)],
    expect: [[10.2, 11.8]],
  },
  {
    name: 'target guard: extensions that push the total out of ±5 % are undone',
    env: LONG_WORDS,
    duration: 30,
    segments: [seg('a', 10.0, 16.0)],
    opts: { targetTotalSec: 6 },
    expect: [[10.0, 16.0]],
  },
];

export interface SpeechCaseResult {
  name: string;
  ok: boolean;
  got: Array<[number, number]>;
  expect: Array<[number, number]>;
  note?: string;
}

/** PCM 경로: 톤 버스트 + 바닥 잡음 → 포락선 → 틈 위치 */
function pcmCheck(): SpeechCaseResult {
  const sr = 16000;
  const dur = 20;
  const bursts: Array<[number, number]> = [
    [0, 5],
    [5.4, 12],
    [12.5, 20],
  ];
  const rand = rng(42);
  const pcm = new Float32Array(sr * dur);
  for (let k = 0; k < pcm.length; k++) {
    const t = k / sr;
    const on = bursts.some(([a, b]) => t >= a && t < b);
    const syllable = 0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t);
    pcm[k] = on ? 0.3 * syllable * Math.sin(2 * Math.PI * 220 * t) : (rand() - 0.5) * 0.006;
  }
  const gaps = detectSilenceGaps(computeEnvelope(pcm, sr));
  const got = gaps.map((g) => [Math.round(g.start * 100) / 100, Math.round(g.end * 100) / 100] as [number, number]);
  const expect: Array<[number, number]> = [
    [5, 5.4],
    [12, 12.5],
  ];
  const ok = got.length === expect.length && got.every(([a, b], k) => Math.abs(a - expect[k][0]) <= 0.04 && Math.abs(b - expect[k][1]) <= 0.04);
  return { name: 'PCM tone bursts: pauses found within 40 ms', ok, got, expect };
}

export function runSpeechChecks(): SpeechCaseResult[] {
  const results = CASES.map((c) => {
    const { segments } = avoidSpeechCuts(c.segments, { v: detectSilenceGaps(c.env) }, {
      mode: c.mode ?? 'story',
      durationsById: { v: c.duration },
      ...c.opts,
    });
    const got = segments.map((s) => [s.start, s.end] as [number, number]);
    const same =
      got.length === c.expect.length &&
      got.every(([a, b], k) => Math.abs(a - c.expect[k][0]) <= 1e-6 && Math.abs(b - c.expect[k][1]) <= 1e-6);
    const durOk = segments.every((s) => Math.abs(s.duration - (s.end - s.start)) < 0.051);
    return { name: c.name, ok: same && durOk, got, expect: c.expect, note: durOk ? undefined : 'duration mismatch' };
  });
  return [...results, pcmCheck()];
}
