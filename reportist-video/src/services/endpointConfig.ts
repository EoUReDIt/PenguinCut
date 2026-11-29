// src/services/endpointConfig.ts
// 제안 0002: 호스팅 게이트웨이·분석 대기열 엔드포인트 단일 설정 모듈.
// 우선순위: 런타임 오버라이드(localStorage) → VITE_* 빌드 환경 변수 → 내장 기본값.
// - 호스팅 게이트웨이 OFF면 게이트웨이와 대기열을 절대 호출하지 않는다 (조용히 호스팅으로 새지 않음).
//   이때 분석은 로컬(0001)/직접 키(0003) 경로 또는 네트워크 없는 스마트 로컬 폴백으로만 동작한다.

export const ENDPOINTS_STORAGE_KEY = 'reportist_endpoints_v1';

/** 업스트림 기본 대기열. 포크는 VITE_ANALYZER_QUEUE_URL로 자체 배포를 지정하거나 대기열을 끄는 것을 권장한다. */
const BUILTIN_ANALYZER_QUEUE_URL = 'https://younginpiniti-coin-bridge.hf.space';

export interface EndpointOverrides {
  hostedGatewayEnabled?: boolean;
  /** 빈 문자열 = 같은 출처의 /v1 (Vercel 리라이트 / Vite 프록시) */
  gatewayUrl?: string;
  analyzerQueueEnabled?: boolean;
  analyzerQueueUrl?: string;
}

const env = (import.meta.env ?? {}) as Record<string, string | undefined>;

export const normalizeUrl = (url: string | undefined): string => (url ?? '').trim().replace(/\/+$/, '');

export function parseBoolFlag(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  return !['false', '0', 'off', 'no'].includes(raw.trim().toLowerCase());
}

export function getEndpointOverrides(): EndpointOverrides {
  try {
    const raw = localStorage.getItem(ENDPOINTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const p = parsed as Record<string, unknown>;
    const out: EndpointOverrides = {};
    if (typeof p.hostedGatewayEnabled === 'boolean') out.hostedGatewayEnabled = p.hostedGatewayEnabled;
    if (typeof p.gatewayUrl === 'string') out.gatewayUrl = p.gatewayUrl;
    if (typeof p.analyzerQueueEnabled === 'boolean') out.analyzerQueueEnabled = p.analyzerQueueEnabled;
    if (typeof p.analyzerQueueUrl === 'string') out.analyzerQueueUrl = p.analyzerQueueUrl;
    return out;
  } catch {
    return {};
  }
}

/** 부분 갱신. 값을 undefined로 주면 해당 오버라이드를 지워 빌드 기본값으로 되돌린다. */
export function setEndpointOverrides(patch: EndpointOverrides): EndpointOverrides {
  const next: EndpointOverrides = { ...getEndpointOverrides() };
  for (const key of Object.keys(patch) as Array<keyof EndpointOverrides>) {
    const value = patch[key];
    if (value === undefined) delete next[key];
    else (next as Record<string, unknown>)[key] = typeof value === 'string' ? normalizeUrl(value) : value;
  }
  try {
    if (Object.keys(next).length === 0) localStorage.removeItem(ENDPOINTS_STORAGE_KEY);
    else localStorage.setItem(ENDPOINTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // localStorage 불가 환경은 빌드 기본값만 사용
  }
  return next;
}

/** 빌드 기본값: VITE_HOSTED_GATEWAY_ENABLED (기본 true = 업스트림 동작 유지) */
export const isHostedGatewayEnabledByDefault = (): boolean =>
  parseBoolFlag(env.VITE_HOSTED_GATEWAY_ENABLED, true);

export function isHostedGatewayEnabled(): boolean {
  return getEndpointOverrides().hostedGatewayEnabled ?? isHostedGatewayEnabledByDefault();
}

/** 게이트웨이 기본 URL. 빈 문자열이면 같은 출처 /v1. */
export const getDefaultGatewayUrl = (): string => normalizeUrl(env.VITE_GATEWAY_URL);

export function getGatewayUrl(): string {
  const override = getEndpointOverrides().gatewayUrl;
  return override !== undefined ? normalizeUrl(override) : getDefaultGatewayUrl();
}

export const getDefaultAnalyzerQueueUrl = (): string =>
  normalizeUrl(env.VITE_ANALYZER_QUEUE_URL) || BUILTIN_ANALYZER_QUEUE_URL;

export function getAnalyzerQueueUrl(): string {
  const override = getEndpointOverrides().analyzerQueueUrl;
  return override ? normalizeUrl(override) : getDefaultAnalyzerQueueUrl();
}

/**
 * 제안 0004: 빌드 기본값. VITE_ANALYZER_QUEUE_ENABLED가 있으면 그 값을 따르고,
 * 없으면 VITE_ANALYZER_QUEUE_URL(자체 배포)이 지정된 경우에만 켠다.
 * 포크 빌드가 업스트림 소유자의 HF Space를 조용히 호출하지 않게 하기 위함.
 */
export const isAnalyzerQueueEnabledByDefault = (): boolean =>
  parseBoolFlag(env.VITE_ANALYZER_QUEUE_ENABLED, normalizeUrl(env.VITE_ANALYZER_QUEUE_URL) !== '');

/**
 * 분석 대기열 사용 여부. 호스팅 게이트웨이가 꺼져 있으면 대기열도 항상 꺼진다
 * (대기열 워커가 결국 같은 호스팅 AI를 쓰므로). 대기열이 꺼져 있으면 분석은 게이트웨이를 직접 호출한다.
 */
export function isAnalyzerQueueEnabled(): boolean {
  if (!isHostedGatewayEnabled()) return false;
  return getEndpointOverrides().analyzerQueueEnabled ?? isAnalyzerQueueEnabledByDefault();
}

/** 호스팅 게이트웨이를 끈 상태에서 게이트웨이 호출을 시도할 때 던지는 오류 (조용한 폴백 금지) */
export class HostedGatewayDisabledError extends Error {
  constructor(message = 'Hosted AI gateway is turned off in Settings') {
    super(message);
    this.name = 'HostedGatewayDisabledError';
  }
}

export function assertHostedGatewayEnabled(): void {
  if (!isHostedGatewayEnabled()) throw new HostedGatewayDisabledError();
}

export function describeGatewayUrl(url = getGatewayUrl()): string {
  return url || '/v1 (same origin)';
}

/** 설정 화면의 "연결 테스트": GET {url}/v1/models (같은 출처면 /v1/models). 시크릿은 보내지 않는다. */
export async function testGatewayUrl(
  url: string,
  timeoutMs = 8000
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${normalizeUrl(url)}/v1/models`, { method: 'GET', signal: controller.signal });
    // 401/403도 "서버는 살아 있음"으로 본다 (인증은 실제 호출 때 확인)
    return { ok: res.ok || res.status === 401 || res.status === 403, status: res.status };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}
