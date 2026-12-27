# Skills

Private collection of Agent Skills used for software engineering work.

> This repository is private and is not currently intended for public installation or distribution.

## Catalog

| Skill | Category | Purpose |
|---|---|---|
| [`xu-subagent-router`](xu-subagent-router/SKILL.md) | Workflow | Choose a model and reasoning effort for each subagent across harnesses, respecting user choices and available resources |
| [`c-coding-standards`](c-coding-standards/SKILL.md) | Engineering | Project-aware rules for safe, portable, maintainable C code |
| [`svn-code-review`](svn-code-review/SKILL.md) | Engineering | Read-only, evidence-backed code review for SVN working copies and repository revisions |
| [`xu-code-review-standards`](xu-code-review-standards/SKILL.md) | Engineering | Code review criteria, risk-based coverage and evidence for findings on current code, patches and Git/SVN changes |
| [`xu-fr-flow`](xu-fr-flow/SKILL.md) | Workflow | Explicit end-to-end FR router (`A`–`F`, staged stop at QA handoff) with versioned handoffs and gate routing |
| [`xu-req-clarify-loop`](xu-req-clarify-loop/SKILL.md) | Engineering | Read-only requirements clarification, feasibility check, `lite` redline evaluation and Gate A/AB confirmation |
| [`xu-design-review-loop`](xu-design-review-loop/SKILL.md) | Engineering | Role-isolated technical design and independent read-only review with bounded rework and explicit human approval |
| [`xu-code-review-loop`](xu-code-review-loop/SKILL.md) | Workflow | Git/SVN pre-commit review: route each project and module to its review owner, resolve every comment and report readiness without committing or pushing |
| [`xu-code-commit`](xu-code-commit/SKILL.md) | Engineering | Draft and check Git/SVN commit messages, commit authorized changes and verify the result |
| [`xu-write-test-case`](xu-write-test-case/SKILL.md) | Engineering | Design, write, convert and check cases using the [Richsun 12-field form](xu-write-test-case/references/richsun/template.md), [Hillstone seven-row form or full UT specification](xu-write-test-case/references/hillstone/template.md), or a supplied template |
| [`xu-test-case-loop`](xu-test-case-loop/SKILL.md) | Engineering | FR shift-left pre-drafting, formal case loop, and independent read-only review through Gate C (using `xu-write-test-case` with the applicable Richsun or Hillstone template) |
| [`xu-dev-ut-loop`](xu-dev-ut-loop/SKILL.md) | Engineering | Full-round developer black-box UT execution on Gate C confirmed cases, batch defect rework, retest and QA handoff |
| [`xu-qa-acceptance`](xu-qa-acceptance/SKILL.md) | Engineering | Explicit QA handoff verification, risk-based special checks, QA defect routing and Gate D candidate acceptance evidence |
| [`xu-release-landing`](xu-release-landing/SKILL.md) | Engineering | Explicit candidate freeze, pre-merge diff verification and Gate E merge control, followed by canary/rollback and Gate F closeout |
| [`write_richsun_log`](write_richsun_log/SKILL.md) | Documentation | Draft or revise the Shengyang daily work log in the team format and personal phrasing |
| [`note-take`](note-take/SKILL.md) | Workflow | Turn durable preferences and project conventions into confirmed global or project rule-file edits |

## Layout

```text
<skill-name>/
  SKILL.md
  agents/            (optional)
  references/        (optional)
  test-prompts.json
docs/                (workflow diagrams and repository-level notes)
scripts/             (zero-dependency Node.js validation tools and unit tests)
```

Each Skill owns a small invocation file and discloses heavier reference material only when its workflow needs it.
The pre-commit workflow uses a role-labelled Mermaid diagram. Other FR stages retain their own dispatch and ledger contracts.
Their prose lines stay within 220 characters outside tables and code fences.

## Workflow subagents

The FR workflows are capability-driven and harness-agnostic. They use isolated roles, stable context identities (`contextId` + `contextScope`), two-tier read-only isolation, and explicit human gates (`standard` A/B/C/D/E/F or `lite` AB/C/D/E/F) alongside technical handoff checkpoints (`ut-entry`, `qa-handoff`).
Each ledger-managed step resolves to exactly one state: `ADVANCE`, `WAIT_USER`, or `BLOCKED`.
Routine transitions emit a 6–8 line status card; sparse `flow-ledger` JSON (schema v1) is emitted only for cross-session handoff, ledger validation, or an explicit user request.
For test points or a draft, invoke `$xu-write-test-case` directly. For example, use `$xu-write-test-case 按盛阳模板写一条端口越界用例` or `$xu-write-test-case 把这份用例转换为山石七栏表`. A content draft needs no company selection.

Each ledger-managed standalone stage (`xu-req-clarify-loop`, `xu-design-review-loop`, `xu-test-case-loop`, `xu-dev-ut-loop`, `xu-qa-acceptance`, `xu-release-landing`) ships a self-contained `references/dispatch-and-ledger.md`; see [subagent dispatch and handoff](xu-fr-flow/references/subagent-dispatch.md) for the shared capability model.

Any agent can apply `$xu-code-review-standards` directly to code or changes. For example, `请按 $xu-code-review-standards 只审查当前文件的边界条件，说明问题位置、影响和修改建议。`

Use `xu-code-review-loop` to coordinate independent module reviews. The developer tests each proposed
version, collects feedback across modules and addresses related issues together. Each reviewer verifies
closure of their blockers. A reasoned response closes a non-blocking suggestion.
Each project gets up to five rounds per batch. The first submission counts as one round. Only resubmitting
changed content adds a round. The skill reports revisions and same-version evidence exchanges separately,
along with the review outcome and, when requested, readiness to commit. It never commits or pushes.

High-risk downstream landing skills (`xu-qa-acceptance`, `xu-release-landing`) and the top-level router (`xu-fr-flow`) set `disable-model-invocation: true` so they only run on explicit user invocation.

This repository does not maintain harness-specific agent profiles or runner scripts; orchestrators bind logical `fr-*` roles through the current harness's isolated subagent capability.
The current review flow is embedded in [the skill](xu-code-review-loop/SKILL.md).

## Validation & Scripts

Zero-dependency Node.js tools under `scripts/` enforce ledger gate invariants and cross-skill alignment:

- Validate a `flow-ledger` JSON payload against a target gate (`A`, `B`, `AB`, `ut-entry`, `C`, `qa-handoff`, `D`, `E`, or `F`):
  ```bash
  node scripts/validate-ledger.cjs --gate ut-entry path/to/ledger.json
  ```
  Add `--pending` when checking an unconfirmed gate-waiting snapshot; the default still requires the target gate to be confirmed.
- Check governance clauses, explicit-invocation policies, terminal states, status-card contract, prose density, relative links, self-containment, and package cleanliness:
  ```bash
  node scripts/check-skills-consistency.cjs
  ```
- Run the full repository test suite and consistency check:
  ```bash
  node --test scripts/validate-ledger.test.cjs scripts/check-skills-consistency.test.cjs && node scripts/check-skills-consistency.cjs
  ```

## Development

- Treat this repository as the maintenance source of truth.
- Follow RED-GREEN-REFACTOR when changing Skill behavior: establish a failing agent scenario, make the smallest guidance change, then rerun the scenario.
- Keep `SKILL.md` focused on invocation and execution; place heavy reference material in the Skill's `references/` directory.
- Keep behavioral regression scenarios in `test-prompts.json`.
- Run the repository validation suite before synchronizing runtime-installed copies, then verify checksums.
- Synchronize runtime-installed copies only after validation, then verify checksums.
