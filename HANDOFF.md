# HANDOFF

The baton between agents. **Read it after `AGENTS.md`, and rewrite "Current state" before you stop.** Keep it short: facts, branch names and next steps, not a diary. The history goes in `docs/changelog/CHANGELOG.md`.

## Current state

_Last updated: 2026-11-28._

### Done
- English translation of the docs and a Coolify deployment guide: PR #1 (`claude/bold-ptolemy-nnkv97`).
- Proposal workflow and index: PR #2 (`claude/proposal-workflow`).
- Proposals 0001–0012 opened as docs-only PRs #3–#14 (one branch each, `claude/proposal-*`). See `docs/proposals/README.md`.
- Baseline and changelog: PR #15 (`claude/changelog-baseline`). Merge it together with #2.

### In progress / next
- **Nothing is implemented yet.** All proposals are `Proposed` and waiting for a human decision.
- Highest user priority: **0006 (longer cuts, 30 s – 3 min)**. It's blocked on an open question in the doc: does the range apply to each cut or to the whole video?
- Suggested order once accepted:
  1. 0011 (security);
  2. 0002 → 0001 / 0003 (AI backend choice);
  3. 0005's eval harness → 0006 → 0008 / 0007 → 0009 → 0010.

### Gotchas
- Pushing or merging to `main` **auto-deploys** (Vercel + Hugging Face). Leave work on branches.
- The video app calls the **upstream owner's** gateway (the `vercel.json` `/v1` rewrite) and HF Space by default (see 0002).
- Client bundles contain a hard-coded gateway secret (see 0011). Never copy secret values into docs, commits or PRs.
- `reportist-video` verification is only `npm run typecheck`. Check behavior manually against `docs/changelog/BASELINE.md`.
