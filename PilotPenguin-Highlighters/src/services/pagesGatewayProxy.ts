// src/services/pagesGatewayProxy.ts
// 제안 0012: Cloudflare Pages Function(functions/v1/[[path]].ts, functions/health.ts)이 쓰는
// 게이트웨이 프록시. Vercel의 `/v1/*` rewrite를 대신한다.
// - 대상은 런타임 시크릿 GATEWAY_URL. 없으면 503 (상류 게이트웨이로 몰래 보내지 않는다).
// - GATEWAY_SECRET이 있고 요청에 Authorization이 없으면 서버 쪽에서 붙인다 (브라우저 번들에는 없음).
// - Cloudflare Access 쿠키·cf-* 헤더는 게이트웨이로 넘기지 않는다.
// 브라우저 API·import.meta.env를 쓰지 않는 순수 Web API 코드라 Node(검증 하니스)에서도 돈다.

export interface PagesGatewayEnv {
  GATEWAY_URL?: string;
  GATEWAY_SECRET?: string;
}

/** 게이트웨이로 넘기지 않는 요청 헤더 (소문자) */
const DROP_REQUEST_HEADERS = new Set([
  'host',
  'cookie',
  'content-length',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'cf-access-jwt-assertion',
  'cf-access-authenticated-user-email',
  'x-forwarded-host',
  'x-forwarded-proto',
]);

/** 브라우저로 돌려주지 않는 응답 헤더 (소문자) */
const DROP_RESPONSE_HEADERS = new Set(['set-cookie', 'content-length', 'connection', 'transfer-encoding']);

/** GATEWAY_URL을 정규화한다. http(s)가 아니면 '' */
export function normalizeGatewayBase(raw: string | undefined): string {
  const value = (raw ?? '').trim().replace(/\/+$/, '');
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return value;
  } catch {
    return '';
  }
}

/** `/v1/...` 또는 `/health` 요청 경로를 게이트웨이 URL로 바꾼다. 다른 경로·경로 탈출은 null */
export function buildUpstreamUrl(base: string, pathname: string, search: string): string | null {
  if (!base) return null;
  if (pathname !== '/health' && pathname !== '/v1' && !pathname.startsWith('/v1/')) return null;
  const segments = pathname.split('/');
  if (segments.some((s) => s === '..' || s === '.' || /%2e%2e|%2f|%5c/i.test(s))) return null;
  return `${base}${pathname}${search}`;
}

/** 게이트웨이로 보낼 헤더를 만든다 */
export function buildUpstreamHeaders(incoming: Headers, secret: string | undefined): Headers {
  const out = new Headers();
  incoming.forEach((value, key) => {
    const k = key.toLowerCase();
    if (DROP_REQUEST_HEADERS.has(k) || k.startsWith('cf-')) return;
    out.set(key, value);
  });
  const clientIp = incoming.get('cf-connecting-ip')?.trim();
  if (clientIp) out.set('x-forwarded-for', clientIp);
  const s = secret?.trim();
  if (s && !out.has('authorization')) out.set('authorization', `Bearer ${s}`);
  return out;
}

const jsonError = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

/** Pages Function 본체: 요청을 게이트웨이로 넘기고 응답(스트리밍 포함)을 그대로 돌려준다 */
export async function proxyToGateway(
  request: Request,
  env: PagesGatewayEnv,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const base = normalizeGatewayBase(env.GATEWAY_URL);
  if (!base) return jsonError(503, 'GATEWAY_URL is not configured for this deployment');
  const url = new URL(request.url);
  const target = buildUpstreamUrl(base, url.pathname, url.search);
  if (!target) return jsonError(404, 'not found');

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  let upstream: Response;
  try {
    upstream = await fetchImpl(target, {
      method,
      headers: buildUpstreamHeaders(request.headers, env.GATEWAY_SECRET),
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
      // Node(undici)에서 스트리밍 body를 보내려면 필요하다. Workers는 무시한다.
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit);
  } catch {
    return jsonError(502, 'gateway unreachable');
  }

  const headers = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!DROP_RESPONSE_HEADERS.has(key.toLowerCase())) headers.set(key, value);
  });
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
}
