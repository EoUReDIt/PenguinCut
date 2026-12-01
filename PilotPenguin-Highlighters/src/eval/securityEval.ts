// src/eval/securityEval.ts
// 제안 0011: 클라이언트 번들에 게이트웨이 시크릿이 없는지 결정적으로 검사한다.
// - 기본 시크릿은 빈 문자열, 시크릿이 없으면 Authorization 헤더를 보내지 않는다
// - 서비스 소스에 긴 시크릿 리터럴이 다시 들어오지 않았는지 (harness가 파일 내용을 넘겨준다)
// npm run verify:highlights 가 함께 실행한다 (네트워크·DOM 불필요).
import { DEFAULT_CONFIG, DEFAULT_GATEWAY_SECRET, gatewayAuthHeaders } from '../services/gatewayClient.ts';

export interface SecurityCheckResult {
  name: string;
  ok: boolean;
  got?: unknown;
}

/** `gatewaySecret: '...'`, `GATEWAY_SECRET = env || '...'` 처럼 16자 이상 리터럴이 붙은 대입 (여러 줄 포함) */
const SECRET_LITERAL = /gateway_?secret\w*['"]?\s*[:=][^;,]*?['"][A-Za-z0-9_+/=-]{16,}['"]/i;

export function runSecurityChecks(sources: Record<string, string>): SecurityCheckResult[] {
  const out: SecurityCheckResult[] = [];
  out.push({ name: 'default gateway secret is empty', ok: DEFAULT_GATEWAY_SECRET === '' && DEFAULT_CONFIG.gatewaySecret === '' });
  const none = gatewayAuthHeaders('');
  out.push({ name: 'no Authorization header without a secret', ok: Object.keys(none).length === 0, got: Object.keys(none) });
  const blank = gatewayAuthHeaders('   ');
  out.push({ name: 'blank secret sends no header', ok: Object.keys(blank).length === 0, got: Object.keys(blank) });
  const custom = gatewayAuthHeaders(' my-own-secret ');
  out.push({ name: 'self-hosted secret is sent trimmed', ok: custom.Authorization === 'Bearer my-own-secret' });
  for (const [file, text] of Object.entries(sources)) {
    out.push({ name: `no secret literal in ${file}`, ok: !SECRET_LITERAL.test(text) });
  }
  return out;
}
