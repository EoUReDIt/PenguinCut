// src/eval/selectionEval.ts
// 제안 0010: 영상 전체 하이라이트 선택 결정적 자체 검사.
// - selectGlobal: 강한 영상/지루한 영상, 1컷 보장, 같은 점수 분산, 영상별 상한, 폴백 점수, 순서 유지
// - reinsertCandidate: 시간순 자리, 겹침 거부
// - candidateBudget / shouldUseGlobalSelection: 예산 여유·켜짐 조건
// - parseAndValidateSegments: score / clipInterest 읽기와 기본값
// npm run verify:highlights 가 함께 실행한다 (네트워크·영상 파일·DOM 불필요).
import {
  candidateBudget,
  DEFAULT_SCORE,
  FALLBACK_SCORE,
  reinsertCandidate,
  selectGlobal,
  shouldUseGlobalSelection,
} from '../services/highlightSelection.ts';
import { clipCapSec } from '../services/highlightPolicy.ts';
import { parseAndValidateSegments } from '../services/gatewayClient.ts';
import type { HighlightSegment } from '../types/video.ts';

export interface SelectionCheckResult {
  name: string;
  ok: boolean;
  got?: unknown;
  expect?: unknown;
  note?: string;
}

const check = (name: string, ok: boolean, got?: unknown, expect?: unknown, note?: string): SelectionCheckResult => ({
  name,
  ok,
  got,
  expect,
  note,
});

const seg = (
  video: string,
  start: number,
  end: number,
  score?: number,
  clipInterest?: number
): HighlightSegment => ({
  id: `${video}-${start}`,
  sourceVideoId: video,
  sourceVideoName: video,
  start,
  end,
  duration: Math.round((end - start) * 10) / 10,
  reason: `${video} ${start}`,
  ...(score !== undefined ? { score } : {}),
  ...(clipInterest !== undefined ? { clipInterest } : {}),
});

/** 영상 하나에 len초짜리 후보를 count개 (간격 gap) */
const candidatesFor = (video: string, count: number, len: number, score?: number, interest?: number, gap = 2) =>
  Array.from({ length: count }, (_, i) => seg(video, i * (len + gap), i * (len + gap) + len, score, interest));

const sum = (segs: HighlightSegment[]) => Math.round(segs.reduce((s, x) => s + x.duration, 0) * 10) / 10;

