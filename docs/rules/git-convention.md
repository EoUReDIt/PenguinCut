# Git Conventions

## Branch & worktree strategy

- **Default workflow (T3 Code Worktree)**:
  1. Each new thread starts automatically in T3 Code as an independent **worktree + branch** (`scripts/worktree-setup.ps1` links the `node_modules` junction and `.env*` files automatically).
  2. After verifying and committing, run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/worktree-finish.ps1` to do everything in one go: **rebase onto the latest `main` → fast-forward merge into `main` → push `origin/main` (auto-deploy) → immediately delete the finished worktree and branch**.
- Keep the root `main` working tree as clean as possible so parallel worktrees can merge into `main` without getting blocked.

---

## Commit message format

```
<type>(<scope>): <subject>

<body>

<footer>
```

The subject and body are written in Korean (see the examples below).

### type
| type | Description |
|:---|:---|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation change |
| `refactor` | Refactoring (no behavior change) |
| `test` | Add/modify tests |
| `chore` | Build, packages, configuration |
| `perf` | Performance improvement |

### scope (per project)
**admin**: `admin`, `subscription`, `feedback`, `ui`
**ai-gateway**: `gateway`, `rotator`, `proxy`, `adapter`, `models`
**analyzer**: `screener`, `report`, `scheduler`, `error-log`
**apps**: `chat`, `game`, `video`

### Examples
```
feat(rotator): Gemini 키 로테이션에 에러 즉시 전환 추가

429 에러 발생 시 대기 없이 다음 키로 즉시 전환.
모든 키 소진 시 GATEWAY_ALL_KEYS_EXHAUSTED 에러 반환.

관련: #12
```
> English: "feat(rotator): add immediate switch-on-error to Gemini key rotation — On a 429, switch to the next key immediately without waiting. Return GATEWAY_ALL_KEYS_EXHAUSTED when every key is exhausted. Related: #12"

```
fix(report): 데이터팩 수집 실패 시 기본값 폴백 보정

Yahoo Finance 응답 누락 시 예외로 중단되던 문제 수정.
기본값 폴백 후 파이프라인 완주 보장.
```
> English: "fix(report): correct default-value fallback when datapack collection fails — Fixes the pipeline aborting with an exception when a Yahoo Finance response is missing. Falls back to defaults so the pipeline always completes."

---

## Pre-commit / pre-deploy checklist

- Confirm the modified service's typecheck and tests pass (`.githooks/pre-commit` runs automatically)
- Confirm no `.env*` files or secret keys are included (mandatory)
- Pushing `main` triggers the production auto-deploy and, in parallel, the `.github/workflows/ci.yml` checks

---

## Versioning

- Use **semver**: `MAJOR.MINOR.PATCH`
- Tags: `v1.0.0`
- Bump MAJOR: contract changes (not backward compatible)
- Bump MINOR: new features (backward compatible)
- Bump PATCH: bug fixes
