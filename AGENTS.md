# Seedtick Monorepo — Agent Guide

Multi-service monorepo for US stock screening, 13-guru investment reports, LLM gateway, and web apps.

## Services & Verification Commands

After modifying code in any service, run its verification commands yourself and confirm passing output before reporting done.

| Folder | Stack | Verify Commands (run inside folder) |
| :--- | :--- | :--- |
| `reportist-admin/` | Next.js 16, React 19, TS, Vitest | `npm run typecheck && npm test` (+ `npx eslint <changed-files>`) |
| `reportist-ai-gateway/` | Bun, Elysia, TS, Biome | `bun run typecheck && bun test` (+ `npx biome check <changed-files>`) |
| `reportist-analyzer/` | Python 3.11+, FastAPI, pytest, Ruff | `pytest -q` (+ `ruff check <changed-files>`) |
| `reportist-chat/` | Vite, React 19, TS, oxlint | `npm run lint && npm run typecheck` |
| `reportist-game/` | Vite, React 19, TS | `npm run typecheck` |
| `reportist-video/` | Vite, React 19, TS | `npm run typecheck` |
| `promo-penguincut/` | HyperFrames | Read `promo-penguincut/AGENTS.md`; run `npm run check` |

## Self-Verification Loop

- Run tests, typechecks, and linters directly in the shell — never ask the user to run them on your behalf.
- Fix failures introduced by your changes until all checks pass. If a pre-existing failure is unrelated, report it verbatim with file and error details.
- Local commits run `.githooks/pre-commit` (secret guard + staged lint/typecheck). Enable once per clone with `git config core.hooksPath .githooks`.

## Worktree & One-Shot Finish Workflow (Default)

When the user asks to implement, fix, or modify code (anything other than a read-only question, review, or plan-only request), complete the entire loop end-to-end automatically **without pausing to ask for commit/push confirmation**:

1. **Work in the thread's worktree**: If `node_modules` is missing, run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/worktree-setup.ps1`.
2. **Self-verify**: Run the modified service's verification commands above and confirm they pass.
3. **Commit**: Stage only your task's files and commit using the repo's Korean Conventional Commit format (`<type>(<scope>): <한글 제목>`, see `docs/rules/git-convention.md`).
4. **Merge to `main`, push, and delete the finished worktree**:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/worktree-finish.ps1
   ```
   If it exits with a rebase conflict (exit code 2), run `git rebase main`, resolve conflicts, re-run verification checks, and re-run `scripts/worktree-finish.ps1`.
5. Keep the primary `main` checkout clean so parallel worktrees merge without blocking.

## Proposal Workflow (Doc → PR → Proposal → Implementation → Update Doc → Close → PR)

Larger changes, research, and anything a human may want to cancel start as a proposal document in `docs/proposals/`. The full rules and the index of open proposals are in [`docs/proposals/README.md`](docs/proposals/README.md). **Read that index before starting feature work** — your task may already be planned there.

1. **Doc**: copy `docs/proposals/TEMPLATE.md` to `docs/proposals/NNNN-<slug>.md` and fill in the current behavior (with file paths) and an implementation plan. `Status: Draft`.
2. **PR**: open a docs-only `[Proposal]` PR. `Status: Proposed`.
3. **Proposal**: review it, and record the decision in the doc. `Accepted`, `Rejected` or `Deferred`.
4. **Implementation**: only for `Accepted` proposals. Work on a new branch and run the verification commands above. `In progress`.
5. **Update Doc**: fill in **Implementation notes** (changes, deviations, verification output) and the index row. `Implemented`.
6. **Close**: close the proposal PR with a link to the implementation.
7. **PR**: open the implementation PR (code + updated doc). A human merges it.

**No PR access?** The doc is the source of truth, so do steps 1, 4 and 5 by editing files only, then hand off a branch or a `git format-patch`. Maintainers do steps 2, 6 and 7. Never run `scripts/worktree-finish.ps1` (which pushes `main` and deploys) for a proposal that is not `Accepted`.

## Hard Guardrails

- **Analysis & screening only**: Keep broker integrations, order execution, and trading logic out of the codebase (`docs/rules/safety-rules.md`).
- **Secrets**: Keep `.env*` files, API keys, and private keys out of git commits and client bundles; use environment variables only.
- **Production branch (`main`)**: Pushing `main` auto-deploys to Vercel and Hugging Face Spaces. Always finish self-verification before committing and running `scripts/worktree-finish.ps1`, using Korean Conventional Commits (`docs/rules/git-convention.md`).

## Context Pointers (Read On Demand)

- **System architecture / data pipeline** → `docs/architecture/overview.md`
- **TS / Python coding standards** → `docs/rules/coding-standards.md`
- **Linter / typecheck / CI setup** → `docs/rules/lint-config.md`
- **Issue triage (UI / bug / complex change)** → `.agents/skills/handle-issue/SKILL.md`
- **Korean UI / UX copy & layout** → `.agents/skills/toss-design/SKILL.md`
- **Security / Supabase RLS / auth audit** → `.agents/skills/security-audit/SKILL.md`
- **Sub-project overrides** → read `reportist-admin/AGENTS.md` (Next.js 16 docs notice) or `promo-penguincut/AGENTS.md` when editing inside those folders.
- **Planned work, research & proposal status** → `docs/proposals/README.md` (index + workflow; one doc per proposal)
