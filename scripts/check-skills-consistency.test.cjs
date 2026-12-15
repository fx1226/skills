"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { checkSkillsConsistency, ORCHESTRATION_SKILLS } = require("./check-skills-consistency.cjs");

const REPO_ROOT = path.resolve(__dirname, "..");

function copyRepoSubset(targetDir) {
  for (const rootFile of ["README.md", "CHANGELOG.md"]) {
    if (fs.existsSync(path.join(REPO_ROOT, rootFile))) {
      fs.copyFileSync(path.join(REPO_ROOT, rootFile), path.join(targetDir, rootFile));
    }
  }
  for (const extraDir of ["c-coding-standards", "svn-code-review", "xu-code-review", "xu-write-richsun-test-case", "xu-write-hillstone-test-case", "write_richsun_log", "note-take", "docs"]) {
    const sourceDir = path.join(REPO_ROOT, extraDir);
    if (fs.existsSync(sourceDir)) {
      fs.cpSync(sourceDir, path.join(targetDir, extraDir), { recursive: true });
    }
  }
  for (const skillName of ORCHESTRATION_SKILLS) {
    fs.cpSync(path.join(REPO_ROOT, skillName), path.join(targetDir, skillName), { recursive: true });
  }
}

test("真实仓库通过全部跨技能一致性检查", () => {
  const report = checkSkillsConsistency(REPO_ROOT);
  assert.equal(report.ok, true, JSON.stringify(report.failures, null, 2));
  assert.deepEqual(report.checkedSkills, ORCHESTRATION_SKILLS);
});

test("提交前审查使用独立入口和语义角色，不套用台账条款", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pre-commit-review-"));
  try {
    copyRepoSubset(tempRoot);
    const skill = "xu-pre-commit-review";
    const entry = path.join(tempRoot, skill, "SKILL.md");
    const original = fs.readFileSync(entry, "utf8");
    assert.match(original, /^name: xu-pre-commit-review$/m);
    assert.match(original, /```mermaid\s+flowchart/);
    assert.match(original, /:::developer/);
    assert.match(original, /:::reviewer/);
    assert.match(original, /集中反馈/);
    assert.match(original, /文件路径、行号/);
    assert.match(original, /\*\*轮次上限\*\*：[^\n]*5 轮/);
    assert.match(original, /轮次用尽/);
    assert.ok(!fs.existsSync(path.join(tempRoot, skill, "references", "dispatch-and-ledger.md")));

    fs.writeFileSync(entry, original.replaceAll("xu-code-review", "missing-review"));
    const { failures } = checkSkillsConsistency(tempRoot);
    assert.ok(failures.some((item) => item.path === skill && item.message.includes("xu-code-review")));
    assert.ok(!failures.some((item) => item.path === skill && item.message.includes("flow-ledger")));
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("检出技能目录内残留 HTML 资产、死链、外逸链接与缺失公共条款", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "skills-consistency-"));
  try {
    copyRepoSubset(tempRoot);

    fs.writeFileSync(path.join(tempRoot, "xu-pre-commit-review", "stray-diagram.html"), "<html></html>");

    const designSkillPath = path.join(tempRoot, "xu-design-review-loop", "SKILL.md");
    const designContent = fs.readFileSync(designSkillPath, "utf8");
    fs.writeFileSync(
      designSkillPath,
      `${designContent}\n[bad](references/non-existent.md)\n[escape](../xu-fr-flow/SKILL.md)\n`
    );

    const utSkillPath = path.join(tempRoot, "xu-dev-ut-loop", "SKILL.md");
    const utRefPath = path.join(tempRoot, "xu-dev-ut-loop", "references", "dispatch-and-ledger.md");
    const utExecRefPath = path.join(tempRoot, "xu-dev-ut-loop", "references", "execution-and-handoff.md");
    fs.writeFileSync(utSkillPath, fs.readFileSync(utSkillPath, "utf8").replace("1–5 轮", "1–20 轮").replace(/verified-zero-write/g, "removed"));
    fs.writeFileSync(utRefPath, fs.readFileSync(utRefPath, "utf8").replace(/verified-zero-write/g, "removed"));
    fs.writeFileSync(utExecRefPath, fs.readFileSync(utExecRefPath, "utf8").replace(/verified-zero-write/g, "removed"));

    const report = checkSkillsConsistency(tempRoot);
    assert.equal(report.ok, false);
    assert.ok(report.failures.some((item) => item.code === "SKILL_HTML_ASSET_FORBIDDEN"));
    assert.ok(report.failures.some((item) => item.code === "BROKEN_MARKDOWN_LINK"));
    assert.ok(report.failures.some((item) => item.code === "STANDALONE_SKILL_EXTERNAL_LINK"));
    const missing = report.failures.filter((item) => item.code === "MISSING_SHARED_CLAUSE" && item.path === "xu-dev-ut-loop");
    assert.ok(missing.some((item) => item.message.includes("two-tier-read-only")));
    assert.ok(missing.some((item) => item.message.includes("round-stagnation-time-guardrails")));
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("检出超长正文、缺失离散终态、旧运行器和 Harness 绑定", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "skills-lightweight-"));
  try {
    copyRepoSubset(tempRoot);

    const frSkillPath = path.join(tempRoot, "xu-fr-flow", "SKILL.md");
    fs.appendFileSync(frSkillPath, `\n${"长".repeat(221)}\n`);
    fs.mkdirSync(path.join(tempRoot, ".opencode", "agents"), { recursive: true });
    fs.writeFileSync(path.join(tempRoot, ".opencode", "agents", "legacy.md"), "legacy\n");
    fs.writeFileSync(path.join(tempRoot, "xu-pre-commit-review", "workflow.js"), "return null;\n");

    for (const skillName of ORCHESTRATION_SKILLS) {
      const skillPath = path.join(tempRoot, skillName, "SKILL.md");
      const content = fs.readFileSync(skillPath, "utf8");
      fs.writeFileSync(skillPath, content.replace(/ADVANCE/g, "GO"));
    }

    const releaseSkillPath = path.join(tempRoot, "xu-release-landing", "SKILL.md");
    fs.writeFileSync(
      releaseSkillPath,
      fs.readFileSync(releaseSkillPath, "utf8").replace(/disable-model-invocation:\s*true\r?\n/, "")
    );

    const report = checkSkillsConsistency(tempRoot);
    assert.equal(report.ok, false);
    assert.ok(report.failures.some((item) => item.code === "OVERLONG_PROSE_LINE"));
    assert.ok(report.failures.some((item) => item.code === "HARNESS_PROFILE_DIR_FORBIDDEN"));
    assert.ok(report.failures.some((item) => item.code === "HARNESS_RUNNER_ASSET_FORBIDDEN"));
    assert.ok(report.failures.some((item) => item.code === "MISSING_SHARED_CLAUSE"));
    assert.ok(report.failures.some((item) => item.code === "EXPLICIT_INVOCATION_REQUIRED" && item.path === "xu-release-landing/SKILL.md"));
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
