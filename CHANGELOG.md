# Changelog

## Unreleased

- Add `xu-subagent-router` for cross-harness subagent model and reasoning effort selection, with task-based recommendations and a shared model reference.

- Rename `xu-code-review` to `xu-code-review-standards`. The standard covers review scope, depth, evidence and reporting. Assignments and review rounds remain with the calling workflow.

- Rename `xu-dev-review-loop` to `xu-code-review-loop`. Route each affected project and module to its own review owner. Each owner reports findings together with locations and closure criteria for blockers. The developer batches fixes across modules and replies to each suggestion. Original reviewers verify their blockers. Each project gets up to five rounds per batch, counting the first submission and each changed version resubmitted. Same-version evidence exchanges stay in the current round. Re-review follows impact and pauses after two consecutive rounds without substantive progress. The workflow reports readiness and never commits or pushes.

- Consolidate the two company-specific writers into `xu-write-test-case`. Share test design, field guidance and checks for false passes across Richsun, Hillstone and supplied forms. Keep company-specific examples, full-document rules and automation guidance. The case review and developer UT workflow use the same writer with their existing template identifiers.
- Split the monolithic FR delivery flow into 1 lean end-to-end router (`xu-fr-flow`, `A`–`F` with staged stop at `qa-handoff`) plus 7 standalone stage skills (`xu-req-clarify-loop`, `xu-design-review-loop`, `xu-code-review-loop`, `xu-test-case-loop`, `xu-dev-ut-loop`, `xu-qa-acceptance`, `xu-release-landing`) backed by `xu-code-review-standards`.
- Add `xu-req-clarify-loop` (`standard` / `lite` five-redline check / `audit-only`), `xu-test-case-loop` (shift-left `pre-draft` / formal Gate C loop / `review-only` with Hillstone and Richsun formats), and explicit-only `xu-qa-acceptance` (Gate D) and `xu-release-landing` (Gates E and F).
- Slim down `xu-dev-ut-loop` to focus on Gate C confirmed-case full-round execution, batch defect rework, retest and QA handoff, and align `xu-design-review-loop` and `xu-code-review-loop` with the split handoff boundaries and multi-source defect returns (`ut` / `qa` / `release`).
- Extend `flow-ledger` (`schemaVersion: 1`, backward-compatible) and `scripts/validate-ledger.cjs` with Gates `D`, `E`, and `F`, external-human sign-off enforcement, special-check/residual-risk rules, pre-merge diff/authorization checks, and rollback/business-acceptance invariants; extend `scripts/check-skills-consistency.cjs` across all 8 orchestration/stage skills including explicit-invocation policy checks.
- Refactor the four orchestration skills into compact entry/role/flow/exception/state skeletons, enforce 220-character prose limits, and preserve the existing role-isolation, two-tier read-only, full-round UT, and circuit-breaker semantics.
- Switch routine ledger reporting to 6–8 line status cards; emit sparse `flow-ledger` JSON only for handoff, validation, or explicit request, with schema v1 compatibility and executable minimal examples.
- Add `requireConfirmed: false` / `--pending` to validate unconfirmed gate-waiting snapshots without weakening the default confirmed-gate requirement.
- Remove the harness-specific `workflow.js` runner and its five dedicated scenarios, remove legacy `.opencode/` profiles and harness documentation bindings, and align behavioral prompts with the generic capability model.
- Extend `check-skills-consistency.cjs` with terminal-state, status-card, prose-density, runner-asset, and harness-binding checks, and add sparse-ledger and documentation-example regression tests.
- Add explicit `standard` / `lite` delivery modes with five mandatory upgrade redlines and merged Gate AB in `xu-fr-flow`, plus optional explicitly-enabled `preDraftCases` shift-left skeleton drafting that still aligns to the post-review `codeSnapshot` before Gate C.
- Clarify white-box (`xu-code-review-loop`) vs black-box (`xu-dev-ut-loop`) testing boundaries, same-snapshot pure automation reuse rules, `maxDefectCycles` (default 2, range 1–10) outer defect-return circuit breaking with decoupled incremental Stage 4 review budgets, and the four-step `affectedScope` handoff chain.
- Enforce mandatory full-round UT execution on a fixed version: once a UT pass starts, execute and record all confirmed cases (even under high failure/blockage rates) before planning batched bug fixes or missing-feature completions and triggering a single defect-return cycle (`fullRoundCompleted: true`).
- Introduce two-tier read-only isolation (`enforced` default required; `verified-zero-write` allowed only after reporting the gap and receiving explicit user approval, verified via pre/post workspace/VCS state fingerprints), unify `20–30` minute / two-round stagnation guardrails, and add harness-agnostic self-contained `references/dispatch-and-ledger.md` files across the three standalone loop skills.
- Standardize the `flow-ledger` (`schemaVersion: 1`) structured ledger schema, add zero-dependency Node.js validators (`scripts/validate-ledger.cjs`, `scripts/check-skills-consistency.cjs`) with unit tests, retire the former standalone review diagram, and expand behavioral regression suites (`F24–F28`, `D17–D18`, `L27–L29`, `T28–T30`).
- Define portable roles, dispatch, evidence checks and same-role handoff for the FR workflows across OpenCode, Codex, Pi, DeepSeek Harness, and Kimi Code. OpenCode's optional `fr-*` profiles provide role-specific permissions and same-role continuation with `sessionID`.
- Rename `xu-dev-test-loop` to `xu-dev-ut-loop` to reflect the developer unit testing (UT) stage.
- Enforce role-isolated Agent execution across the FR workflows. The main Agent only orchestrates; requirements analysis, design, development, test-case authorship, each review role, and formal test execution use separate contexts, with same-role continuity for rework. Route test defects through the original developer, code reviewer, and test executor, and report a blockage instead of letting the orchestrator fill an unavailable role. The optional program gate records explicit same-role developer handoffs instead of claiming session continuity.

