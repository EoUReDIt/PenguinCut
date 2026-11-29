// 제안 0012: vercel.json → Cloudflare Pages의 public/_redirects, public/_headers.
//
//   npm run pages:config            # 두 파일을 다시 만든다 (vercel.json을 고친 뒤)
//   npm run pages:config -- --check # 파일이 vercel.json과 같은지 확인만 (다르면 exit 1)
//
// 옮기지 않는 것 (파일 머리말에 적는다):
// - 외부 URL로의 rewrite (/v1/*, /health) → functions/ 의 Pages Function이 맡는다.
// - /studio → /studio.html rewrite → Pages가 확장자 없는 URL을 기본으로 처리한다.
// - host 조건 redirect (상류 소유자의 옛 도메인) → _redirects가 지원하지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HEADER = '# 자동 생성 파일 (제안 0012). vercel.json을 고친 뒤 `npm run pages:config`로 다시 만드세요.';

/** Vercel source 패턴 → Pages 패턴. 지원하지 않는 정규식이면 throw */
export function toPagesPattern(source) {
  if (source === '/(.*)') return '/*';
  let m = source.match(/^(\/[^()*]*\/)\(\.\*\)$/);
  if (m) return `${m[1]}*`;
  m = source.match(/^\/\(\.\*\\\.([a-z0-9]+)\)$/i);
  if (m) return `/*.${m[1]}`;
  if (/[()*:]/.test(source)) throw new Error(`지원하지 않는 vercel.json 패턴: ${source}`);
  return source;
}

export function buildPagesConfig(vercel) {
  const redirectLines = [HEADER, '# host 조건 redirect와 외부 rewrite는 옮기지 않는다 (scripts/generate-pages-config.mjs 참고).'];
  for (const r of vercel.redirects ?? []) {
    if (r.has) continue;
    redirectLines.push(`${toPagesPattern(r.source)} ${r.destination} ${r.permanent ? 301 : 302}`);
  }
  const headerLines = [HEADER];
  for (const h of vercel.headers ?? []) {
    headerLines.push(toPagesPattern(h.source));
    for (const { key, value } of h.headers) headerLines.push(`  ${key}: ${value}`);
  }
  return { redirects: `${redirectLines.join('\n')}\n`, headers: `${headerLines.join('\n')}\n` };
}

export function readPagesConfigState(dir = root) {
  const vercel = JSON.parse(fs.readFileSync(path.join(dir, 'vercel.json'), 'utf8'));
  const expected = buildPagesConfig(vercel);
  const read = (f) => (fs.existsSync(path.join(dir, 'public', f)) ? fs.readFileSync(path.join(dir, 'public', f), 'utf8') : null);
  return {
    expected,
    actual: { redirects: read('_redirects'), headers: read('_headers') },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { expected, actual } = readPagesConfigState();
  if (process.argv.includes('--check')) {
    const stale = ['redirects', 'headers'].filter((k) => expected[k] !== actual[k]);
    if (stale.length > 0) {
      console.error(`public/_${stale.join(', public/_')} 이(가) vercel.json과 다릅니다. npm run pages:config 를 실행하세요.`);
      process.exit(1);
    }
    console.log('Cloudflare Pages 설정이 vercel.json과 같습니다 ✓');
  } else {
    fs.writeFileSync(path.join(root, 'public', '_redirects'), expected.redirects);
    fs.writeFileSync(path.join(root, 'public', '_headers'), expected.headers);
    console.log('public/_redirects, public/_headers 를 만들었습니다.');
  }
}
