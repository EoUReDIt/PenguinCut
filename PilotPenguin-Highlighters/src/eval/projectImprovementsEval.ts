// src/eval/projectImprovementsEval.ts
// Deterministic unit checks for Proposals 0013, 0014, and 0015 (ISS-001, ISS-002, ISS-003).
// Runs automatically inside `npm run verify:highlights`.

import {
  computeVideoSetSignature,
  shouldReplaceProjectTitle,
} from '../services/projectTitleState.ts';
import { resolveOutroDisplayName } from '../services/hyperframesIntroOutroRenderer.ts';
import {
  getLocalChatCompletionsUrl,
  normalizeLocalBaseUrl,
  SAME_ORIGIN_OLLAMA_BASE_URL,
} from '../services/localAiClient.ts';
import {
  isCodecReclaimedError,
  normalizeVideoChunkMeta,
} from '../services/webCodecsResilience.ts';
import { computeFramePlacement } from '../services/previewCompositorBase.ts';

export interface ImprovementCheckResult {
  name: string;
  ok: boolean;
  got?: unknown;
  expect?: unknown;
}

export function runProjectImprovementsChecks(): ImprovementCheckResult[] {
  const results: ImprovementCheckResult[] = [];

  // --- ISS-001 / Proposal 0013: Back-to-back stale title replacement ---
  {
    const replacePrevAi = shouldReplaceProjectTitle({
      currentTitle: 'Golden Hour Harbor Walk',
      defaultTitle: 'My Highlight',
      lastAiGeneratedTitle: 'Golden Hour Harbor Walk',
      videoSetChanged: true,
    });
    results.push({
      name: '0013: replaces previous AI-generated title on back-to-back analysis',
      ok: replacePrevAi === true,
      got: replacePrevAi,
      expect: true,
    });

    const keepManualTitle = shouldReplaceProjectTitle({
      currentTitle: 'Family Summer Trip 2026',
      defaultTitle: 'My Highlight',
      lastAiGeneratedTitle: 'Golden Hour Harbor Walk',
      videoSetChanged: true,
    });
    results.push({
      name: '0013: preserves explicit user-typed custom title',
      ok: keepManualTitle === false,
      got: keepManualTitle,
      expect: false,
    });

    const replaceGeneric = shouldReplaceProjectTitle({
      currentTitle: 'Highlights',
      defaultTitle: 'My Highlight',
      lastAiGeneratedTitle: '',
      videoSetChanged: false,
    });
    results.push({
      name: '0013: replaces generic/placeholder title',
      ok: replaceGeneric === true,
      got: replaceGeneric,
      expect: true,
    });

    const sigA = computeVideoSetSignature(['vid-1', 'vid-2']);
    const sigB = computeVideoSetSignature(['vid-3']);
    results.push({
      name: '0013: video-set signature distinguishes back-to-back video batches',
      ok: sigA === 'vid-1|vid-2' && sigB === 'vid-3',
      got: { sigA, sigB },
    });
  }

  // --- ISS-002 / Proposal 0014: Editable Outro Name ---
  {
    const explicit = resolveOutroDisplayName(
      { outroName: '  @PilotPenguin  ', channelText: '@oldchannel' },
      'Fallback'
    );
    results.push({
      name: '0014: resolveOutroDisplayName prefers explicit outroName over channelText',
      ok: explicit === '@PilotPenguin',
      got: explicit,
      expect: '@PilotPenguin',
    });

    const fallbackChannel = resolveOutroDisplayName(
      { outroName: '   ', channelText: '@creator' },
      'PilotPenguin'
    );
    results.push({
      name: '0014: resolveOutroDisplayName falls back to channelText when outroName blank',
      ok: fallbackChannel === '@creator',
      got: fallbackChannel,
      expect: '@creator',
    });

    const fallbackDefault = resolveOutroDisplayName(
      { outroName: '', channelText: '' },
      'PilotPenguin'
    );
    results.push({
      name: '0014: resolveOutroDisplayName uses modern fallback instead of legacy Reportist',
      ok: fallbackDefault === 'PilotPenguin',
      got: fallbackDefault,
      expect: 'PilotPenguin',
    });
  }

  // --- ISS-003 / Proposal 0015: Same-origin /ollama reverse proxy ---
  {
    const normProxy = normalizeLocalBaseUrl('/ollama/');
    results.push({
      name: '0015: normalizeLocalBaseUrl preserves relative /ollama proxy path',
      ok: normProxy === SAME_ORIGIN_OLLAMA_BASE_URL,
      got: normProxy,
      expect: '/ollama',
    });

    const normProxyV1 = normalizeLocalBaseUrl('/ollama/v1/');
    results.push({
      name: '0015: normalizeLocalBaseUrl strips trailing /v1 from /ollama/v1/',
      ok: normProxyV1 === '/ollama',
      got: normProxyV1,
      expect: '/ollama',
    });

    const chatUrl = getLocalChatCompletionsUrl({
      baseUrl: '/ollama',
      model: 'qwen2.5vl:7b',
      imageDetail: 'standard',
    });
    results.push({
      name: '0015: getLocalChatCompletionsUrl builds /ollama/v1/chat/completions',
      ok: chatUrl === '/ollama/v1/chat/completions',
      got: chatUrl,
      expect: '/ollama/v1/chat/completions',
    });
  }

  // --- ISS-006: WebCodecs codec reclamation resilience ---
  {
    const reclaimed = isCodecReclaimedError(new Error('Codec reclaimed due to inactivity.'));
    results.push({
      name: '0016: detects Chromium codec reclaimed due to inactivity error',
      ok: reclaimed === true,
      got: reclaimed,
      expect: true,
    });

    const closedErr = isCodecReclaimedError({ name: 'InvalidStateError', message: 'Cannot call encode on a closed codec.' });
    results.push({
      name: '0016: detects closed codec InvalidStateError',
      ok: closedErr === true,
      got: closedErr,
      expect: true,
    });

    const unrelated = isCodecReclaimedError(new Error('Unsupported video resolution'));
    results.push({
      name: '0016: does not misclassify unrelated WebCodecs errors as reclamation',
      ok: unrelated === false,
      got: unrelated,
      expect: false,
    });

    const normalizedMeta = normalizeVideoChunkMeta({
      decoderConfig: {
        codec: 'avc1.640028',
        colorSpace: null as unknown as VideoColorSpaceInit,
      },
    });
    results.push({
      name: '0016: normalizes null decoderConfig.colorSpace to undefined for mp4-muxer',
      ok: normalizedMeta?.decoderConfig?.colorSpace === undefined,
      got: normalizedMeta?.decoderConfig?.colorSpace,
      expect: undefined,
    });
  }

  // --- ISS-007: 9:16 video alignment (16:9 -> 9:16 without cutoff) ---
  {
    const p16to9 = computeFramePlacement({
      rawWidth: 1920,
      rawHeight: 1080,
      targetWidth: 1080,
      targetHeight: 1920,
      orientation: 'portrait',
    });
    results.push({
      name: '0017: 16:9 into 9:16 defaults to blur-fit with 0px cropped and centered height',
      ok:
        p16to9.mode === 'blur-fit' &&
        p16to9.sx === 0 &&
        p16to9.sy === 0 &&
        p16to9.sWidth === 1920 &&
        p16to9.sHeight === 1080 &&
        p16to9.dWidth === 1080 &&
        p16to9.dHeight === 608 &&
        p16to9.dx === 0 &&
        p16to9.dy === 656 &&
        p16to9.needsBackdrop === true,
      got: p16to9,
    });

    const nativePortrait = computeFramePlacement({
      rawWidth: 1080,
      rawHeight: 1920,
      targetWidth: 1080,
      targetHeight: 1920,
      orientation: 'portrait',
      fitMode: 'blur-fit',
    });
    results.push({
      name: '0017: native 9:16 source fills 9:16 frame edge-to-edge without backdrop',
      ok:
        nativePortrait.dWidth === 1080 &&
        nativePortrait.dHeight === 1920 &&
        nativePortrait.dx === 0 &&
        nativePortrait.dy === 0 &&
        nativePortrait.needsBackdrop === false,
      got: nativePortrait,
    });

    const rotatedPortrait = computeFramePlacement({
      rawWidth: 1920,
      rawHeight: 1080,
      targetWidth: 1080,
      targetHeight: 1920,
      orientation: 'portrait',
      rotation: 90,
      fitMode: 'blur-fit',
    });
    results.push({
      name: '0017: 16:9 rotated 90° fills 9:16 frame cleanly without bars',
      ok:
        rotatedPortrait.dWidth === 1080 &&
        rotatedPortrait.dHeight === 1920 &&
        rotatedPortrait.needsBackdrop === false,
      got: rotatedPortrait,
    });

    const portraitCoverLeft = computeFramePlacement({
      rawWidth: 1920,
      rawHeight: 1080,
      targetWidth: 1080,
      targetHeight: 1920,
      orientation: 'portrait',
      fitMode: 'cover',
      cropOffsetXRatio: 0,
    });
    results.push({
      name: '0017: explicit cover mode in 9:16 honors cropOffsetXRatio for horizontal pan',
      ok:
        portraitCoverLeft.mode === 'cover' &&
        portraitCoverLeft.sx === 0 &&
        portraitCoverLeft.sWidth === 608 &&
        portraitCoverLeft.dWidth === 1080 &&
        portraitCoverLeft.dHeight === 1920,
      got: portraitCoverLeft,
    });

    const landscapeUnchanged = computeFramePlacement({
      rawWidth: 1920,
      rawHeight: 1080,
      targetWidth: 1920,
      targetHeight: 1080,
      orientation: 'landscape',
    });
    results.push({
      name: '0017: 16:9 landscape output remains full-bleed cover',
      ok:
        landscapeUnchanged.mode === 'cover' &&
        landscapeUnchanged.dWidth === 1920 &&
        landscapeUnchanged.dHeight === 1080 &&
        landscapeUnchanged.needsBackdrop === false,
      got: landscapeUnchanged,
    });
  }

  return results;
}
