// src/eval/twoPassEval.ts
// 제안 0009: 2단계 프레임 샘플링 결정적 자체 검사.
// - 순수 함수(twoPassSampling.ts): 1차 타임스탬프, 구간 파싱·병합, 커버리지 확장, 2차 타임스탬프, 중복 제거
// - 오케스트레이션(analyzeVideoHighlights): fetch를 가짜로 바꾼 'direct' 키로 요청 순서·프레임·폴백을 확인
// npm run verify:highlights 가 함께 실행한다 (네트워크·영상 파일·DOM 불필요).
import {
  calculateCoarseTimestamps,
  calculateRegionTimestamps,
  clearScanCache,
  dedupeFrames,
  ensureRegionCoverage,
  getFineFrameCap,
  getRegionCount,
  parseScanRegions,
  shouldUseTwoPassSampling,
  type ScanRegion,
} from '../services/twoPassSampling.ts';
import { analyzeVideoHighlights, type TwoPassEvent } from '../services/gatewayClient.ts';
import type { ExtractedFrame } from '../types/video.ts';
import type { UserApiKeyConfig } from '../types/gateway.ts';

export interface TwoPassCheckResult {
  name: string;
  ok: boolean;
  got?: unknown;
  expect?: unknown;
  note?: string;
}

const check = (name: string, ok: boolean, got?: unknown, expect?: unknown, note?: string): TwoPassCheckResult => ({
  name,
  ok,
  got,
  expect,
  note,
});

const frame = (t: number, tag = 'f'): ExtractedFrame => ({ timestamp: t, dataUrl: `data:image/jpeg;base64,${tag}${t}` });
const inside = (t: number, regions: ScanRegion[]) => regions.some((r) => t >= r.start - 1e-6 && t <= r.end + 1e-6);

