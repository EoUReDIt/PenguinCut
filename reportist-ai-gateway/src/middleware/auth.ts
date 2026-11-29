// auth.ts - Bearer 토큰 검증 미들웨어
// 제안 0011: 시크릿이 없는 브라우저 요청은 GATEWAY_ALLOWED_ORIGINS에 있는 Origin이면
// IP당 분당 한도(GATEWAY_ORIGIN_RATE_LIMIT) 안에서 허용한다. 목록이 비어 있으면 예전과 똑같다.
// Origin 헤더는 브라우저 밖에서는 꾸밀 수 있으므로 이 경로는 "한도가 있는 익명 사용"이다.

import { Elysia } from 'elysia';
import { env } from '../config/env.ts';

const WINDOW_MS = 60_000;
const MAX_TRACKED_CLIENTS = 10_000;

/** 고정 창(1분) IP별 카운터. 서버리스 인스턴스마다 따로 센다 (근사 한도). */
export class OriginRateLimiter {
  private hits = new Map<string, { windowStart: number; count: number }>();

  /** 허용이면 0, 초과면 다음 창까지 남은 초 */
  take(clientKey: string, limit: number, now = Date.now()): number {
    const entry = this.hits.get(clientKey);
    if (!entry || now - entry.windowStart >= WINDOW_MS) {
      if (this.hits.size >= MAX_TRACKED_CLIENTS) this.prune(now);
      this.hits.set(clientKey, { windowStart: now, count: 1 });
      return 0;
    }
    if (entry.count >= limit) {
      return Math.max(1, Math.ceil((entry.windowStart + WINDOW_MS - now) / 1000));
    }
    entry.count += 1;
    return 0;
  }

  reset(): void {
    this.hits.clear();
  }

  private prune(now: number): void {
    for (const [key, entry] of this.hits) {
      if (now - entry.windowStart >= WINDOW_MS) this.hits.delete(key);
    }
    if (this.hits.size >= MAX_TRACKED_CLIENTS) this.hits.clear();
  }
}

export const originRateLimiter = new OriginRateLimiter();

export function clientKeyFrom(headers: Record<string, string | undefined>): string {
  const forwarded = headers['x-forwarded-for']?.split(',')[0]?.trim();
  return (
    headers['cf-connecting-ip']?.trim() || forwarded || headers['x-real-ip']?.trim() || 'unknown'
  );
}

export function isAllowedOrigin(origin: string | undefined, allowed: readonly string[]): boolean {
  if (!origin || allowed.length === 0) return false;
  return allowed.includes(origin.replace(/\/+$/, ''));
}

// 이름을 붙여 중복 등록(app + debugRoute)을 한 번으로 합치고, 'scoped'로 부모 앱의 라우트에도 적용한다.
// (Elysia 1.x에서 이름 없는 플러그인의 onBeforeHandle은 기본이 local이라 부모 라우트에 걸리지 않았다.)
export const authMiddleware = new Elysia({ name: 'gateway-auth' }).onBeforeHandle(
  { as: 'scoped' },
  ({ request, headers, set }) => {
    if (request.method === 'OPTIONS') {
      return;
    }

    const url = new URL(request.url);
    if (
      url.pathname === '/health' ||
      url.pathname.startsWith('/v1/models') ||
      url.pathname.startsWith('/v1/yahoo') ||
      url.pathname.startsWith('/v1/trends')
    ) {
      return;
    }

    const authHeader = headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (token !== undefined && env.gatewaySecret && token === env.gatewaySecret) {
      return;
    }

    // 시크릿이 없거나 틀린 요청: 허용된 Origin이면 IP당 한도 안에서 통과
    if (isAllowedOrigin(headers.origin, env.allowedOrigins)) {
      const retryAfter = originRateLimiter.take(clientKeyFrom(headers), env.originRateLimitPerMin);
      if (retryAfter > 0) {
        set.status = 429;
        set.headers['retry-after'] = String(retryAfter);
        return {
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests from this client. Try again shortly.',
            type: 'rate_limit_error',
          },
        };
      }
      return;
    }

    if (token === undefined) {
      set.status = 401;
      return {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authorization header missing or invalid',
          type: 'auth_error',
        },
      };
    }

    set.status = 401;
    return {
      error: {
        code: 'INVALID_TOKEN',
        message: 'Invalid gateway secret',
        type: 'auth_error',
      },
    };
  }
);
