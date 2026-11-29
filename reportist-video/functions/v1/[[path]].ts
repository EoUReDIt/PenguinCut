// 제안 0012: Cloudflare Pages에서 `/v1/*`를 게이트웨이로 넘긴다 (Vercel rewrite 대체).
// 런타임 시크릿: GATEWAY_URL (필수), GATEWAY_SECRET (선택, 서버 쪽에서만 붙는다).
import { proxyToGateway, type PagesGatewayEnv } from '../../src/services/pagesGatewayProxy.ts';

export const onRequest = (context: { request: Request; env: PagesGatewayEnv }): Promise<Response> =>
  proxyToGateway(context.request, context.env);
