// src/services/directProviderClient.ts
// 제안 0003: 사용자 API 키로 공급사 API를 브라우저에서 직접 호출한다.
// - 키는 공급사 호스트로만 간다. 게이트웨이·대기열·게이트웨이 시크릿을 거치지 않는다.
// - 브라우저 CORS를 허용하는 공급사만 'direct'를 지원하고, 나머지는 기존 게이트웨이 경유로 남는다.
import type { UserAiProvider, UserApiKeyConfig } from '../types/gateway.ts';
import { getKeyTransport } from './userApiKeyService.ts';

type ApiKind = 'openai' | 'anthropic';

interface DirectEndpoint {
  kind: ApiKind;
  /** chat/completions 또는 messages 엔드포인트 */
  chatUrl: string;
  modelsUrl: string;
  host: string;
}

/** 브라우저 직접 호출이 확인된 공급사의 기본 API 루트 */
const DIRECT_BASES: Partial<Record<UserAiProvider, { kind: ApiKind; base: string }>> = {
  openrouter: { kind: 'openai', base: 'https://openrouter.ai/api/v1' },
  openai: { kind: 'openai', base: 'https://api.openai.com/v1' },
  gemini: { kind: 'openai', base: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  claude: { kind: 'anthropic', base: 'https://api.anthropic.com/v1' },
};

const ANTHROPIC_VERSION = '2023-06-01';

export function supportsDirectTransport(provider: UserAiProvider | string | undefined): boolean {
  return provider === 'custom' || Boolean(provider && provider in DIRECT_BASES);
}

/** https만 허용한다. 내 PC(localhost/127.0.0.1)는 http도 허용. */
export function isAllowedDirectBaseUrl(raw: string | undefined): boolean {
  if (!raw?.trim()) return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch {
    return false;
  }
}

/** 키가 실제로 전송될 엔드포인트. 직접 호출을 못 하는 설정이면 null. */
export function getDirectEndpoint(config: Pick<UserApiKeyConfig, 'provider' | 'baseUrl'>): DirectEndpoint | null {
  let kind: ApiKind;
  let base: string;
  if (config.provider === 'custom') {
    if (!isAllowedDirectBaseUrl(config.baseUrl)) return null;
    kind = 'openai';
    base = (config.baseUrl as string).trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  } else {
    const preset = DIRECT_BASES[config.provider];
    if (!preset) return null;
    ({ kind, base } = preset);
  }
  return {
    kind,
    chatUrl: kind === 'anthropic' ? `${base}/messages` : `${base}/chat/completions`,
    modelsUrl: `${base}/models`,
    host: new URL(base).host,
  };
}

/** 분석·자막이 이 키로 공급사에 직접 가야 하는지 */
export function shouldUseDirectTransport(config: UserApiKeyConfig | null | undefined): config is UserApiKeyConfig {
  return Boolean(config?.apiKey?.trim()) && getKeyTransport(config) === 'direct' && Boolean(config && getDirectEndpoint(config));
}

function buildHeaders(kind: ApiKind, apiKey: string): Record<string, string> {
  if (kind === 'anthropic') {
    return {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      // Anthropic은 이 헤더가 있어야 브라우저(CORS) 호출을 허용한다. 키는 사용자 본인 것이다.
      'anthropic-dangerous-direct-browser-access': 'true',
    };
  }
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` };
}

/** 공급사가 키를 거절했을 때 (401/403). UI가 "키를 확인하세요"를 보여준다. */
export class DirectKeyRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DirectKeyRejectedError';
  }
}

export type ChatPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
export interface ChatMessage {
  role: 'system' | 'user';
  content: string | ChatPart[] | Array<Record<string, unknown>>;
}

function toAnthropicContent(content: ChatMessage['content']): Array<Record<string, unknown>> {
  if (typeof content === 'string') return [{ type: 'text', text: content }];
  return (content as Array<Record<string, unknown>>).map((part) => {
    if (part.type === 'image_url') {
      const url = String((part.image_url as { url?: string } | undefined)?.url ?? '');
      const m = /^data:([^;]+);base64,(.*)$/s.exec(url);
      if (m) return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } };
      return { type: 'image', source: { type: 'url', url } };
    }
    return { type: 'text', text: String(part.text ?? '') };
  });
}

/** 공급사별 요청 본문. 순수 함수 (테스트·검증용으로 export). */
export function buildDirectRequestBody(
  config: UserApiKeyConfig,
  kind: ApiKind,
  messages: ChatMessage[],
  { temperature, maxTokens = 4096 }: { temperature?: number; maxTokens?: number } = {}
): Record<string, unknown> {
  const model = config.model?.trim();
  if (kind === 'anthropic') {
    const system = messages
      .filter((m) => m.role === 'system')
      .map((m) => (typeof m.content === 'string' ? m.content : ''))
      .join('\n\n');
    return {
      model,
      max_tokens: maxTokens,
      ...(system ? { system } : {}),
      ...(typeof temperature === 'number' ? { temperature } : {}),
      messages: messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: toAnthropicContent(m.content) })),
    };
  }
  return {
    model,
    messages,
    stream: false,
    // OpenAI 추론 모델은 temperature를 거절하므로 OpenAI 직접 호출엔 보내지 않는다.
    ...(typeof temperature === 'number' && config.provider !== 'openai' ? { temperature } : {}),
    // OpenRouter: 프롬프트를 보관·학습하는 공급자로 라우팅하지 않는다 (게이트웨이의 ZDR 요청과 같은 의도).
    ...(config.provider === 'openrouter' ? { provider: { data_collection: 'deny' } } : {}),
  };
}

function extractText(kind: ApiKind, data: unknown): string {
  if (kind === 'anthropic') {
    const blocks = (data as { content?: Array<{ type?: string; text?: string }> })?.content ?? [];
    return blocks.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
  }
  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
  return '';
}

/** 비스트리밍 한 번 호출해 모델의 텍스트 응답을 돌려준다. */
export async function requestDirectCompletion({
  config,
  messages,
  temperature,
  maxTokens,
  signal,
  timeoutMs = 120_000,
}: {
  config: UserApiKeyConfig;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<string> {
  const endpoint = getDirectEndpoint(config);
  if (!endpoint) throw new Error(`Direct calls are not supported for provider "${config.provider}"`);

  const controller = new AbortController();
  const onParentAbort = () => controller.abort(signal?.reason);
  if (signal?.aborted) controller.abort(signal.reason);
  else signal?.addEventListener('abort', onParentAbort, { once: true });
  const timer = setTimeout(
    () => controller.abort(new Error(`Direct request to ${endpoint.host} timed out (${Math.round(timeoutMs / 1000)}s)`)),
    timeoutMs
  );

  try {
    const res = await fetch(endpoint.chatUrl, {
      method: 'POST',
      headers: buildHeaders(endpoint.kind, config.apiKey.trim()),
      body: JSON.stringify(buildDirectRequestBody(config, endpoint.kind, messages, { temperature, maxTokens })),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 200);
      if (res.status === 401 || res.status === 403) {
        throw new DirectKeyRejectedError(`${endpoint.host} rejected the API key (${res.status}): ${text}`);
      }
      throw new Error(`${endpoint.host} request failed (${res.status}): ${text}`);
    }
    return extractText(endpoint.kind, await res.json());
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

/** 설정 화면의 "키 확인": /models를 한 번 부른다. 키는 공급사 호스트로만 간다. */
export async function testDirectKey(
  config: Pick<UserApiKeyConfig, 'provider' | 'apiKey' | 'baseUrl'>,
  timeoutMs = 10_000
): Promise<{ ok: boolean; host?: string; status?: number; error?: string }> {
  const endpoint = getDirectEndpoint(config);
  if (!endpoint) return { ok: false, error: 'unsupported' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = buildHeaders(endpoint.kind, config.apiKey.trim());
    delete headers['Content-Type'];
    const res = await fetch(endpoint.modelsUrl, { method: 'GET', headers, signal: controller.signal });
    return res.ok
      ? { ok: true, host: endpoint.host, status: res.status }
      : { ok: false, host: endpoint.host, status: res.status, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, host: endpoint.host, error: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}
