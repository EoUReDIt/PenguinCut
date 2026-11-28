---
name: handle-issue
description: Tiered workflow for incoming bugs, anomalies, and feature-improvement requests that classifies the issue type (A simple UI / B small bug / C complex issue) and implements, self-verifies, and commits it with the minimum necessary process
---

# handle-issue workflow

Resolves bugs, edge cases, and feature-improvement requests found in operation using a **tiered process per issue type**. For every type, the agent runs the tests, typecheck, and lint itself and confirms they pass (Green).

---

## Process summary by issue type

| Type | Criteria | Steps |
| :--- | :--- | :--- |
| **A. Simple UI change** | Changes unrelated to business logic: layout, style, copy, spacing, etc. | Implement → self-verify → commit |
| **B. Small bug** | A single error, missing condition, parsing/calculation error, simple hook/service fix | TDD → self-verify → commit |
| **C. Complex issue** | Changes to architecture, policy, new features, concurrency, schema, or contracts | Interview → domain spec → UI/web review (if applicable) → TDD → code review → commit |

> If the boundary is unclear, choose the simpler type.

---

## Referenced skills (load only at the relevant step)

- **Interview**: `grilling`
- **Web/React UI quality and copy**: `toss-design`, `vercel-react-best-practices`
- **TDD**: `tdd`
- **Code review**: `code-review`

---

## Step 1: Analyze the issue and decide its type

Before changing anything, write one line for each of the three items below and settle on a type (A/B/C).

- **Symptom**: what the user reported or requested
- **Root-cause candidates / target service**: e.g. `reportist-admin`, `reportist-ai-gateway`, `reportist-analyzer`, `reportist-chat`
- **Blast radius**: whether it affects API contracts, DB/RLS, the scheduler pipeline, or UI state

---

## Type A: Simple UI change

1. When changing Korean UI/copy, follow the `toss-design` guidelines.
2. Run the modified service's typecheck and lint on the changed files yourself and confirm they pass (see the verification table in `AGENTS.md`).
3. Commit with a Korean Conventional Commit (e.g. `fix(admin): 종목 상세 헤더 여백 조정` — "adjust stock detail header spacing").
4. If working in a worktree, run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/worktree-finish.ps1` to merge into `main`, push, and clean up the worktree.

---

## Type B: Small bug

1. Load the `tdd` skill and fix in **Red → Green → Refactor** order.
   - **Red**: first write a unit test that reproduces the bug and confirm it fails yourself.
   - **Green**: make the smallest fix and confirm the test passes yourself.
2. **Self-verification (run it yourself)**: run the modified service's tests, typecheck, and lint on changed files, and confirm they all pass.
   - `reportist-admin`: `npm run typecheck && npm test && npx eslint <changed-files>`
   - `reportist-ai-gateway`: `bun run typecheck && bun test && npx biome check <changed-files>`
   - `reportist-analyzer`: `pytest -q` (+ `ruff check <changed-files>`)
   - `reportist-chat` / `game` / `video`: `npm run typecheck` (+ `npm run lint`)
3. Commit with a Korean Conventional Commit (e.g. `fix(report): 데이터팩 누락 시 기본값 폴백 보정` — "fix default-value fallback when the datapack is missing").
4. If working in a worktree, run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/worktree-finish.ps1` to merge into `main`, push, and clean up the worktree.

---

## Type C: Complex issue

### C-1: Domain mapping and interview (`grilling`)

1. Identify the responsible domain in `docs/domain/` or `docs/domains/` (if it's a new domain, register it first with `add-domain`).
2. Following the `grilling` guidelines, agree with the user on hidden edge cases and policy decisions.

### C-2: Update the domain spec

Reflect the agreed requirements and invariants in the relevant domain documents (`README.md`, `feature.md`, and `architecture.md` if needed) and in `docs/contract/`.

### C-3: UI / React review (only for frontend changes)

If the change touches React components, state, or rendering, review it against `toss-design` and `vercel-react-best-practices` (loading/empty/error states, unnecessary re-renders, waterfall fetches, accessibility/copy). For non-UI work, write a one-line reason and skip.

### C-4: TDD implementation and self-verification

Follow the `tdd` guidelines for Red → Green → Refactor, and **have the agent run the service's full tests, typecheck, and lint on changed files itself until they all pass**.

### C-5: Code review (`code-review`)

Self-review along two axes following the `code-review` guidelines.
- **Standards axis**: compliance with `docs/rules/coding-standards.md` and `docs/rules/safety-rules.md`
- **Spec axis**: whether the actual diff matches the domain documents and agreed requirements

### C-6: Commit and merge into main

Commit docs and code in logical units with Korean Conventional Commits (e.g. `feat(subscription): 체험 만료 안내 배너 및 정책 추가` — "add trial-expiry notice banner and policy"). If working in a worktree, finish by running `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/worktree-finish.ps1` to merge into `main`, push, and delete the worktree.

---

## Completion report

- The issue type you decided on (A/B/C) and a summary of the steps performed
- The verification commands you ran and their results (number of tests, typecheck, lint results)
- (Type C) updated domain documents and review findings
- Commit hashes created (if you committed)
