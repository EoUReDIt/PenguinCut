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

  return results;
}
