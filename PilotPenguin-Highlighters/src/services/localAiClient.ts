// src/services/localAiClient.ts
// 제안 0001: 사용자 PC의 Ollama(OpenAI 호환 /v1)로 하이라이트 분석·자막 다듬기를 직접 호출한다.
// - 게이트웨이·대기열·시크릿을 거치지 않는다 (Ollama는 키가 필요 없다).
// - 이 모듈은 설정 저장, 모델 목록, 연결 시험, 프레임 축소만 맡고, 실제 분석 라우팅은 gatewayClient가 한다.
import type { ExtractedFrame } from '../types/video.ts';
import { getStoredAiProviderMode } from './userApiKeyService.ts';

export const LOCAL_AI_STORAGE_KEY = 'reportist_local_ai_config_v1';
export const DEFAULT_LOCAL_AI_BASE_URL = 'http://localhost:11434';
/** Same-origin nginx reverse proxy path (Proposal 0015 / ISS-003, avoids HTTPS mixed-content & CORS). */
export const SAME_ORIGIN_OLLAMA_BASE_URL = '/ollama';

/** 로컬 모델은 컨텍스트가 작아 보낼 프레임 수·해상도를 줄인다. */
export type LocalImageDetail = 'low' | 'standard' | 'high';

export const LOCAL_IMAGE_DETAIL_PRESETS: Record<LocalImageDetail, { maxFrames: number; maxSide: number }> = {
  low: { maxFrames: 6, maxSide: 384 },
  standard: { maxFrames: 10, maxSide: 512 },
  high: { maxFrames: 16, maxSide: 768 },
};

export interface LocalAiConfig {
  baseUrl: string;
  model: string;
  imageDetail: LocalImageDetail;
}

export const RECOMMENDED_LOCAL_VISION_MODELS = ['qwen2.5vl:7b', 'gemma3:12b', 'llama3.2-vision:11b'];

const DEFAULT_LOCAL_AI_CONFIG: LocalAiConfig = {
  baseUrl: DEFAULT_LOCAL_AI_BASE_URL,
  model: '',
  imageDetail: 'standard',
};

export const normalizeLocalBaseUrl = (url: string | undefined): string => {
  const cleaned = (url ?? '').trim().replace(/\/+$/, '').replace(/\/v1$/, '');
  return cleaned || DEFAULT_LOCAL_AI_BASE_URL;
};

const normalizeBaseUrl = normalizeLocalBaseUrl;

export function getStoredLocalAiConfig(): LocalAiConfig {
  try {
    const raw = localStorage.getItem(LOCAL_AI_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_AI_CONFIG };
    const p = JSON.parse(raw) as Partial<LocalAiConfig>;
    return {
      baseUrl: normalizeBaseUrl(typeof p.baseUrl === 'string' ? p.baseUrl : undefined),
      model: typeof p.model === 'string' ? p.model.trim() : '',
      imageDetail: p.imageDetail && p.imageDetail in LOCAL_IMAGE_DETAIL_PRESETS ? p.imageDetail : 'standard',
    };
  } catch {
    return { ...DEFAULT_LOCAL_AI_CONFIG };
  }
}

export function setStoredLocalAiConfig(patch: Partial<LocalAiConfig>): LocalAiConfig {
  const next: LocalAiConfig = { ...getStoredLocalAiConfig(), ...patch };
  next.baseUrl = normalizeBaseUrl(next.baseUrl);
  next.model = next.model.trim();
  try {
    localStorage.setItem(LOCAL_AI_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // localStorage 불가 환경은 저장하지 않는다
  }
  return next;
}

/** 분석·자막이 로컬 Ollama로 가는지 여부 (AI 공급 모드가 'local') */
export function isLocalAiActive(): boolean {
  return getStoredAiProviderMode() === 'local';
}

export const getLocalChatCompletionsUrl = (config: LocalAiConfig = getStoredLocalAiConfig()): string =>
  `${normalizeBaseUrl(config.baseUrl)}/v1/chat/completions`;

/** Ollama에 닿지 못했거나(CORS·꺼짐) 모델이 없을 때. 호출자는 도움말을 보여주고 로컬 규칙으로 폴백한다. */
export class LocalAiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LocalAiUnavailableError';
  }
}

