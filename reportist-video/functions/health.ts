// 제안 0012: `/health`도 Vercel처럼 게이트웨이로 넘긴다.
import { proxyToGateway, type PagesGatewayEnv } from '../src/services/pagesGatewayProxy.ts';

export const onRequest = (context: { request: Request; env: PagesGatewayEnv }): Promise<Response> =>
  proxyToGateway(context.request, context.env);
