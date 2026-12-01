# Proposals

Every non-trivial change starts as a document in this folder. The document is
the source of truth for what is planned, decided, and done. A pull request is
how humans review it, but **you can follow the whole workflow even without
permission to open or close PRs**: edit the document and hand off a branch or
a patch.

## Workflow

```
new agent ─► AGENTS.md ─► HANDOFF.md (what the previous agent left) ─► Doc
   ├─ with PR access:    ─► PR ─► Proposal ─► Implementation ─► Update Doc ─► Update CHANGELOG ─► Update HANDOFF.md ─► Close PR
   └─ without PR access: ─► Implementation ─► Update Doc ─► Update CHANGELOG ─► Update HANDOFF.md
```

| # | Step | What you do | PR access needed? |
|---|---|---|---|
| 0a | **AGENTS.md** | Read [`AGENTS.md`](../../AGENTS.md). It explains where everything lives: services, verification commands, rules, context pointers. | No |
| 0b | **Old agent** | Read [`HANDOFF.md`](../../HANDOFF.md): what the previous agent finished, left half-done, or found broken. Continue from there. | No |
| 1 | **Doc** | Find the proposal in the index below, or copy [`TEMPLATE.md`](TEMPLATE.md) to `NNNN-short-slug.md` and add an index row. `Status: Draft`. | No |
| 2 | **PR** | Open a docs-only `[Proposal]` PR. Link it in the doc header. `Status: Proposed`. | **Yes** (skip otherwise) |
| 3 | **Proposal** | A human reviews it. Record the outcome in the doc's **Decision** section: `Accepted`, `Rejected` or `Deferred`. | **Yes** (skip otherwise) |
| 4 | **Implementation** | Branch `feat/NNNN-<slug>` (or `fix/…`). Follow the plan. Run the service's verification commands from `AGENTS.md`. `Status: In progress`. | No |
| 5 | **Update Doc** | Fill in **Implementation notes**: what changed, deviations from the plan, verification output, follow-ups. Update the index row. `Status: Implemented`. | No |
| 6 | **Update CHANGELOG** | Add an entry to [`docs/changelog/CHANGELOG.md`](../changelog/CHANGELOG.md). If the change alters any number or behavior in [`BASELINE.md`](../changelog/BASELINE.md), update the baseline in the same commit and say so in the entry. That is how regressions are told apart from intended changes. | No |
| 7 | **Update HANDOFF.md** | Rewrite the "Current state" section of `HANDOFF.md` for the next agent: what you did, what's left, gotchas, branch names. | No |
| 8 | **Close PR** | Close the proposal PR with a link to the implementation PR, then open the implementation PR (code + doc + changelog + handoff). A human merges it, because merging to `main` auto-deploys. | **Yes** (otherwise hand off the branch or a `git format-patch`) |

Rejected or deferred proposals stay in the folder with their reason recorded,
so nobody re-proposes them without new information.

### Without PR access

You start at **Doc** and skip PR, Proposal and Close:
**Doc → Implementation → Update Doc → Update CHANGELOG → Update HANDOFF.md**.

- Prefer proposals whose status is already `Accepted`. If you implement one that is only `Proposed`, say so plainly in `HANDOFF.md` and the changelog entry, so a human can still reject it.
- Never push to `main` (it deploys). Leave your work on a branch, or as a patch, and name it in `HANDOFF.md`.

### Rules

- One proposal per doc and per PR, so each can be cancelled independently.
- Cite code as `path/to/file.ts` plus a function name. Line numbers drift.
- Write docs in English. Commits follow `docs/rules/git-convention.md` (Korean Conventional Commits).
- Never paste secrets, API keys, or gateway secrets into a proposal. Name the file that holds them instead.

## Index

| # | Proposal | Area | Status | Proposal PR |
|---|---|---|---|---|
| 0001 | [Local Ollama provider](0001-local-ollama-provider.md) | video | Implemented | [#3](https://github.com/EoUReDIt/PenguinCut/pull/3) → [#20](https://github.com/EoUReDIt/PenguinCut/pull/20) |
| 0002 | [Hosted gateway toggle & configurable endpoints](0002-hosted-gateway-toggle.md) | video, chat, game | Implemented | [#4](https://github.com/EoUReDIt/PenguinCut/pull/4) → [#19](https://github.com/EoUReDIt/PenguinCut/pull/19) |
| 0003 | [Direct API keys (BYOK without the upstream gateway)](0003-direct-api-keys.md) | video | Implemented | [#5](https://github.com/EoUReDIt/PenguinCut/pull/5) → [#21](https://github.com/EoUReDIt/PenguinCut/pull/21) |
| 0004 | [Hugging Face analyzer: keep, replace or remove](0004-hf-analyzer-research.md) | analyzer, video | Implemented | [#6](https://github.com/EoUReDIt/PenguinCut/pull/6) → [#27](https://github.com/EoUReDIt/PenguinCut/pull/27) |
| 0005 | [How the highlight cuts work (deep dive) + improvements](0005-highlight-pipeline-deep-dive.md) | video | Implemented ([#18](https://github.com/EoUReDIt/PenguinCut/pull/18)) | [#7](https://github.com/EoUReDIt/PenguinCut/pull/7) |
| 0006 | [Adjustable video length (30 s – 3 min)](0006-adjustable-video-length.md) | video | Implemented ([#17](https://github.com/EoUReDIt/PenguinCut/pull/17)) | [#8](https://github.com/EoUReDIt/PenguinCut/pull/8) |
| 0007 | [Shot-boundary snapping](0007-shot-boundary-snapping.md) | video | Implemented | [#9](https://github.com/EoUReDIt/PenguinCut/pull/9) → [#22](https://github.com/EoUReDIt/PenguinCut/pull/22) |
| 0008 | [Audio-aware cut points & beat sync](0008-audio-aware-cuts.md) | video | Implemented (beat sync deferred) | [#10](https://github.com/EoUReDIt/PenguinCut/pull/10) → [#23](https://github.com/EoUReDIt/PenguinCut/pull/23) |
| 0009 | [Adaptive two-pass frame sampling](0009-adaptive-frame-sampling.md) | video | Implemented | [#11](https://github.com/EoUReDIt/PenguinCut/pull/11) → [#24](https://github.com/EoUReDIt/PenguinCut/pull/24) |
| 0010 | [Cross-video highlight budget](0010-cross-video-budget.md) | video | Implemented | [#12](https://github.com/EoUReDIt/PenguinCut/pull/12) → [#25](https://github.com/EoUReDIt/PenguinCut/pull/25) |
| 0011 | [Remove gateway secrets from client bundles](0011-remove-client-gateway-secrets.md) | video, chat, game, gateway | Implemented | [#13](https://github.com/EoUReDIt/PenguinCut/pull/13) → [#26](https://github.com/EoUReDIt/PenguinCut/pull/26) |
| 0012 | [Private hosting on Cloudflare Pages + Access](0012-cloudflare-private-hosting.md) | video | Implemented | [#14](https://github.com/EoUReDIt/PenguinCut/pull/14) → [#28](https://github.com/EoUReDIt/PenguinCut/pull/28) |
| 0013 | [Reset stale AI titles & captions on back-to-back analyses](0013-reset-stale-title-captions.md) | video | Implemented | none (no PR access · `ISS-001`) |
| 0014 | [Editable Outro Name & end-card branding](0014-editable-outro-name.md) | video | Implemented | none (no PR access · `ISS-002`) |
| 0015 | [Optional same-origin `/ollama` reverse proxy](0015-ollama-same-origin-proxy.md) | video, docker | Implemented | none (no PR access · `ISS-003`) |
