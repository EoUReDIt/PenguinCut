# 배포 전략

## reportist-ai-gateway → Vercel

### 환경 구성
- **런타임**: Bun
- **프레임워크**: Elysia (Bun.serve 엔트리포인트)
- **리전**: ICN1 (Seoul) 또는 NRT1 (Tokyo) — 한국 시장 기준

### vercel.json
```json
{
  "buildCommand": "bun run build",
  "outputDirectory": "dist",
  "functions": {
    "src/index.ts": {
      "runtime": "bun@1.x"
    }
  }
}
```

### 환경변수 (Vercel Dashboard)
```
GATEWAY_SECRET=           # 내부 호출 인증 토큰
GEMINI_API_KEY_1=
GEMINI_API_KEY_2=
OPENAI_API_KEY_1=
CLAUDE_API_KEY_1=
```

### 무료 티어 제약
- 함수 실행 시간: 최대 10초 (Hobby 플랜)
- 월간 요청 수: 100,000건
- 대역폭: 100GB

---

## reportist-analyzer → HuggingFace Docker Space

### Space 설정
```
Space 이름: reportist-analyzer
SDK: Docker
하드웨어: CPU Basic (무료)
Persistent Storage: 필요 없음 (Supabase 사용)
```

### Dockerfile
```dockerfile
FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/

EXPOSE 7860
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
```

### HuggingFace Secrets
```
SUPABASE_URL=
SUPABASE_KEY=
AI_GATEWAY_URL=          # reportist-ai-gateway Vercel URL
AI_GATEWAY_SECRET=
QUEUE_ALLOWED_ORIGINS=   # 0004: video app origin(s), comma-separated. Empty + no QUEUE_SECRET = /api/queue/* returns 401
QUEUE_SECRET=            # 0004: optional Bearer token for server-to-server queue calls
QUEUE_ENQUEUE_RATE_LIMIT=20   # jobs per IP per minute for Origin callers
QUEUE_REDIS_EXEC_ENABLED=false
TOSS_API_KEY=
KIS_API_KEY=
DISCORD_WEBHOOK_URL=
PAPER_TRADING_MODE=true  # 실거래 전 반드시 false로 변경
```

### 무료 티어 제약
- **Sleep 정책**: 48시간 유휴 시 슬립
  - 대응: scheduler가 GitHub Actions cron으로 매일 깨우기
  - 또는 Space 설정에서 "Always On" 활성화 (유료)
- **메모리**: 16GB RAM (CPU Basic)
- **영구 저장소**: 없음 (필요 시 Supabase Storage 사용)

### GitHub Actions Warm-up (무료 대안)
```yaml
# .github/workflows/warmup.yml
name: Warmup HF Space
on:
  schedule:
    - cron: '0 2 * * *'  # UTC 02:00 = KST 11:00 (배치 1시간 전)
jobs:
  warmup:
    runs-on: ubuntu-latest
    steps:
      - run: curl ${{ secrets.HF_SPACE_URL }}/health
```

---

## Supabase

서버 배포 없음. 클라이언트 라이브러리로만 사용.

```
프로젝트 이름: reportist
Region: ap-northeast-1 (Tokyo)
사용 테이블: reports, orders, error_logs
```

---

## reportist-video / chat / game → AI endpoints (proposal 0002)

By default the web apps call the **upstream owner's** gateway and queue. A fork should point them at its own deployment or turn the hosted gateway off.

| Variable | App | Default | Meaning |
|---|---|---|---|
| `VITE_HOSTED_GATEWAY_ENABLED` | video | `true` | `false` = never call the gateway or queue; cuts come from local rules (or 0001/0003 once implemented) |
| `VITE_GATEWAY_URL` | video, chat, game | video: `''` (same-origin `/v1`); chat/game: upstream gateway | Absolute gateway URL |
| `VITE_ANALYZER_QUEUE_ENABLED` | video | on only if `VITE_ANALYZER_QUEUE_URL` is set (since 0004) | Use the `reportist-analyzer` queue. Off = the gateway is called directly |
| `VITE_ANALYZER_QUEUE_URL` | video | `''` (the upstream HF Space is used only if the queue is turned on without a URL) | Your own analyzer's URL |

- Users can override all four at runtime in **Settings → AI analysis → AI backend** (stored in localStorage `reportist_endpoints_v1`).
- **Vercel:** `vercel.json` rewrites can't read env vars, and JSON has no comments. A fork either edits the `/v1` rewrite `destination` in `reportist-video/vercel.json` to its own gateway (recommended: same-origin, no CORS) or sets an absolute `VITE_GATEWAY_URL` and allows the app's origin in the gateway's CORS.
- **Cloudflare Pages (0012):** `functions/v1/[[path]].ts` proxies `/v1/*` to the runtime secret `GATEWAY_URL` (and can add `GATEWAY_SECRET` server-side); leave `VITE_GATEWAY_URL` empty. See [`cloudflare-pages.md`](cloudflare-pages.md).
- **Coolify / Docker / static hosts:** there is no rewrite, so set an absolute `VITE_GATEWAY_URL` (build-time) and allow the origin in the gateway's CORS, or proxy `/v1` in the reverse proxy.

---

## 배포 순서

1. `reportist-ai-gateway` Vercel 배포 → URL 확보
2. Supabase 프로젝트 생성 → 스키마 적용
3. `reportist-analyzer` HF Space 배포 (PAPER_TRADING_MODE=true)
4. GitHub Actions warm-up 설정
5. 최소 1주일 paper-trading 모드로 검증
6. `PAPER_TRADING_MODE=false` 로 변경 → 실거래 시작