function pureChecks(): TwoPassCheckResult[] {
  const out: TwoPassCheckResult[] = [];

  // 게이트: 스토리 + 60초 초과 + 켜짐
  out.push(
    check(
      'gate: story >60 s only (quick-cut, ≤60 s and toggle off stay single-pass)',
      shouldUseTwoPassSampling(61, 'story', true) &&
        !shouldUseTwoPassSampling(60, 'story', true) &&
        !shouldUseTwoPassSampling(300, 'quick-cut', true) &&
        !shouldUseTwoPassSampling(300, 'story', false)
    )
  );

  // 1차 개수: clamp(길이/10, 12, 32), 모바일 16
  const counts = [70, 200, 600, 600].map((d, i) => calculateCoarseTimestamps(d, i === 3).length);
  out.push(check('coarse count = clamp(duration/10, 12, 32), mobile cap 16', counts.join() === '12,20,32,16', counts, [12, 20, 32, 16]));

  const ts = calculateCoarseTimestamps(600);
  const sorted = ts.every((t, i) => i === 0 || t > ts[i - 1]);
  out.push(check('coarse timestamps span the clip, sorted, inside [0.3, d-0.3]', sorted && ts[0] >= 0.3 && ts[0] <= 6.1 && ts[ts.length - 1] <= 599.7 && ts[ts.length - 1] >= 590, [ts[0], ts[ts.length - 1]]));

  // K
  const ks = [undefined, 4, 9, 30].map((m) => getRegionCount(m));
  out.push(check('region count K: 3 by default, clamp(ceil(maxCount/2), 3, 6)', ks.join() === '3,3,5,6', ks, [3, 3, 5, 6]));

  // 파싱: 잘못된 항목 제거, 범위 클램프, 역순 교정, 상위 K, 짧은 구간 8초로 확장, 겹치면 병합
  const parsed = parseScanRegions(
    [
      { start: 100, end: 130, score: 0.9 },
      { start: 'x', end: 10 },
      { start: 50, end: 47, score: 0.8 }, // 역순 → 47~50 → 8초로 확장 44.5~52.5
      { start: 125, end: 140, score: 0.7 }, // 첫 구간과 겹침 → 병합
      { start: 280, end: 400, score: 0.95 }, // 범위 밖 끝 → 300으로 클램프
      { start: 10, end: 20, score: 0.1 }, // 상위 K 밖
      null,
    ],
    300,
    4
  );
  const want = [
    [44.5, 52.5],
    [100, 140],
    [280, 300],
  ];
  const got = parsed.map((r) => [r.start, r.end]);
  out.push(check('scan parsing: invalid dropped, clamped, top-K, padded to 8 s, overlaps merged', JSON.stringify(got) === JSON.stringify(want), got, want));
  out.push(check('scan parsing: empty / non-array response → no regions', parseScanRegions(null, 300, 3).length === 0 && parseScanRegions([], 300, 3).length === 0));

  // 커버리지: 긴 편집 목표(예산 90초)면 구간 합 ≥ 117초
  const narrow: ScanRegion[] = [
    { start: 100, end: 110, score: 1 },
    { start: 400, end: 410, score: 1 },
  ];
  const grown = ensureRegionCoverage(narrow, 600, 90);
  const total = grown.reduce((s, r) => s + (r.end - r.start), 0);
  out.push(check('coverage: regions widened to ≥1.3× the max budget', total >= 117 - 0.1 && grown.every((r) => r.start >= 0 && r.end <= 600), Math.round(total * 10) / 10, '≥117'));
  out.push(check('coverage: no target → regions unchanged', ensureRegionCoverage(narrow, 600) === narrow));

  // 2차 타임스탬프: 모두 구간 안, 상한 이하, 구간마다 ≥4장
  for (const mobile of [false, true]) {
    const regions: ScanRegion[] = [
      { start: 10, end: 30, score: 1 },
      { start: 100, end: 160, score: 1 },
      { start: 200, end: 208, score: 1 },
    ];
    const fine = calculateRegionTimestamps(regions, mobile);
    const perRegion = regions.map((r) => fine.filter((t) => t >= r.start && t <= r.end).length);
    const ok = fine.length <= getFineFrameCap(mobile) && fine.every((t) => inside(t, regions)) && perRegion.every((n) => n >= 4);
    out.push(check(`refine timestamps inside regions, ≤ cap, ≥4 per region (${mobile ? 'mobile' : 'desktop'})`, ok, { n: fine.length, perRegion }));
  }

  // 중복 제거: 키프레임 붕괴(같은 시각·같은 이미지)
  const deduped = dedupeFrames([frame(10), frame(10.1), frame(12), { timestamp: 14, dataUrl: frame(12).dataUrl }, frame(20)]);
  const dts = deduped.map((f) => f.timestamp);
  out.push(check('dedupe: frames within 0.25 s or with identical images collapse', dts.join() === '10,12,20', dts, [10, 12, 20]));

  return out;
}

const DIRECT_KEY: UserApiKeyConfig = {
  provider: 'custom',
  apiKey: 'eval-dummy',
  model: 'eval-model',
  baseUrl: 'http://localhost:9/v1',
  transport: 'direct',
};

interface StubCall {
  prompt: string;
  imageCount: number;
}

/** 공급사 응답을 순서대로 돌려주는 가짜 fetch */
function stubFetch(replies: Array<string | Error>, calls: StubCall[]): () => void {
  const original = globalThis.fetch;
  let i = 0;
  globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}') as { messages?: Array<{ content?: unknown }> };
    const content = body.messages?.[0]?.content;
    const parts = Array.isArray(content) ? (content as Array<{ type?: string; text?: string }>) : [];
    calls.push({
      prompt: parts.filter((p) => p.type === 'text').map((p) => p.text ?? '').join('\n'),
      imageCount: parts.filter((p) => p.type === 'image_url').length,
    });
    const reply = replies[Math.min(i++, replies.length - 1)];
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

const SCAN_REPLY = JSON.stringify({
  segments: [
    { start: 40, end: 70, score: 0.9, reason: 'jump' },
    { start: 200, end: 230, score: 0.8, reason: 'laugh' },
  ],
});
const FINAL_REPLY = JSON.stringify({
  segments: [
    { start: 45, end: 49, score: 0.9, reason: 'jump' },
    { start: 210, end: 213.5, score: 0.8, reason: 'laugh' },
  ],
});