## 0.2.0 - 2026-11-22

- Add `xu-fr-flow`, `xu-design-review-loop`, and `xu-dev-test-loop` for explicitly invoked FR delivery. Requirements/feasibility, technical design, and developer test cases remain human approval gates; design and black-box cases use independent read-only review with bounded same-reviewer rework. Keep formal case design after code review, bind local/device execution evidence to the current snapshot, return test-driven fixes to `xu-dev-review-loop`, and report QA handoff status without claiming QA acceptance.
- Rename `xu-delivery-loop` to `xu-dev-review-loop` and rework it into a bounded build → functional test → independent read-only review loop. The developer role may be the main agent itself; a review rejection returns to the same independent reviewer with a review ledger, so rework rounds re-review only the previous blockers, the new delta and affected areas while unchanged, provably decoupled parts inherit the earlier conclusion with its basis recorded. Developer-side build and test evidence are reused by impact instead of invalidated wholesale; the default valid-submission limit is 3 with a per-round cost checkpoint, and commit/deploy stay separately authorized. The optional program gate remains a hard-count path (fresh review context per round, no incremental inheritance) that passes prior review findings to the next reviewer for closure checks; manual orchestration is the default path. Version identification stays VCS-neutral, with Git, SVN, file and patch handling delegated to `xu-code-review`. Update the workflow diagram and behavioral scenarios accordingly.
- Remove the `brain-memory` skill; long-term memory governance is no longer maintained here.
- Flatten the repository so each skill package sits at the root, dropping the redundant `skills/` level.
- Make `brain-memory` self-contained, centralize its retrieval and note contracts, and honor explicit interface choices without retrying ambiguous mutations.
- Cover forward, reverse, and equal-endpoint SVN ranges; distinguish read-only review from explicitly authorized follow-up execution.
- Complete C profile-reference routing, make high-risk completion evidence explicit, and shorten skill descriptions.
- Add nine behavioral regression scenarios for these boundaries and separate forwarded approval claims from direct user authorization.
- Add `brain-memory` as a Basic Memory-specific governance skill for scoped retrieval, safe persistence, correction, consolidation, and explicit forgetting.
- Add multi-project routing, MCP-to-CLI fallback, native memory-note structure, post-mutation verification, and behavioral regression scenarios.
- Flatten the skill catalog so each skill package lives directly under `skills/`.

## 0.1.0 - 2026-07-25

Initial private release.

- Add `svn-code-review` with working-copy, single-revision, revision-range, and split-workspace modes.
- Enforce source- and SVN-state read-only review behavior.
- Add severity, evidence, scope, verification, and failure-handling references.
- Add eight behavioral regression scenarios.
