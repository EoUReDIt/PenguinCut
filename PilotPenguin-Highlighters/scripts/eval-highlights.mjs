// 제안 0005: 하이라이트 컷 회귀 평가 하니스.
//
//   npm run verify:highlights            # 픽스처 평가 + 저장된 결과와 비교 (다르면 실패)
//   npm run verify:highlights -- --update  # 결과 파일 갱신 (의도된 변경일 때만, diff를 커밋에 포함)
//
// 픽스처: scripts/eval/fixtures/*.json (모델 응답 원문 + 사람이 고른 라벨)
// 결과:   ../docs/changelog/eval/highlights-results.json
//
// 실제 서비스 모듈(gatewayClient.ts의 parseAndValidateSegments, highlightPolicy.ts)을
// Vite SSR 로더로 그대로 불러온다 (import.meta.env 지원). 네트워크·영상 파일은 쓰지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = path.join(root, 'scripts', 'eval', 'fixtures');
const resultsPath = path.resolve(root, '..', 'docs', 'changelog', 'eval', 'highlights-results.json');
const update = process.argv.includes('--update');

const fixtures = fs
  .readdirSync(fixturesDir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(fixturesDir, f), 'utf8')));

const server = await createServer({
  root,
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});

let exitCode = 0;
try {
  const { evaluateFixture, summarize } = await server.ssrLoadModule('/src/eval/highlightEval.ts');
  const results = fixtures.map((f) => evaluateFixture(f));
  const summary = summarize(results);

  const pct = (x) => (typeof x === 'number' ? `${(x * 100).toFixed(1)}%` : '—');
  console.log('fixture'.padEnd(34), 'mode'.padEnd(10), 'target'.padStart(6), 'cuts'.padStart(5), 'total'.padStart(7), 'err'.padStart(7), 'recall'.padStart(7), 'prec'.padStart(7), ' ok');
  for (const r of results) {
    console.log(
      r.name.padEnd(34),
      r.mode.padEnd(10),
      String(r.targetSeconds ?? 'auto').padStart(6),
      String(r.cutCount).padStart(5),
      `${r.total}s`.padStart(7),
      pct(r.targetError).padStart(7),
      pct(r.labelRecall).padStart(7),
      pct(r.labelPrecision).padStart(7),
      r.violations.length === 0 ? ' ✓' : ' ✗'
    );
    for (const v of r.violations) console.log(`    ✗ ${v}`);
  }
  console.log(
    `\n${summary.fixtures} fixtures · violations ${summary.violations} · mean recall ${pct(summary.meanLabelRecall)} · mean |target err| ${pct(summary.meanAbsTargetError)}`
  );

  // 제안 0007: 장면 전환 스냅 자체 검사 (합성 프레임, 결과 파일과 별개)
  const { runSnapChecks } = await server.ssrLoadModule('/src/eval/snapEval.ts');
  const snap = runSnapChecks();
  const snapFailed = snap.filter((r) => !r.ok);
  console.log(`\nshot-boundary snapping: ${snap.length - snapFailed.length}/${snap.length} checks ✓`);
  for (const r of snapFailed) {
    console.log(`    ✗ ${r.name}: got ${JSON.stringify(r.got)} expected ${JSON.stringify(r.expect)}${r.note ? ` (${r.note})` : ''}`);
  }
  if (snapFailed.length > 0) exitCode = 1;

  // 제안 0008: 말 중간 컷 회피 자체 검사 (합성 포락선/PCM)
  const { runSpeechChecks } = await server.ssrLoadModule('/src/eval/speechEval.ts');
  const speech = runSpeechChecks();
  const speechFailed = speech.filter((r) => !r.ok);
  console.log(`speech-safe cut edges: ${speech.length - speechFailed.length}/${speech.length} checks ✓`);
  for (const r of speechFailed) {
    console.log(`    ✗ ${r.name}: got ${JSON.stringify(r.got)} expected ${JSON.stringify(r.expect)}${r.note ? ` (${r.note})` : ''}`);
  }
  if (speechFailed.length > 0) exitCode = 1;

  // 제안 0009: 2단계 프레임 샘플링 자체 검사 (순수 함수 + 가짜 fetch 오케스트레이션)
  const { runTwoPassChecks } = await server.ssrLoadModule('/src/eval/twoPassEval.ts');
  const twoPass = await runTwoPassChecks();
  const twoPassFailed = twoPass.filter((r) => !r.ok);
  console.log(`two-pass sampling: ${twoPass.length - twoPassFailed.length}/${twoPass.length} checks ✓`);
  for (const r of twoPassFailed) {
    console.log(`    ✗ ${r.name}: got ${JSON.stringify(r.got)}${r.expect !== undefined ? ` expected ${JSON.stringify(r.expect)}` : ''}${r.note ? ` (${r.note})` : ''}`);
  }
  if (twoPassFailed.length > 0) exitCode = 1;

  // 제안 0010: 영상 전체 하이라이트 선택 자체 검사 (순수 함수 + 파서)
  const { runSelectionChecks } = await server.ssrLoadModule('/src/eval/selectionEval.ts');
  const selection = runSelectionChecks();
  const selectionFailed = selection.filter((r) => !r.ok);
  console.log(`cross-video selection: ${selection.length - selectionFailed.length}/${selection.length} checks ✓`);
  for (const r of selectionFailed) {
    console.log(`    ✗ ${r.name}: got ${JSON.stringify(r.got)}${r.expect !== undefined ? ` expected ${JSON.stringify(r.expect)}` : ''}${r.note ? ` (${r.note})` : ''}`);
  }
  if (selectionFailed.length > 0) exitCode = 1;

  // 제안 0011: 게이트웨이 시크릿이 클라이언트 코드에 없는지
  const { runSecurityChecks } = await server.ssrLoadModule('/src/eval/securityEval.ts');
  const securitySources = Object.fromEntries(
    ['src/services/gatewayClient.ts', 'src/services/subtitleRefineService.ts', 'src/services/animalChatService.ts'].map(
      (f) => [f, fs.readFileSync(path.join(root, f), 'utf8')]
    )
  );
  const security = runSecurityChecks(securitySources);
  const securityFailed = security.filter((r) => !r.ok);
  console.log(`gateway secret: ${security.length - securityFailed.length}/${security.length} checks ✓`);
  for (const r of securityFailed) console.log(`    ✗ ${r.name}${r.got !== undefined ? `: got ${JSON.stringify(r.got)}` : ''}`);
  if (securityFailed.length > 0) exitCode = 1;

  // 제안 0012: Cloudflare Pages 게이트웨이 프록시 + vercel.json과 _redirects/_headers 일치
  const { runPagesProxyChecks } = await server.ssrLoadModule('/src/eval/pagesProxyEval.ts');
  const pages = await runPagesProxyChecks();
  const { readPagesConfigState } = await import('./generate-pages-config.mjs');
  const pagesState = readPagesConfigState(root);
  for (const k of ['redirects', 'headers']) {
    pages.push({ name: `public/_${k} matches vercel.json (npm run pages:config)`, ok: pagesState.expected[k] === pagesState.actual[k] });
  }
  const pagesFailed = pages.filter((r) => !r.ok);
  console.log(`cloudflare pages: ${pages.length - pagesFailed.length}/${pages.length} checks ✓`);
  for (const r of pagesFailed) console.log(`    ✗ ${r.name}${r.got !== undefined ? `: got ${JSON.stringify(r.got)}` : ''}`);
  if (pagesFailed.length > 0) exitCode = 1;

  // 음악 비트·피크 맞춤 및 4-시드 대안 편집 풀 자체 검사
  const { runSeedAndMusicChecks } = await server.ssrLoadModule('/src/eval/seedAndMusicEval.ts');
  const seedMusic = runSeedAndMusicChecks();
  const seedMusicFailed = seedMusic.filter((r) => !r.ok);
  console.log(`music-beat & 4-seed pool: ${seedMusic.length - seedMusicFailed.length}/${seedMusic.length} checks ✓`);
  for (const r of seedMusicFailed) {
    console.log(`    ✗ ${r.name}: got ${JSON.stringify(r.got)}${r.expect !== undefined ? ` expected ${JSON.stringify(r.expect)}` : ''}`);
  }
  if (seedMusicFailed.length > 0) exitCode = 1;

  // 제안 0013~0015: 연속 분석 제목 초기화, 아웃트로 이름, /ollama 프록시 검사
  const { runProjectImprovementsChecks } = await server.ssrLoadModule('/src/eval/projectImprovementsEval.ts');
  const improvements = runProjectImprovementsChecks();
  const improvementsFailed = improvements.filter((r) => !r.ok);
  console.log(`improvements (0013-0015): ${improvements.length - improvementsFailed.length}/${improvements.length} checks ✓`);
  for (const r of improvementsFailed) {
    console.log(`    ✗ ${r.name}: got ${JSON.stringify(r.got)}${r.expect !== undefined ? ` expected ${JSON.stringify(r.expect)}` : ''}`);
  }
  if (improvementsFailed.length > 0) exitCode = 1;

  if (summary.violations > 0) {
    console.error('\n불변 조건 위반이 있습니다.');
    exitCode = 1;
  }

  const payload = { schema: 1, summary, results };
  const next = `${JSON.stringify(payload, null, 2)}\n`;
  if (update) {
    fs.mkdirSync(path.dirname(resultsPath), { recursive: true });
    fs.writeFileSync(resultsPath, next);
    console.log(`\n결과 저장: ${path.relative(path.resolve(root, '..'), resultsPath)}`);
  } else if (!fs.existsSync(resultsPath)) {
    console.error('\n저장된 결과가 없습니다. --update로 생성하세요.');
    exitCode = 1;
  } else {
    const prev = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
    const prevByName = new Map(prev.results.map((r) => [r.name, r]));
    let changed = 0;
    for (const r of results) {
      const before = prevByName.get(r.name);
      if (!before) {
        console.error(`  + 새 픽스처: ${r.name}`);
        changed++;
      } else if (JSON.stringify(before) !== JSON.stringify(r)) {
        console.error(`  ~ 결과 변경: ${r.name} (total ${before.total}s → ${r.total}s, recall ${pct(before.labelRecall)} → ${pct(r.labelRecall)})`);
        changed++;
      }
    }
    for (const name of prevByName.keys()) {
      if (!results.some((r) => r.name === name)) {
        console.error(`  - 사라진 픽스처: ${name}`);
        changed++;
      }
    }
    if (changed > 0) {
      console.error(`\n저장된 결과와 ${changed}건 다릅니다. 의도된 변경이면 --update 후 diff를 커밋하세요.`);
      exitCode = 1;
    } else {
      console.log('\n저장된 결과와 동일 ✓');
    }
  }
} finally {
  await server.close();
}
process.exit(exitCode);