async function orchestrationChecks(): Promise<TwoPassCheckResult[]> {
  const out: TwoPassCheckResult[] = [];
  const duration = 300;
  const coarse = calculateCoarseTimestamps(duration).map((t) => frame(t, 'c'));
  const run = async (replies: Array<string | Error>, opts: { cacheKey?: string; duration?: number } = {}) => {
    const calls: StubCall[] = [];
    const events: TwoPassEvent[] = [];
    const refineRequests: number[][] = [];
    const restore = stubFetch(replies, calls);
    try {
      const segments = await analyzeVideoHighlights({
        frames: coarse,
        videoDuration: opts.duration ?? duration,
        videoId: 'v',
        videoName: 'eval.mp4',
        model: 'eval-model',
        userApiKeyConfig: DIRECT_KEY,
        highlightMode: 'story',
        refineFrames: async (ts) => {
          refineRequests.push(ts);
          return ts.map((t) => frame(t, 'r'));
        },
        scanCacheFileKey: opts.cacheKey,
        onTwoPass: (e) => events.push(e),
      });
      return { segments, calls, events, refineRequests };
    } finally {
      restore();
    }
  };

  clearScanCache();
  const a = await run([SCAN_REPLY, FINAL_REPLY], { cacheKey: 'eval-file' });
  const refineTs = a.refineRequests[0] ?? [];
  const regions = (a.events.find((e) => e.phase === 'refine') as Extract<TwoPassEvent, { phase: 'refine' }> | undefined)?.regions ?? [];
  out.push(
    check(
      'orchestration: scan request with all coarse frames, then one request with region frames',
      a.calls.length === 2 &&
        a.calls[0].imageCount === coarse.length &&
        a.calls[0].prompt.includes('scanning a long video') &&
        a.calls[1].imageCount === refineTs.length &&
        a.calls[1].prompt.includes('most promising regions'),
      a.calls.map((c) => c.imageCount)
    )
  );
  out.push(
    check(
      'orchestration: refine frames all come from the picked regions',
      refineTs.length >= 4 && refineTs.every((t) => inside(t, regions)) && regions.length === 2,
      { regions, n: refineTs.length }
    )
  );
  out.push(check('orchestration: final cuts come from the second answer', a.segments.length > 0 && a.segments.every((s) => s.start >= 40 && s.end <= 235), a.segments.map((s) => [s.start, s.end])));

  // 같은 파일·모델 재분석 → 1차 생략 (캐시)
  const b = await run([FINAL_REPLY], { cacheKey: 'eval-file' });
  const bRefine = b.events.find((e) => e.phase === 'refine') as Extract<TwoPassEvent, { phase: 'refine' }> | undefined;
  out.push(check('orchestration: re-analyzing the same file skips the scan (cached)', b.calls.length === 1 && bRefine?.cached === true, b.calls.length));

  // 1차 실패(네트워크) → 1회 분석으로 진행, 1차 프레임 그대로
  clearScanCache();
  const c = await run([new Error('network down'), FINAL_REPLY]);
  out.push(
    check(
      'orchestration: scan failure degrades to a single pass on the coarse frames',
      c.events.some((e) => e.phase === 'fallback') && c.calls.length === 2 && c.calls[1].imageCount === coarse.length && c.segments.length > 0,
      { events: c.events.map((e) => e.phase), images: c.calls.map((x) => x.imageCount) }
    )
  );

  // 1차 응답이 쓸모없음 → 폴백
  const d = await run(['{"segments": []}', FINAL_REPLY]);
  out.push(check('orchestration: unusable scan answer degrades to a single pass', d.events.some((e) => e.phase === 'fallback') && d.segments.length > 0, d.events.map((e) => e.phase)));

  // 60초 이하 → 1차 없음
  const e = await run([FINAL_REPLY], { duration: 50 });
  out.push(check('orchestration: clips ≤60 s make exactly one request', e.calls.length === 1 && e.events.length === 0 && e.refineRequests.length === 0, e.calls.length));

  clearScanCache();
  return out;
}

export async function runTwoPassChecks(): Promise<TwoPassCheckResult[]> {
  const origWarn = console.warn;
  console.warn = () => {};
  try {
    return [...pureChecks(), ...(await orchestrationChecks())];
  } finally {
    console.warn = origWarn;
  }
}