export interface LocalModelInfo {
  name: string;
  /** null = 판별 불가 (구버전 Ollama) */
  vision: boolean | null;
  sizeLabel?: string;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** /api/tags(+ /api/show capabilities)로 설치된 모델과 비전 지원 여부를 가져온다. */
export async function listLocalModels(baseUrl: string, timeoutMs = 6000): Promise<LocalModelInfo[]> {
  const root = normalizeBaseUrl(baseUrl);
  const res = await fetchWithTimeout(`${root}/api/tags`, { method: 'GET' }, timeoutMs);
  if (!res.ok) throw new LocalAiUnavailableError(`Ollama /api/tags HTTP ${res.status}`);
  const data = (await res.json()) as {
    models?: Array<{ name?: string; model?: string; details?: { families?: string[] | null; parameter_size?: string } }>;
  };
  const models = (data.models ?? []).filter((m) => typeof (m.name ?? m.model) === 'string');

  return Promise.all(
    models.map(async (m): Promise<LocalModelInfo> => {
      const name = (m.name ?? m.model) as string;
      const families = (m.details?.families ?? []).map((f) => f.toLowerCase());
      let vision: boolean | null = families.some((f) => f === 'clip' || f === 'mllama') ? true : null;
      if (vision === null) {
        try {
          const show = await fetchWithTimeout(
            `${root}/api/show`,
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: name }) },
            timeoutMs
          );
          if (show.ok) {
            const info = (await show.json()) as { capabilities?: string[] };
            if (Array.isArray(info.capabilities)) vision = info.capabilities.includes('vision');
          }
        } catch {
          // 판별 불가로 둔다
        }
      }
      return { name, vision, sizeLabel: m.details?.parameter_size };
    })
  );
}

/** 설정 화면의 연결 테스트. CORS 차단과 서버 꺼짐은 브라우저에서 구분되지 않으므로 같은 도움말을 보여준다. */
export async function testLocalAi(baseUrl: string): Promise<{ ok: boolean; models?: LocalModelInfo[]; error?: string }> {
  try {
    const models = await listLocalModels(baseUrl);
    return { ok: true, models };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** 고르게 간격을 둔 프레임 index (첫·끝 프레임 포함) */
export function pickEvenlySpacedIndices(total: number, max: number): number[] {
  if (total <= max) return Array.from({ length: total }, (_, i) => i);
  if (max <= 1) return [0];
  const out = new Set<number>();
  for (let k = 0; k < max; k++) out.add(Math.round((k * (total - 1)) / (max - 1)));
  return [...out].sort((a, b) => a - b);
}

async function downscaleDataUrl(dataUrl: string, maxSide: number): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return dataUrl;
  const img = new Image();
  img.src = dataUrl;
  try {
    await img.decode();
  } catch {
    return dataUrl;
  }
  const longSide = Math.max(img.naturalWidth, img.naturalHeight);
  if (!longSide || longSide <= maxSide) return dataUrl;
  const scale = maxSide / longSide;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

/** 로컬 모델용: 프레임 수를 줄이고 긴 변을 maxSide로 축소한다. 타임스탬프는 그대로 둔다. */
export async function prepareLocalFrames(
  frames: ExtractedFrame[],
  detail: LocalImageDetail = getStoredLocalAiConfig().imageDetail
): Promise<ExtractedFrame[]> {
  const { maxFrames, maxSide } = LOCAL_IMAGE_DETAIL_PRESETS[detail];
  const picked = pickEvenlySpacedIndices(frames.length, maxFrames).map((i) => frames[i]);
  return Promise.all(picked.map(async (f) => ({ ...f, dataUrl: await downscaleDataUrl(f.dataUrl, maxSide) })));
}

/** 브라우저 fetch의 네트워크/CORS 실패 메시지인지 */
export function isNetworkLikeError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /Failed to fetch|NetworkError|Load failed|fetch failed|ECONNREFUSED|CORS/i.test(msg);
}