export function runSelectionChecks(): SelectionCheckResult[] {
  const out: SelectionCheckResult[] = [];

  // 1) 강한 영상 + 지루한(기준 미만) 영상: 강한 영상이 시간을 대부분 가져가고 지루한 영상은 빠진다
  {
    const strong = candidatesFor('strong', 12, 6, 0.9, 0.9);
    const dull = candidatesFor('dull', 12, 6, 0.2, 0.1);
    const r = selectGlobal([...strong, ...dull], { strong: 300, dull: 300 }, 60, { mode: 'story' });
    const total = sum(r.selected);
    out.push(check('strong vs dull: strong clip takes most of the time', (r.secondsByClip.strong ?? 0) >= 0.9 * total, r.secondsByClip));
    out.push(check('strong vs dull: dull clip below threshold is dropped', r.droppedClips.includes('dull'), r.droppedClips, ['dull']));
    out.push(check('strong vs dull: total within ±5% of target', total >= 57 && total <= 63, total, '57–63'));
  }

  // 2) 같은 점수·같은 흥미도: 기존(고르게 나누기)처럼 퍼진다
  {
    const a = candidatesFor('a', 10, 5);
    const b = candidatesFor('b', 10, 5);
    const c = candidatesFor('c', 10, 5);
    const r = selectGlobal([...a, ...b, ...c], { a: 200, b: 200, c: 200 }, 60, { mode: 'story' });
    const secs = Object.values(r.secondsByClip);
    const spread = Math.max(...secs) - Math.min(...secs);
    out.push(check('equal scores: time spreads evenly (spread ≤ one cut)', spread <= 5 + 1e-6, r.secondsByClip));
    out.push(check('equal scores: no clip dropped', r.droppedClips.length === 0, r.droppedClips, []));
  }

  // 3) 영상별 상한: 보장 영상이 2개 이상이면 한 영상이 목표의 70%를 넘지 않는다
  {
    const hot = candidatesFor('hot', 20, 5, 0.95, 0.9);
    const ok = candidatesFor('ok', 20, 5, 0.4, 0.5);
    const r = selectGlobal([...hot, ...ok], { hot: 400, ok: 400 }, 100, { mode: 'story' });
    out.push(check('share cap: hot clip ≤ 70% of target', (r.secondsByClip.hot ?? 0) <= 70 + 1e-6, r.secondsByClip.hot, '≤ 70'));
    out.push(check('share cap: ok clip still gets the rest', (r.secondsByClip.ok ?? 0) >= 25, r.secondsByClip.ok, '≥ 25'));
  }

  // 4) 폴백 점수(0.3)는 AI가 고른 컷(기본 0.5 이상)에 밀린다
  {
    const ai = candidatesFor('ai', 6, 5, undefined, 0.6);
    const fb = candidatesFor('fb', 6, 5, FALLBACK_SCORE, 0.6);
    const r = selectGlobal([...ai, ...fb], { ai: 200, fb: 200 }, 30, { mode: 'story' });
    out.push(check('fallback cuts lose to AI picks', (r.secondsByClip.ai ?? 0) > (r.secondsByClip.fb ?? 0), r.secondsByClip));
    out.push(check('fallback-only clip still gets its guaranteed cut', (r.secondsByClip.fb ?? 0) >= 5, r.secondsByClip.fb, '≥ 5'));
  }

  // 5) 순서 유지: 선택 결과는 원래 후보 순서의 부분열
  {
    const cands = [...candidatesFor('x', 8, 4, 0.3, 0.7), ...candidatesFor('y', 8, 4, 0.8, 0.7)];
    const r = selectGlobal(cands, { x: 200, y: 200 }, 30, { mode: 'story' });
    const order = cands.map((c) => c.id);
    const idx = r.selected.map((s) => order.indexOf(s.id));
    const sorted = idx.every((v, i) => i === 0 || v > idx[i - 1]);
    out.push(check('order preserved (subsequence of candidates)', sorted, idx));
    out.push(check('selected + unused = candidates', r.selected.length + r.unused.length === cands.length, r.selected.length + r.unused.length, cands.length));
  }

  // 6) 흥미도 기준을 넘는 영상이 없으면 가장 흥미로운 영상 하나는 남긴다
  {
    const p = candidatesFor('p', 5, 5, 0.5, 0.2);
    const q = candidatesFor('q', 5, 5, 0.5, 0.1);
    const r = selectGlobal([...p, ...q], { p: 100, q: 100 }, 20, { mode: 'story' });
    out.push(check('no clip above threshold: most interesting one kept', (r.secondsByClip.p ?? 0) > 0, r.secondsByClip));
  }

  // 7) reinsertCandidate
  {
    const segs = [seg('a', 0, 4), seg('a', 20, 24), seg('b', 0, 4)];
    const mid = reinsertCandidate(segs, seg('a', 10, 14));
    out.push(check('reinsert: placed between same-video cuts in time order', mid?.map((s) => s.id).join(',') === 'a-0,a-10,a-20,b-0', mid?.map((s) => s.id)));
    const first = reinsertCandidate([seg('b', 0, 4), seg('a', 20, 24)], seg('a', 5, 8));
    out.push(check('reinsert: before the first same-video cut when earliest', first?.map((s) => s.id).join(',') === 'b-0,a-5,a-20', first?.map((s) => s.id)));
    const end = reinsertCandidate([seg('a', 0, 4)], seg('c', 3, 6));
    out.push(check('reinsert: new clip goes to the end', end?.map((s) => s.id).join(',') === 'a-0,c-3', end?.map((s) => s.id)));
    const overlap = reinsertCandidate(segs, seg('a', 2, 6));
    out.push(check('reinsert: overlapping cut is refused', overlap === null, overlap));
  }

  // 8) candidateBudget: 1.5배 여유, 영상 상한 이내
  {
    const cap = clipCapSec(120, 'story');
    const b = candidateBudget(20, 120, 'story');
    out.push(check('candidateBudget: headroom ×1.5', b === Math.min(cap, 30), b, Math.min(cap, 30)));
    const big = candidateBudget(1000, 120, 'story');
    out.push(check('candidateBudget: never above clip cap', big <= cap + 0.05, big, `≤ ${cap}`));
  }

  // 9) shouldUseGlobalSelection
  out.push(check('global selection: on for target + 2 clips', shouldUseGlobalSelection(60, 2, false) === true));
  out.push(check('global selection: off with one clip', shouldUseGlobalSelection(60, 1, false) === false));
  out.push(check('global selection: off without target', shouldUseGlobalSelection(undefined, 3, false) === false));
  out.push(check('global selection: off when balancing clips', shouldUseGlobalSelection(60, 3, true) === false));

  // 10) 파서: score / clipInterest
  {
    const raw = JSON.stringify({
      clipInterest: 0.8,
      segments: [
        { start: 2, end: 7, score: 0.9, reason: 'jump' },
        { start: 20, end: 25, reason: 'wave' },
      ],
    });
    const segs = parseAndValidateSegments(raw, 60, 'v', 'v', undefined, undefined, undefined, undefined, 'story');
    const scores = segs.map((s) => s.score);
    out.push(check('parser: reads score, defaults to 0.5', JSON.stringify(scores) === JSON.stringify([0.9, DEFAULT_SCORE]), scores));
    const clampRaw = JSON.stringify({ segments: [{ start: 10, end: 15, score: '1.7', reason: 'clamped' }] });
    const clamped = parseAndValidateSegments(clampRaw, 60, 'v', 'v', undefined, undefined, undefined, undefined, 'story');
    out.push(check('parser: string score clamped to 1', clamped[0]?.score === 1, clamped.map((s) => s.score)));
    out.push(check('parser: clipInterest attached to every segment', segs.length > 0 && segs.every((s) => s.clipInterest === 0.8), segs.map((s) => s.clipInterest)));
    const fallback = parseAndValidateSegments('not json at all', 60, 'v', 'v', undefined, undefined, undefined, undefined, 'story');
    out.push(check('parser: fallback cuts get score 0.3', fallback.length > 0 && fallback.every((s) => s.score === FALLBACK_SCORE), fallback.map((s) => s.score)));
  }

  return out;
}
