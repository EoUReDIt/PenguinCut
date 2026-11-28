# Proposals

Every non-trivial change starts as a document in this folder. The document is
the source of truth for what is planned, decided, and done. A pull request is
how humans review it, but **you can follow the whole workflow even without
permission to open or close PRs**: edit the document and hand off a branch or
a patch.

## Workflow: Doc → PR → Proposal → Implementation → Update Doc → Close → PR

| # | Step | What you do | Doc `Status` after |
|---|---|---|---|
| 1 | **Doc** | Copy [`TEMPLATE.md`](TEMPLATE.md) to `NNNN-short-slug.md` (next free number). Fill in Summary, Current behavior (with file paths), and Implementation plan. Add a row to the index below. | `Draft` |
| 2 | **PR** | Open a docs-only **proposal PR** from `claude/proposal-<slug>` (or `proposal/<slug>`), titled `[Proposal] <title>`. Put the PR link in the doc header. | `Proposed` |
| 3 | **Proposal** | Review and discuss. Record the outcome and the date in the doc's **Decision** section. | `Accepted`, `Rejected` or `Deferred` |
| 4 | **Implementation** | Only for `Accepted` proposals. Work on a new branch (`feat/NNNN-<slug>`, `fix/...`) and follow the plan. Run the service's verification commands from [`AGENTS.md`](../../AGENTS.md). | `In progress` |
| 5 | **Update Doc** | Fill in **Implementation notes**: what changed, where you deviated from the plan, verification output, and follow-ups. Update the index row. | `Implemented` |
| 6 | **Close** | Close the proposal PR with a comment that links the implementation branch or PR. Without PR access, the doc's `Implemented` status is the closure. | — |
| 7 | **PR** | Open the **implementation PR** with the code and the updated doc. A human merges it, because merging to `main` auto-deploys. | `Done` after merge |

Rejected or deferred proposals stay in the folder with their reason recorded,
so nobody re-proposes them without new information.

### Contributing without PR access

AI builders and contributors who cannot create, comment on, or close PRs:

1. Read the index below. Pick a proposal whose status is `Accepted`, or write a new one (step 1).
2. Do steps 4–5 entirely in the doc and the code: set `Status`, fill in **Implementation notes**, and update the index row.
3. Hand off the branch name, a `git format-patch`, or a fork. A maintainer does steps 2, 6 and 7 for you.
4. Never push to `main` for a proposal that is not `Accepted`.

### Rules

- One proposal per doc and per PR, so each can be cancelled independently.
- Cite code as `path/to/file.ts` plus a function name. Line numbers drift.
- Write docs in English. Commits follow `docs/rules/git-convention.md` (Korean Conventional Commits).
- Never paste secrets, API keys, or gateway secrets into a proposal. Name the file that holds them instead.

## Index

| # | Proposal | Area | Status | Proposal branch |
|---|---|---|---|---|
| 0001 | [Local Ollama provider](0001-local-ollama-provider.md) | video | Proposed | `claude/proposal-local-ollama` |
| 0002 | [Hosted gateway toggle & configurable endpoints](0002-hosted-gateway-toggle.md) | video, chat, game | Proposed | `claude/proposal-gateway-toggle` |
| 0003 | [Direct API keys (BYOK without the upstream gateway)](0003-direct-api-keys.md) | video, gateway | Proposed | `claude/proposal-direct-api-keys` |
| 0004 | [Hugging Face analyzer: keep, replace or remove](0004-hf-analyzer-research.md) | analyzer, video | Proposed (research) | `claude/proposal-hf-analyzer` |
| 0005 | [How the highlight cuts work (deep dive) + improvements](0005-highlight-pipeline-deep-dive.md) | video | Proposed (research) | `claude/proposal-highlight-deep-dive` |
| 0006 | [Adjustable video length (30 s – 3 min)](0006-adjustable-video-length.md) | video | Proposed | `claude/proposal-video-length` |
| 0007 | [Shot-boundary snapping](0007-shot-boundary-snapping.md) | video | Proposed | `claude/proposal-shot-snapping` |
| 0008 | [Audio-aware cut points & beat sync](0008-audio-aware-cuts.md) | video | Proposed | `claude/proposal-audio-aware-cuts` |
| 0009 | [Adaptive two-pass frame sampling](0009-adaptive-frame-sampling.md) | video | Proposed | `claude/proposal-adaptive-sampling` |
| 0010 | [Cross-video highlight budget](0010-cross-video-budget.md) | video | Proposed | `claude/proposal-cross-video-budget` |
| 0011 | [Remove gateway secrets from client bundles](0011-remove-client-gateway-secrets.md) | video, chat, game, gateway | Proposed | `claude/proposal-client-secrets` |
| 0012 | [Private hosting on Cloudflare Pages + Access](0012-cloudflare-private-hosting.md) | video | Proposed | `claude/proposal-cloudflare-hosting` |
