// src/eval/pagesProxyEval.ts
// 제안 0012: Cloudflare Pages 게이트웨이 프록시 결정적 자체 검사 (가짜 fetch, 네트워크 없음).
// npm run verify:highlights 가 함께 실행한다.
import {
  buildUpstreamHeaders,
  buildUpstreamUrl,
  normalizeGatewayBase,
  proxyToGateway,
} from '../services/pagesGatewayProxy.ts';

export interface PagesProxyCheckResult {
  name: string;
  ok: boolean;
  got?: unknown;
}

const check = (name: string, ok: boolean, got?: unknown): PagesProxyCheckResult => ({ name, ok, got });

interface Captured {
  url: string;
  headers: Headers;
  body: string | null;
  method: string;
}

function fakeFetch(captured: Captured[], response: () => Response): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body ? await new Response(init.body).text() : null;
    captured.push({
      url: String(input),
      headers: new Headers(init?.headers),
      body,
      method: init?.method ?? 'GET',
    });
    return response();
  }) as typeof fetch;
}

const TEST_SECRET = 'test-only-dummy';

export async function runPagesProxyChecks(): Promise<PagesProxyCheckResult[]> {
  const out: PagesProxyCheckResult[] = [];

  // URL
  out.push(check('base: trailing slash removed', normalizeGatewayBase('https://gw.example.com/ ') === 'https://gw.example.com'));
  out.push(check('base: non-http rejected', normalizeGatewayBase('javascript:alert(1)') === ''));
  out.push(check('url: /v1 path + query kept', buildUpstreamUrl('https://gw.example.com', '/v1/chat/completions', '?a=1') === 'https://gw.example.com/v1/chat/completions?a=1'));
  out.push(check('url: /health allowed', buildUpstreamUrl('https://gw.example.com', '/health', '') === 'https://gw.example.com/health'));
  out.push(check('url: other paths refused', buildUpstreamUrl('https://gw.example.com', '/admin', '') === null));
  out.push(check('url: path escape refused', buildUpstreamUrl('https://gw.example.com', '/v1/%2e%2e/admin', '') === null));

  // 헤더
  {
    const h = buildUpstreamHeaders(
      new Headers({
        cookie: 'CF_Authorization=abc',
        'cf-access-jwt-assertion': 'jwt',
        'cf-connecting-ip': '203.0.113.7',
        'content-type': 'application/json',
        'x-user-api-key': 'user-key',
        origin: 'https://app.example.com',
      }),
      TEST_SECRET
    );
    out.push(check('headers: Access cookie / JWT not forwarded', !h.has('cookie') && !h.has('cf-access-jwt-assertion')));
    out.push(check('headers: cf-* stripped, client IP in x-forwarded-for', !h.has('cf-connecting-ip') && h.get('x-forwarded-for') === '203.0.113.7', h.get('x-forwarded-for')));
    out.push(check('headers: secret injected server-side', h.get('authorization') === `Bearer ${TEST_SECRET}`));
    out.push(check('headers: BYOK + content headers kept', h.get('x-user-api-key') === 'user-key' && h.get('content-type') === 'application/json'));
    const own = buildUpstreamHeaders(new Headers({ authorization: 'Bearer mine' }), TEST_SECRET);
    out.push(check('headers: caller Authorization not overwritten', own.get('authorization') === 'Bearer mine'));
    const none = buildUpstreamHeaders(new Headers(), '');
    out.push(check('headers: no secret → no Authorization', !none.has('authorization')));
  }

  // 본체
  {
    const cap: Captured[] = [];
    const res = await proxyToGateway(new Request('https://app.pages.dev/v1/chat'), {}, fakeFetch(cap, () => new Response('x')));
    out.push(check('proxy: no GATEWAY_URL → 503 and no upstream call', res.status === 503 && cap.length === 0, res.status));
  }
  {
    const cap: Captured[] = [];
    const res = await proxyToGateway(
      new Request('https://app.pages.dev/v1/chat/completions?stream=1', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: 'CF_Authorization=abc' },
        body: '{"model":"m"}',
      }),
      { GATEWAY_URL: 'https://gw.example.com/', GATEWAY_SECRET: TEST_SECRET },
      fakeFetch(cap, () => new Response('data: ok\n\n', { status: 200, headers: { 'content-type': 'text/event-stream', 'set-cookie': 'a=b' } }))
    );
    const c = cap[0];
    out.push(check('proxy: forwards method, URL and body', c?.method === 'POST' && c.url === 'https://gw.example.com/v1/chat/completions?stream=1' && c.body === '{"model":"m"}', c?.url));
    out.push(check('proxy: upstream gets secret, not cookie', c?.headers.get('authorization') === `Bearer ${TEST_SECRET}` && !c.headers.has('cookie')));
    out.push(check('proxy: streams body + status back, drops set-cookie', res.status === 200 && (await res.text()) === 'data: ok\n\n' && res.headers.get('content-type') === 'text/event-stream' && !res.headers.has('set-cookie')));
  }
  {
    const cap: Captured[] = [];
    const res = await proxyToGateway(new Request('https://app.pages.dev/v1/x'), { GATEWAY_URL: 'https://gw.example.com' }, fakeFetch(cap, () => new Response('nope', { status: 401 })));
    out.push(check('proxy: upstream status passed through', res.status === 401, res.status));
  }
  {
    const failing = (async () => {
      throw new Error('down');
    }) as unknown as typeof fetch;
    const res = await proxyToGateway(new Request('https://app.pages.dev/v1/x'), { GATEWAY_URL: 'https://gw.example.com' }, failing);
    out.push(check('proxy: unreachable gateway → 502', res.status === 502, res.status));
  }

  return out;
}
