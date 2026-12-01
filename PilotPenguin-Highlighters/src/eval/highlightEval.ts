// src/eval/highlightEval.ts
// 제안 0005: 하이라이트 컷 회귀 평가 하니스 (결정적·오프라인).
// 모델 응답(픽스처)을 실제 앱과 같은 순서로 처리한다:
//   parseAndValidateSegments (영상별) → allocateVideoBudgets/fitSegmentsToTarget (목표 길이가 있을 때)
// 그리고 라벨(사람이 고른 "좋은 순간")과의 겹침, 총 길이, 불변 조건을 점수로 낸다.
// 네트워크·영상 파일·DOM 없이 돌아가므로 CI/로컬에서 프롬프트·검증기 변경을 비교할 수 있다.
import { parseAndValidateSegments } from '../services/gatewayClient.ts';
import {
  allocateVideoBudgets,
  fitSegmentsToTarget,
  getTargetSegmentPolicy,
} from '../services/highlightPolicy.ts';
import type { HighlightMode, HighlightSegment } from '../types/video.ts';

export type Interval = [number, number];

export interface EvalFixtureVideo {
  id: string;
  name?: string;
  duration: number;
  /** 모델 원문 응답. 객체면 JSON.stringify, 문자열이면 그대로(산문·코드펜스 포함 가능), null이면 빈 응답 */
  response: unknown;
  /** 사람이 고른 좋은 순간 (초 단위 [start, end]) */
  labels?: Interval[];
}

export interface EvalFixture {
  name: string;
  description?: string;
  mode: HighlightMode;
  /** 완성 영상 전체 목표 길이(초). 없으면 'auto' (베이스라인) */
  targetSeconds?: number;
  videos: EvalFixtureVideo[];
  /** 고정 기대값 (베이스라인 회귀 검사용, 선택) */
  expect?: {
    segments?: Record<string, Interval[]>;
    totalMin?: number;
    totalMax?: number;
  };
}

export interface VideoEvalResult {
  id: string;
  budget?: number;
  cuts: Interval[];
  total: number;
  labelRecall?: number;
  labelPrecision?: number;
}

export interface FixtureEvalResult {
  name: string;
  mode: HighlightMode;
  targetSeconds?: number;
  cutCount: number;
  total: number;
  /** 목표 대비 오차 비율 (목표가 있을 때만) */
  targetError?: number;
  labelRecall?: number;
  labelPrecision?: number;
  videos: VideoEvalResult[];
  violations: string[];
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r1 = (n: number) => Math.round(n * 10) / 10;

function overlapSeconds(a: ReadonlyArray<Interval>, b: ReadonlyArray<Interval>): number {
  let sum = 0;
  for (const [as, ae] of a) {
    for (const [bs, be] of b) {
      sum += Math.max(0, Math.min(ae, be) - Math.max(as, bs));
    }
  }
  return sum;
}

const lengthOf = (xs: ReadonlyArray<Interval>) => xs.reduce((s, [a, b]) => s + Math.max(0, b - a), 0);

function responseText(response: unknown): string {
  if (response === null || response === undefined) return '';
  return typeof response === 'string' ? response : JSON.stringify(response);
}

function checkInvariants(
  fixture: EvalFixture,
  byVideo: Map<string, HighlightSegment[]>,
  budgets: Record<string, number> | null
): string[] {
  const violations: string[] = [];
  for (const video of fixture.videos) {
    const segs = byVideo.get(video.id) ?? [];
    const d = Math.max(0.2, Math.round(video.duration * 10) / 10);
    if (segs.length === 0) violations.push(`${video.id}: 컷 0개 (영상당 최소 1컷 보장 위반)`);
    const sorted = [...segs].sort((a, b) => a.start - b.start);
    for (let i = 0; i < sorted.length; i++) {
      const s = sorted[i];
      if (!(s.start >= 0 && s.end <= d + 1e-6)) violations.push(`${s.id}: 원본 범위 [0, ${d}] 밖`);
      if (!(s.end > s.start)) violations.push(`${s.id}: 길이 0 이하`);
      if (Math.abs(r1(s.end - s.start) - s.duration) > 0.051) violations.push(`${s.id}: duration 불일치`);
      if (i > 0 && s.start < sorted[i - 1].end - 1e-6) violations.push(`${s.id}: 이전 컷과 겹침`);
    }
    if (fixture.mode === 'story') {
      const budget = budgets?.[video.id];
      const cap = budget !== undefined ? getTargetSegmentPolicy(budget, d, 'story').trimAbove : 5.5;
      // 목표 미달 시 fitSegmentsToTarget가 확장할 수 있으므로 목표가 있을 땐 원본 범위만 본다
      if (budget === undefined) {
        for (const s of segs) if (s.duration > cap + 0.05) violations.push(`${s.id}: story 컷 ${s.duration}초 > 상한 ${cap}초`);
      }
    } else {
      const minGap = 0.6;
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].start < sorted[i - 1].end + minGap - 1e-6 && budgets === null) {
          violations.push(`${sorted[i].id}: 1초 컷 간격 < ${minGap}초`);
        }
      }
    }
  }
  return violations;
}

