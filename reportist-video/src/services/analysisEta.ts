// services/analysisEta.ts
// Smooth, non-jumpy remaining-time (ETA) estimation and formatting for AI video analysis.

export type AnalysisBackendKind = 'cloud' | 'local-ollama' | 'local-rules';

export interface InitialAnalysisPriorInput {
  /** Number of videos that actually need frame extraction + AI analysis (not cached/reused) */
  videosToAnalyzeCount: number;
  /** Number of videos reusing previously analyzed highlights */
  reusedVideosCount: number;
  /** Combined duration (seconds) of videos being analyzed */
  totalSourceDurationSec: number;
  /** Parallel worker concurrency (default 4) */
  concurrency?: number;
  /** Active AI backend speed profile */
  backendKind?: AnalysisBackendKind;
  /** Whether music-assisted beat analysis is enabled */
  hasMusicAssist?: boolean;
  /** Whether shot-boundary snapping is enabled */
  enableSnapCuts?: boolean;
  /** Whether speech-safe cut avoidance is enabled */
  enableSpeechSafe?: boolean;
}

export interface EstimateRemainingInput {
  /** Seconds elapsed since analysis started */
  elapsedSec: number;
  /** Overall analysis progress (0–100) */
  progressPercent: number;
  /** Initial total-duration prior in seconds */
  priorTotalSec: number;
  /** Previous smoothed remaining-seconds value for anti-jitter damping */
  previousRemainingSec?: number;
  /** Optional server-reported queue wait in seconds when queued */
  queueWaitSec?: number;
}

type UiTranslator = (source: string, params?: Record<string, string | number>) => string;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Estimates a reasonable initial total duration (seconds) before live progress ticks arrive,
 * so the progress bar immediately shows a calm, realistic ETA instead of jumping wildly.
 */
export function computeInitialAnalysisPriorSec(input: InitialAnalysisPriorInput): number {
  const analyzeCount = Math.max(0, input.videosToAnalyzeCount);
  const totalCount = analyzeCount + Math.max(0, input.reusedVideosCount);
  const concurrency = Math.max(1, input.concurrency ?? 4);
  const backendKind = input.backendKind ?? 'cloud';

  // Post-processing baseline (global selection, subtitles, title, seed pool, thumbnail)
  let postProcessSec = backendKind === 'local-rules' ? 2.5 : 4.5;
  if (input.hasMusicAssist) postProcessSec += 2.0;
  if (input.enableSnapCuts && totalCount > 0) postProcessSec += Math.min(5, totalCount * 0.6);
  if (input.enableSpeechSafe && totalCount > 0) postProcessSec += Math.min(5, totalCount * 0.6);

  if (analyzeCount === 0) {
    return Math.max(4, Math.round(postProcessSec));
  }

  const waves = Math.ceil(analyzeCount / concurrency);
  const avgDuration =
    analyzeCount > 0 && input.totalSourceDurationSec > 0
      ? input.totalSourceDurationSec / analyzeCount
      : 15;
  // Longer clips extract slightly more frames and may use two-pass sampling
  const durationFactorSec = clamp(avgDuration / 22, 0, 8);

  const baseWaveSec =
    backendKind === 'local-rules'
      ? 2.2
      : backendKind === 'local-ollama'
      ? 16 + durationFactorSec * 1.25
      : 10 + durationFactorSec;

  return clamp(Math.round(waves * baseWaveSec + postProcessSec), 5, 480);
}

/**
 * Computes a smoothed remaining-time estimate (seconds) by blending the initial prior
 * with the live observed completion pace as progress advances.
 */
export function estimateAnalysisRemainingSec(input: EstimateRemainingInput): number {
  const pct = clamp(Number.isFinite(input.progressPercent) ? input.progressPercent : 0, 0, 100);
  if (pct >= 100) return 0;

  const elapsed = Math.max(0, Number.isFinite(input.elapsedSec) ? input.elapsedSec : 0);
  const priorTotal = Math.max(4, Number.isFinite(input.priorTotalSec) ? input.priorTotalSec : 16);

  // If the prior is exceeded while still early, softly extend the prior horizon rather than dropping to 0
  const priorRemaining = Math.max(pct >= 96 ? 1.5 : 3, priorTotal - elapsed);

  let rawRemaining = priorRemaining;
  if (pct >= 6 && elapsed >= 1.5) {
    const observedRemaining = (elapsed * (100 - pct)) / pct;
    // Ramp observed weight smoothly from 0 at 6% up to 0.85 at 55%+
    const observedWeight = clamp((pct - 6) / 49, 0, 0.85);
    rawRemaining = (1 - observedWeight) * priorRemaining + observedWeight * observedRemaining;
  }

  if (input.queueWaitSec && input.queueWaitSec > 0) {
    rawRemaining = Math.max(rawRemaining, input.queueWaitSec + 8);
  }

  // Keep a small honest floor until finalization completes so we never freeze on "0s left"
  const minFloor = pct >= 98 ? 1 : 2;
  rawRemaining = clamp(rawRemaining, minFloor, 600);

  const prev = input.previousRemainingSec;
  if (prev === undefined || !Number.isFinite(prev)) {
    return rawRemaining;
  }

  // Asymmetric exponential smoothing: count down smoothly, absorb sudden slowdowns gently
  const alpha = rawRemaining > prev ? 0.18 : 0.3;
  const smoothed = prev * (1 - alpha) + rawRemaining * alpha;
  return clamp(smoothed, minFloor, 600);
}

/**
 * Formats estimated remaining seconds into a clean, localized countdown label.
 */
export function formatAnalysisEta(
  remainingSec: number | undefined,
  progressPercent: number,
  ui: UiTranslator
): string {
  const pct = clamp(Number.isFinite(progressPercent) ? progressPercent : 0, 0, 100);
  if (pct >= 99 || (remainingSec !== undefined && Number.isFinite(remainingSec) && remainingSec <= 1.5)) {
    return ui('거의 완료됐어요…');
  }
  if (remainingSec === undefined || !Number.isFinite(remainingSec)) {
    return ui('남은 시간 계산 중…');
  }

  const totalSec = Math.max(2, Math.ceil(remainingSec));
  if (totalSec < 60) {
    return ui('약 {sec}초 남음', { sec: totalSec });
  }

  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (sec === 0) {
    return ui('약 {min}분 남음', { min });
  }
  return ui('약 {min}분 {sec}초 남음', { min, sec });
}
