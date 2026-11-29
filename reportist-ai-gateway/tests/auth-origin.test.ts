// tests/auth-origin.test.ts - 제안 0011: 시크릿 / 허용 Origin + IP 한도 인증

import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { app } from '../src/app.ts';
import { env } from '../src/config/env.ts';
import {
  OriginRateLimiter,
  clientKeyFrom,
  isAllowedOrigin,
  originRateLimiter,
} from '../src/middleware/auth.ts';

const saved = {
  gatewaySecret: env.gatewaySecret,
  allowedOrigins: env.allowedOrigins,
  originRateLimitPerMin: env.originRateLimitPerMin,
};

beforeEach(() => {
  env.gatewaySecret = 'test-secret';
  env.allowedOrigins = ['https://app.example.com'];
  env.originRateLimitPerMin = 2;
  originRateLimiter.reset();
});

afterEach(() => {
  env.gatewaySecret = saved.gatewaySecret;
  env.allowedOrigins = saved.allowedOrigins;
  env.originRateLimitPerMin = saved.originRateLimitPerMin;
  originRateLimiter.reset();
});

const get = (headers: Record<string, string>) =>
  app.handle(new Request('http://localhost/debug/state', { headers }));

describe('authMiddleware - 제안 0011', () => {
  it('올바른 시크릿은 Origin과 상관없이 통과한다', async () => {
    const res = await get({ authorization: 'Bearer test-secret' });
    expect(res.status).toBe(200);
  });

  it('시크릿도 허용 Origin도 없으면 401', async () => {
    const res = await get({ origin: 'https://evil.example.com' });
    expect(res.status).toBe(401);
  });

  it('틀린 시크릿 + 허용되지 않은 Origin은 INVALID_TOKEN', async () => {
    const res = await get({ authorization: 'Bearer nope' });
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('INVALID_TOKEN');
  });

  it('허용 Origin은 시크릿 없이 IP당 한도까지 통과하고, 넘으면 429 + Retry-After', async () => {
    const h = { origin: 'https://app.example.com', 'x-forwarded-for': '1.2.3.4, 10.0.0.1' };
    expect((await get(h)).status).toBe(200);
    expect((await get(h)).status).toBe(200);
    const limited = await get(h);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    // 다른 IP는 따로 센다
    expect((await get({ ...h, 'x-forwarded-for': '5.6.7.8' })).status).toBe(200);
  });

  it('허용 목록이 비어 있으면 예전처럼 시크릿만 받는다', async () => {
    env.allowedOrigins = [];
    const res = await get({ origin: 'https://app.example.com' });
    expect(res.status).toBe(401);
  });

  it('게이트웨이 시크릿이 비어 있으면 빈 Bearer 토큰을 받지 않는다', async () => {
    env.gatewaySecret = '';
    env.allowedOrigins = [];
    const res = await get({ authorization: 'Bearer ' });
    expect(res.status).toBe(401);
  });

  it('공개 경로(/health)는 그대로 열려 있다', async () => {
    const res = await app.handle(new Request('http://localhost/health'));
    expect(res.status).toBe(200);
  });
});

describe('Origin 도우미', () => {
  it('isAllowedOrigin은 정확히 일치(끝 슬래시 무시)만 허용한다', () => {
    const list = ['https://app.example.com'];
    expect(isAllowedOrigin('https://app.example.com/', list)).toBe(true);
    expect(isAllowedOrigin('https://app.example.com.evil.io', list)).toBe(false);
    expect(isAllowedOrigin(undefined, list)).toBe(false);
  });

  it('clientKeyFrom은 cf-connecting-ip → x-forwarded-for 첫 값 → x-real-ip 순', () => {
    expect(clientKeyFrom({ 'cf-connecting-ip': '9.9.9.9', 'x-forwarded-for': '1.1.1.1' })).toBe(
      '9.9.9.9'
    );
    expect(clientKeyFrom({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' })).toBe('1.1.1.1');
    expect(clientKeyFrom({ 'x-real-ip': '3.3.3.3' })).toBe('3.3.3.3');
    expect(clientKeyFrom({})).toBe('unknown');
  });

  it('OriginRateLimiter는 1분 창이 지나면 다시 센다', () => {
    const rl = new OriginRateLimiter();
    expect(rl.take('a', 1, 0)).toBe(0);
    expect(rl.take('a', 1, 1_000)).toBe(59);
    expect(rl.take('a', 1, 60_000)).toBe(0);
  });
});