export function evaluateFixture(fixture: EvalFixture): FixtureEvalResult {
  const budgets =
    typeof fixture.targetSeconds === 'number'
      ? allocateVideoBudgets(fixture.videos, fixture.targetSeconds, fixture.mode)
      : null;

  let all: HighlightSegment[] = [];
  for (const video of fixture.videos) {
    const segs = parseAndValidateSegments(
      responseText(video.response),
      video.duration,
      video.id,
      video.name ?? video.id,
      undefined,
      undefined,
      undefined,
      undefined,
      fixture.mode,
      budgets ? budgets[video.id] : undefined
    );
    all = all.concat(segs);
  }

  if (budgets && typeof fixture.targetSeconds === 'number') {
    const durations = Object.fromEntries(fixture.videos.map((v) => [v.id, v.duration]));
    all = fitSegmentsToTarget(all, durations, fixture.targetSeconds, fixture.mode);
  }

  const byVideo = new Map<string, HighlightSegment[]>();
  for (const s of all) byVideo.set(s.sourceVideoId, [...(byVideo.get(s.sourceVideoId) ?? []), s]);

  let labelSec = 0;
  let labelHit = 0;
  let labeledCutSec = 0;
  const videos: VideoEvalResult[] = fixture.videos.map((video) => {
    const cuts = (byVideo.get(video.id) ?? []).map((s) => [s.start, s.end] as Interval);
    const total = r1(lengthOf(cuts));
    const result: VideoEvalResult = { id: video.id, cuts, total };
    if (budgets) result.budget = budgets[video.id];
    if (video.labels && video.labels.length > 0) {
      const hit = overlapSeconds(cuts, video.labels);
      const lab = lengthOf(video.labels);
      labelSec += lab;
      labelHit += hit;
      labeledCutSec += total;
      result.labelRecall = lab > 0 ? r3(hit / lab) : undefined;
      result.labelPrecision = total > 0 ? r3(hit / total) : undefined;
    }
    return result;
  });

  const total = r1(all.reduce((s, x) => s + x.duration, 0));
  const violations = checkInvariants(fixture, byVideo, budgets);

  if (fixture.expect?.segments) {
    for (const [id, expected] of Object.entries(fixture.expect.segments)) {
      const actual = (byVideo.get(id) ?? []).map((s) => [s.start, s.end]);
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        violations.push(`${id}: 기대 컷 ${JSON.stringify(expected)} ≠ 실제 ${JSON.stringify(actual)}`);
      }
    }
  }
  if (fixture.expect?.totalMin !== undefined && total < fixture.expect.totalMin) {
    violations.push(`총 ${total}초 < 기대 최소 ${fixture.expect.totalMin}초`);
  }
  if (fixture.expect?.totalMax !== undefined && total > fixture.expect.totalMax) {
    violations.push(`총 ${total}초 > 기대 최대 ${fixture.expect.totalMax}초`);
  }

  const out: FixtureEvalResult = {
    name: fixture.name,
    mode: fixture.mode,
    cutCount: all.length,
    total,
    videos,
    violations,
  };
  if (typeof fixture.targetSeconds === 'number') {
    out.targetSeconds = fixture.targetSeconds;
    out.targetError = r3((total - fixture.targetSeconds) / fixture.targetSeconds);
  }
  if (labelSec > 0) {
    out.labelRecall = r3(labelHit / labelSec);
    out.labelPrecision = labeledCutSec > 0 ? r3(labelHit / labeledCutSec) : 0;
  }
  return out;
}

export interface EvalSummary {
  fixtures: number;
  violations: number;
  meanLabelRecall?: number;
  meanAbsTargetError?: number;
}

export function summarize(results: ReadonlyArray<FixtureEvalResult>): EvalSummary {
  const recalls = results.map((r) => r.labelRecall).filter((x): x is number => typeof x === 'number');
  const errors = results.map((r) => r.targetError).filter((x): x is number => typeof x === 'number');
  const summary: EvalSummary = {
    fixtures: results.length,
    violations: results.reduce((s, r) => s + r.violations.length, 0),
  };
  if (recalls.length) summary.meanLabelRecall = r3(recalls.reduce((s, x) => s + x, 0) / recalls.length);
  if (errors.length) summary.meanAbsTargetError = r3(errors.reduce((s, x) => s + Math.abs(x), 0) / errors.length);
  return summary;
}
