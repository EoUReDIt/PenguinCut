# CHANGELOG

Every change to app behavior or to the agent workflow gets an entry here (step 6 of the workflow in [`docs/proposals/README.md`](../proposals/README.md)). The reference behavior is in [`BASELINE.md`](BASELINE.md).

## Entry format

```markdown
### YYYY-MM-DD: <short title>
- **Proposal:** NNNN (or "none")   **PR / branch:** #N or `branch-name`
- **Service(s):** reportist-video, …
- **What changed:** …
- **Baseline changed:** no | yes: <which section of BASELINE.md, old → new>
- **Verification:** commands run + result; manual checklist items checked
```

If `Baseline changed: no` but a BASELINE check fails, that's a regression.

---

## Unreleased

### 2026-11-28: Baseline and changelog
- **Proposal:** none   **PR / branch:** `claude/changelog-baseline`
- **What changed:** added `BASELINE.md` (original behavior, invariants, grep checks, manual checklist) and this file.
- **Baseline changed:** yes (created).

### 2026-11-28: Agent workflow, HANDOFF.md and proposal index
- **Proposal:** none   **PR / branch:** [#2](https://github.com/EoUReDIt/PenguinCut/pull/2)
- **What changed:** `AGENTS.md` workflow (New agent → AGENTS.md → HANDOFF.md → Doc → …), `docs/proposals/` with template and index, `HANDOFF.md`. Docs only.
- **Baseline changed:** no.

### 2026-11-28: English docs and Coolify guide
- **Proposal:** none   **PR / branch:** [#1](https://github.com/EoUReDIt/PenguinCut/pull/1)
- **What changed:** translated the docs into English; added a Coolify self-hosting guide. Docs only.
- **Baseline changed:** no.

## Proposed (not implemented)

None of these change behavior yet. When one is implemented, move it to "Unreleased" with a full entry.

| # | Proposal | PR | Would change the baseline? |
|---|---|---|---|
| 0001 | Local Ollama provider | [#3](https://github.com/EoUReDIt/PenguinCut/pull/3) | 2.9 (routing) |
| 0002 | Hosted gateway toggle & configurable endpoints | [#4](https://github.com/EoUReDIt/PenguinCut/pull/4) | 2.9 |
| 0003 | Direct API keys | [#5](https://github.com/EoUReDIt/PenguinCut/pull/5) | 2.9 |
| 0004 | Hugging Face analyzer research | [#6](https://github.com/EoUReDIt/PenguinCut/pull/6) | 2.9 (if removed) |
| 0005 | Highlight pipeline deep dive + eval harness | [#7](https://github.com/EoUReDIt/PenguinCut/pull/7) | no (adds tests) |
| 0006 | Adjustable video length (30 s – 3 min) | [#8](https://github.com/EoUReDIt/PenguinCut/pull/8) | **yes**: 2.2, 2.3 |
| 0007 | Shot-boundary snapping | [#9](https://github.com/EoUReDIt/PenguinCut/pull/9) | 2.3 |
| 0008 | Audio-aware cuts | [#10](https://github.com/EoUReDIt/PenguinCut/pull/10) | 2.2, 2.3 |
| 0009 | Adaptive frame sampling | [#11](https://github.com/EoUReDIt/PenguinCut/pull/11) | 2.1 |
| 0010 | Cross-video budget | [#12](https://github.com/EoUReDIt/PenguinCut/pull/12) | 2.3 |
| 0011 | Remove client-side secrets | [#13](https://github.com/EoUReDIt/PenguinCut/pull/13) | 2.9 |
| 0012 | Cloudflare hosting | [#14](https://github.com/EoUReDIt/PenguinCut/pull/14) | 2.9 (rewrite) |
