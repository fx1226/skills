"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { validateLedger } = require("./validate-ledger.cjs");

function readEmbeddedJson(relativePath) {
  const content = require("node:fs").readFileSync(path.resolve(__dirname, "..", relativePath), "utf8");
  const match = content.match(/```json\n([\s\S]*?)\n```/);
  assert.ok(match, `${relativePath} must contain a JSON example`);
  return JSON.parse(match[1]);
}

function makeRole(overrides = {}) {
  return {
    status: "completed",
    actorType: "agent",
    harness: "generic",
    contextId: "ctx-default",
    contextScope: "root-tree-01",
    runHandle: "run-default",
    resumeHandle: "resume-default",
    readOnlyMode: "na",
    readOnlyEvidence: null,
    handoffs: [],
    ...overrides,
  };
}

function makeSignatory(verifiableIdentity, responsibilities) {
  return { actorType: "external-human", verifiableIdentity, responsibilities };
}

function makeStandardLedger() {
  return {
    meta: {
      schemaVersion: 1,
      taskId: "FR-2026-001",
      mode: "standard",
      preDraftCases: false,
      updatedAt: "2026-11-24T16:00:00+08:00",
    },
    versions: {
      requirements: "req-v1",
      design: "design-v1",
      codeSnapshot: "git:abc1234",
      testCases: "ut-v1",
      testCasesStatus: "formal",
      buildOrDevice: "build-20261124-01",
      caseFormat: "markdown",
    },
    roles: {
      "fr-requirements": makeRole({ contextId: "ctx-req-1", runHandle: "run-req-1", resumeHandle: "res-req-1", readOnlyMode: "enforced" }),
      "fr-designer": makeRole({ contextId: "ctx-des-1", runHandle: "run-des-1", resumeHandle: "res-des-1" }),
      "fr-design-reviewer": makeRole({ contextId: "ctx-drev-1", runHandle: "run-drev-1", resumeHandle: "res-drev-1", readOnlyMode: "enforced" }),
      "fr-developer": makeRole({ contextId: "ctx-dev-1", runHandle: "run-dev-1", resumeHandle: "res-dev-1" }),
      "fr-code-reviewer": makeRole({ contextId: "ctx-crev-1", runHandle: "run-crev-1", resumeHandle: "res-crev-1", readOnlyMode: "enforced" }),
      "fr-test-case-author": makeRole({ contextId: "ctx-tca-1", runHandle: "run-tca-1", resumeHandle: "res-tca-1" }),
      "fr-test-case-reviewer": makeRole({ contextId: "ctx-tcr-1", runHandle: "run-tcr-1", resumeHandle: "res-tcr-1", readOnlyMode: "enforced" }),
      "fr-test-executor": makeRole({ contextId: "ctx-tex-1", runHandle: "run-tex-1", resumeHandle: "res-tex-1" }),
    },
    gates: {
      A: { status: "confirmed", targetVersion: "req-v1", confirmedBy: "user", evidence: "chat-turn-2" },
      B: { status: "confirmed", targetVersion: "design-v1", confirmedBy: "user", evidence: "chat-turn-5", implementationAuthorized: true },
      AB: { status: "waived", targetVersion: null, confirmedBy: null, evidence: null, implementationAuthorized: false },
      C: { status: "confirmed", targetVersion: "ut-v1", confirmedBy: "user", evidence: "chat-turn-9" },
    },
    utEntry: {
      codeSnapshot: "git:abc1234",
      devSelfTest: { passed: true, snapshot: "git:abc1234", evidence: "unit 42/42" },
      devDiffSelfReview: { passed: true, snapshot: "git:abc1234", evidence: "reviewed 5 files" },
      codeReview: { passed: true, snapshot: "git:abc1234", openBlockers: 0, evidence: "approved R1" },
    },
    loops: {
      design: { validRounds: 1, maxRounds: 3, stagnationCount: 0, openBlockers: [] },
      code: { validRounds: 1, maxRounds: 3, stagnationCount: 0, openBlockers: [] },
      testCase: { validRounds: 1, maxRounds: 3, stagnationCount: 0, openBlockers: [] },
      defectReturn: { cycles: 0, maxCycles: 2, pendingReturn: false, history: [] },
    },
    qaHandoff: {
      buildOrDevice: "build-20261124-01",
      codeSnapshot: "git:abc1234",
      testCases: "ut-v1",
      mandatorySummary: { passed: 10, failed: 0, blocked: 0, notRun: 0 },
      readyForQa: true,
      qaAccepted: false,
    },
  };
}

function makeLiteLedger() {
  const ledger = makeStandardLedger();
  ledger.meta.mode = "lite";
  ledger.meta.liteRedlines = {
    crossModuleContractChange: false,
    securityOrPermissionChange: false,
    deviceFlashOrPersistentStateChange: false,
    majorArchitectureOrMigrationTradeoff: false,
    unresolvedRequirementAmbiguity: false,
  };
  ledger.versions.design = null;
  delete ledger.roles["fr-designer"];
  delete ledger.roles["fr-design-reviewer"];
  ledger.gates.A = { status: "waived", targetVersion: null, confirmedBy: null, evidence: null };
  ledger.gates.B = { status: "waived", targetVersion: null, confirmedBy: null, evidence: null, implementationAuthorized: false };
  ledger.gates.AB = {
    status: "confirmed",
    targetVersion: "req-v1",
    confirmedBy: "user",
    evidence: "chat-turn-2-lite-ab",
    implementationAuthorized: true,
  };
  delete ledger.loops.design;
  return ledger;
}

function makeDevReviewLedger() {
  const { meta, versions, roles, utEntry, loops } = makeStandardLedger();
  return {
    meta: { schemaVersion: meta.schemaVersion, taskId: "DEV-01", updatedAt: meta.updatedAt, standalone: true },
    versions: { codeSnapshot: versions.codeSnapshot },
    roles: { developer: roles["fr-developer"], "code-reviewer": roles["fr-code-reviewer"] },
    utEntry,
    loops: { code: loops.code },
  };
}

test("合法 standard 全流程台账通过所有适用门禁", () => {
  const ledger = makeStandardLedger();
  for (const gate of ["A", "B", "ut-entry", "C", "qa-handoff"]) {
    const result = validateLedger(ledger, { gate });
    assert.equal(result.ok, true, `gate ${gate} failed: ${JSON.stringify(result.errors)}`);
  }
  const abResult = validateLedger(ledger, { gate: "AB" });
  assert.equal(abResult.ok, false);
  assert.ok(abResult.errors.some((item) => item.code === "GATE_INVALID_FOR_MODE"));
});

test("合法 lite 全流程台账通过 AB、ut-entry、C 与 qa-handoff，且拒绝门禁 B", () => {
  const ledger = makeLiteLedger();
  for (const gate of ["AB", "ut-entry", "C", "qa-handoff"]) {
    const result = validateLedger(ledger, { gate });
    assert.equal(result.ok, true, `lite gate ${gate} failed: ${JSON.stringify(result.errors)}`);
  }
  const gateBResult = validateLedger(ledger, { gate: "B" });
  assert.equal(gateBResult.ok, false);
  assert.ok(gateBResult.errors.some((item) => item.code === "GATE_INVALID_FOR_MODE"));
});

test("最小稀疏 JSON 省略未激活角色、门禁和空环后仍通过各门禁", () => {
  const sparse = makeStandardLedger();
  for (const key of ["actorType", "harness", "resumeHandle", "readOnlyEvidence", "handoffs"]) {
    for (const role of Object.values(sparse.roles)) {
      delete role[key];
    }
  }
  delete sparse.gates.AB;
  delete sparse.loops.defectReturn;

  for (const gate of ["A", "B", "ut-entry", "C", "qa-handoff"]) {
    const result = validateLedger(sparse, { gate });
    assert.equal(result.ok, true, `sparse gate ${gate} failed: ${JSON.stringify(result.errors)}`);
  }

  const sparseLite = makeLiteLedger();
  for (const key of ["actorType", "harness", "resumeHandle", "readOnlyEvidence", "handoffs"]) {
    for (const role of Object.values(sparseLite.roles)) {
      delete role[key];
    }
  }
  delete sparseLite.gates.A;
  delete sparseLite.gates.B;
  delete sparseLite.loops.defectReturn;
  assert.equal(validateLedger(sparseLite, { gate: "AB" }).ok, true);
});

test("参考文档中的最小充分 JSON 样例通过对应门禁", () => {
  const examples = [
    ["xu-fr-flow/references/requirements-and-stages.md", "A", false],
    ["xu-req-clarify-loop/references/dispatch-and-ledger.md", "A", true, false],
    ["xu-design-review-loop/references/dispatch-and-ledger.md", "B", true, false],
    ["xu-dev-ut-loop/references/dispatch-and-ledger.md", "ut-entry", true],
    ["xu-test-case-loop/references/dispatch-and-ledger.md", "C", true, false],
    ["xu-dev-ut-loop/references/dispatch-and-ledger.md", "qa-handoff", true],
    ["xu-qa-acceptance/references/dispatch-and-ledger.md", "D", true, false],
    ["xu-release-landing/references/dispatch-and-ledger.md", "E", true],
    ["xu-release-landing/references/dispatch-and-ledger.md", "F", true],
  ];
  for (const [relativePath, gate, standalone, requireConfirmed = true] of examples) {
    const result = validateLedger(readEmbeddedJson(relativePath), { gate, standalone, requireConfirmed });
    assert.equal(result.ok, true, `${relativePath}: ${JSON.stringify(result.errors)}`);
  }
  const pendingDesign = readEmbeddedJson("xu-design-review-loop/references/dispatch-and-ledger.md");
  assert.equal(validateLedger(pendingDesign, { gate: "B", standalone: true }).ok, false);
  assert.equal(validateLedger(pendingDesign, { gate: "ut-entry", standalone: true, requireConfirmed: false }).ok, false);
});

test("pending 模式仅接受等待态，并保留 B/AB 实现授权约束", () => {
  const pendingDesign = readEmbeddedJson("xu-design-review-loop/references/dispatch-and-ledger.md");

  for (const status of ["confirmed", "waived", "invalidated"]) {
    const ledger = structuredClone(pendingDesign);
    ledger.gates.B.status = status;
    ledger.gates.B.confirmedBy = "user";
    ledger.gates.B.evidence = "chat-turn-5";
    ledger.gates.B.implementationAuthorized = true;

    const result = validateLedger(ledger, { gate: "B", standalone: true, requireConfirmed: false });
    assert.equal(result.ok, false, `${status} must not pass as a pending gate`);
    assert.ok(result.errors.some((item) => item.code === "GATE_NOT_CONFIRMED"));
  }

  const unauthorized = structuredClone(pendingDesign);
  unauthorized.gates.B.implementationAuthorized = false;
  const result = validateLedger(unauthorized, { gate: "B", standalone: true, requireConfirmed: false });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.code === "IMPLEMENTATION_AUTH_MISSING"));

  const authorized = structuredClone(pendingDesign);
  authorized.gates.B.implementationAuthorized = true;
  assert.equal(validateLedger(authorized, { gate: "B", standalone: true, requireConfirmed: false }).ok, true);

  const unauthorizedLite = makeLiteLedger();
  unauthorizedLite.gates.AB.status = "pending";
  unauthorizedLite.gates.AB.implementationAuthorized = false;
  const liteResult = validateLedger(unauthorizedLite, { gate: "AB", requireConfirmed: false });
  assert.equal(liteResult.ok, false);
  assert.ok(liteResult.errors.some((item) => item.code === "IMPLEMENTATION_AUTH_MISSING"));
});

test("pending 在 C 上只允许放宽 C 自身，A/B 仍须已确认且已授权", () => {
  const ledger = makeStandardLedger();
  ledger.gates.C = { status: "pending", targetVersion: "ut-v1", confirmedBy: null, evidence: null };
  assert.equal(validateLedger(ledger, { gate: "C", requireConfirmed: false }).ok, true);

  ledger.gates.B.implementationAuthorized = false;
  const result = validateLedger(ledger, { gate: "C", requireConfirmed: false });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.code === "IMPLEMENTATION_AUTH_MISSING"));
});

test("lite 模式触发任一红线即被拦截", () => {
  const ledger = makeLiteLedger();
  ledger.meta.liteRedlines.deviceFlashOrPersistentStateChange = true;
  const result = validateLedger(ledger, { gate: "AB" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.code === "LITE_REDLINE_TRIGGERED"));
});

test("跨角色 contextId 在同 contextScope 下碰撞（含 handoffs 历史）被拦截", () => {
  const directCollision = makeStandardLedger();
  directCollision.roles["fr-test-executor"].contextId = directCollision.roles["fr-developer"].contextId;
  const directResult = validateLedger(directCollision, { gate: "qa-handoff" });
  assert.equal(directResult.ok, false);
  assert.ok(directResult.errors.some((item) => item.code === "ROLE_CONTEXT_COLLISION"));

  const handoffCollision = makeStandardLedger();
  handoffCollision.roles["fr-developer"].handoffs = [
    { fromContextId: "ctx-dev-legacy", toContextId: "ctx-dev-1", reason: "session expired" },
  ];
  handoffCollision.roles["fr-code-reviewer"].contextId = "ctx-dev-legacy";
  const handoffResult = validateLedger(handoffCollision, { gate: "ut-entry" });
  assert.equal(handoffResult.ok, false);
  assert.ok(handoffResult.errors.some((item) => item.code === "ROLE_CONTEXT_COLLISION"));
});

test("同角色续接刷新 runHandle/resumeHandle 但 contextId 不变时放行", () => {
  const ledger = makeStandardLedger();
  ledger.roles["fr-developer"].runHandle = "run-dev-2";
  ledger.roles["fr-developer"].resumeHandle = "res-dev-2";
  ledger.roles["fr-developer"].handoffs = [
    { fromContextId: "ctx-dev-1", toContextId: "ctx-dev-1", reason: "same-context resume updated handle" },
  ];
  const result = validateLedger(ledger, { gate: "ut-entry" });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
});

test("研发 UT 以已绑定开发者完成交接，独立调用和 FR 使用各自的角色标识", () => {
  const fr = makeStandardLedger();
  delete fr.roles["fr-test-executor"];
  fr.qaHandoff.executorRole = "fr-developer";
  const options = { gate: "qa-handoff" };
  const frResult = validateLedger(fr, options);
  assert.equal(frResult.ok, true, JSON.stringify(frResult.errors));

  const standalone = structuredClone(fr);
  standalone.meta.standalone = true;
  standalone.roles.developer = standalone.roles["fr-developer"];
  delete standalone.roles["fr-developer"];
  standalone.qaHandoff.executorRole = "developer";
  const standaloneResult = validateLedger(standalone, options);
  assert.equal(standaloneResult.ok, true, JSON.stringify(standaloneResult.errors));

  fr.qaHandoff.executorRole = "fr-code-reviewer";
  const wrongExecutor = validateLedger(fr, options);
  assert.ok(wrongExecutor.errors.some((error) => error.code === "QA_EXECUTOR_ROLE_MISMATCH"));
});

test("用例评审前可通过 ut-entry，门禁 C 必须标记正式用例，构建留到执行阶段", () => {
  const ledger = makeStandardLedger();
  delete ledger.versions.buildOrDevice;
  delete ledger.versions.testCasesStatus;

  assert.equal(validateLedger(ledger, { gate: "ut-entry" }).ok, true);
  const missingFormalStatus = validateLedger(ledger, { gate: "C" });
  assert.ok(missingFormalStatus.errors.some((error) => error.code === "TEST_CASES_FORMAL_REQUIRED"));

  ledger.versions.testCasesStatus = "formal";
  assert.equal(validateLedger(ledger, { gate: "C" }).ok, true);
  assert.ok(validateLedger(ledger, { gate: "qa-handoff" }).errors.some((error) =>
    error.code === "VERSION_BUILD_OR_DEVICE_MISSING"
  ));
});

test("独立 ut-entry 缺项或快照漂移被拦截；standalone 模式仅核对四项与角色隔离", () => {
  const missingDiffCheck = makeStandardLedger();
  missingDiffCheck.utEntry.devDiffSelfReview.passed = false;
  const missingResult = validateLedger(missingDiffCheck, { gate: "ut-entry" });
  assert.equal(missingResult.ok, false);
  assert.ok(missingResult.errors.some((item) => item.code === "UT_ENTRY_DIFF_REVIEW_INVALID"));

  const snapshotDrift = makeStandardLedger();
  snapshotDrift.utEntry.codeReview.snapshot = "git:old0000";
  const driftResult = validateLedger(snapshotDrift, { gate: "ut-entry" });
  assert.equal(driftResult.ok, false);
  assert.ok(driftResult.errors.some((item) => item.code === "UT_ENTRY_CODE_REVIEW_INVALID"));

  const standaloneLedger = {
    meta: { schemaVersion: 1, standalone: true, taskId: "UT-01", mode: "standard", preDraftCases: false, updatedAt: "2026-11-24T16:00:00+08:00" },
    versions: { codeSnapshot: "git:abc1234" },
    roles: {
      "fr-developer": makeRole({ contextId: "ctx-dev-1", runHandle: "run-1", resumeHandle: null }),
      "fr-code-reviewer": {
        status: "completed",
        actorType: "external-human",
        contextId: "human:reviewer-alice",
        contextScope: "external",
        runHandle: null,
        resumeHandle: null,
        readOnlyMode: "na",
        readOnlyEvidence: null,
        handoffs: [],
      },
    },
    utEntry: {
      codeSnapshot: "git:abc1234",
      devSelfTest: { passed: true, snapshot: "git:abc1234", evidence: "ok" },
      devDiffSelfReview: { passed: true, snapshot: "git:abc1234", evidence: "ok" },
      codeReview: { passed: true, snapshot: "git:abc1234", openBlockers: 0, evidence: "PR #12 approved by alice" },
    },
    loops: { code: { validRounds: 1, maxRounds: 3, stagnationCount: 0, openBlockers: [] } },
  };
  const standaloneResult = validateLedger(standaloneLedger, { gate: "ut-entry" });
  assert.equal(standaloneResult.ok, true, JSON.stringify(standaloneResult.errors));
});

test("独立开发审查支持原生角色名和最小元数据，完整流程保留原契约", () => {
  const ledger = makeDevReviewLedger();
  const result = validateLedger(ledger, { gate: "ut-entry" });
  assert.equal(result.ok, true, JSON.stringify(result.errors));

  const otherGate = validateLedger(ledger, { gate: "C" });
  assert.ok(otherGate.errors.some((error) => error.code === "META_MODE_INVALID"));
  assert.ok(otherGate.errors.some((error) => error.code === "META_PRE_DRAFT_INVALID"));

  const invalidMeta = structuredClone(ledger);
  Object.assign(invalidMeta.meta, { mode: null, preDraftCases: "false" });
  const invalid = validateLedger(invalidMeta, { gate: "ut-entry" });
  assert.ok(invalid.errors.some((error) => error.code === "META_MODE_INVALID"));
  assert.ok(invalid.errors.some((error) => error.code === "META_PRE_DRAFT_INVALID"));

  delete ledger.meta.standalone;
  const cliResult = execFileSync(process.execPath, [path.resolve(__dirname, "validate-ledger.cjs"), "--gate", "ut-entry", "--standalone", "-"], {
    input: JSON.stringify(ledger),
    encoding: "utf8",
  });
  assert.equal(JSON.parse(cliResult).ok, true);
  const integrated = validateLedger(ledger, { gate: "ut-entry" });
  assert.ok(integrated.errors.some((error) => error.code === "ROLE_UNKNOWN" && error.path === "roles.developer"));
  assert.ok(integrated.errors.some((error) => error.code === "ROLE_UNKNOWN" && error.path === "roles.code-reviewer"));
  assert.ok(integrated.errors.some((error) => error.code === "META_MODE_INVALID"));
  assert.ok(integrated.errors.some((error) => error.code === "META_PRE_DRAFT_INVALID"));
});

test("独立角色保持只读与交接隔离、完成状态和唯一身份校验", () => {
  const ledger = makeDevReviewLedger();
  const reviewer = ledger.roles["code-reviewer"];
  reviewer.status = "active";
  reviewer.readOnlyMode = "na";
  reviewer.handoffs = [{ fromContextId: ledger.roles.developer.contextId, reason: "handoff" }];
  const result = validateLedger(ledger, { gate: "ut-entry" });
  assert.ok(result.errors.some((error) => error.code === "ROLE_NOT_COMPLETED" && error.path === "roles.code-reviewer"));
  assert.ok(result.errors.some((error) => error.code === "ROLE_CONTEXT_COLLISION" && error.path === "roles.code-reviewer.handoffs[0].fromContextId"));
  assert.ok(result.errors.some((error) => error.code === "READ_ONLY_MODE_INVALID" && error.path === "roles.code-reviewer.readOnlyMode"));

  for (const roleId of ["developer", "code-reviewer"]) {
    const duplicate = makeDevReviewLedger();
    duplicate.roles[`fr-${roleId}`] = duplicate.roles[roleId];
    const ambiguous = validateLedger(duplicate, { gate: "ut-entry" });
    assert.ok(ambiguous.errors.some((error) => error.code === "ROLE_DUPLICATE_ALIAS" && error.path === `roles.${roleId}`));
  }
});

test("pre-draft 用例骨架未转为 formal 时不得通过门禁 C", () => {
  const ledger = makeStandardLedger();
  ledger.meta.preDraftCases = true;
  ledger.versions.testCasesStatus = "pre-draft";
  const result = validateLedger(ledger, { gate: "C" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.code === "TEST_CASES_PRE_DRAFT_NOT_ALLOWED"));
});

test("两级只读合规性：拒绝口头降级、无批准降级与指纹漂移，放行合法 verified-zero-write", () => {
  const verbalOnly = makeStandardLedger();
  verbalOnly.roles["fr-design-reviewer"].readOnlyMode = "na";
  const verbalResult = validateLedger(verbalOnly, { gate: "B" });
  assert.equal(verbalResult.ok, false);
  assert.ok(verbalResult.errors.some((item) => item.code === "READ_ONLY_MODE_INVALID"));

  const unapprovedDegradation = makeStandardLedger();
  unapprovedDegradation.roles["fr-design-reviewer"].readOnlyMode = "verified-zero-write";
  unapprovedDegradation.roles["fr-design-reviewer"].readOnlyEvidence = {
    userApprovedDegradation: false,
    approvalRef: "",
    beforeFingerprint: "sha256:111",
    afterFingerprint: "sha256:111",
  };
  const unapprovedResult = validateLedger(unapprovedDegradation, { gate: "B" });
  assert.equal(unapprovedResult.ok, false);
  assert.ok(unapprovedResult.errors.some((item) => item.code === "READ_ONLY_DEGRADATION_UNAPPROVED"));

  const fingerprintDrift = makeStandardLedger();
  fingerprintDrift.roles["fr-code-reviewer"].readOnlyMode = "verified-zero-write";
  fingerprintDrift.roles["fr-code-reviewer"].readOnlyEvidence = {
    userApprovedDegradation: true,
    approvalRef: "chat-turn-6",
    beforeFingerprint: "sha256:aaa",
    afterFingerprint: "sha256:bbb",
  };
  const driftResult = validateLedger(fingerprintDrift, { gate: "ut-entry" });
  assert.equal(driftResult.ok, false);
  assert.ok(driftResult.errors.some((item) => item.code === "READ_ONLY_FINGERPRINT_DRIFT"));

  const validDegraded = makeStandardLedger();
  validDegraded.roles["fr-code-reviewer"].readOnlyMode = "verified-zero-write";
  validDegraded.roles["fr-code-reviewer"].readOnlyEvidence = {
    userApprovedDegradation: true,
    approvalRef: "chat-turn-6",
    beforeFingerprint: "sha256:aaa",
    afterFingerprint: "sha256:aaa",
  };
  const validResult = validateLedger(validDegraded, { gate: "ut-entry" });
  assert.equal(validResult.ok, true, JSON.stringify(validResult.errors));
});

test("代码首审与复审合计默认最多 5 轮，可收紧；设计与用例评审默认 3 轮", () => {
  const ledger = makeStandardLedger();
  const { code, design, testCase } = ledger.loops;
  for (const loop of [code, design, testCase]) {
    delete loop.maxRounds;
  }
  code.validRounds = 5;
  design.validRounds = 3;
  testCase.validRounds = 3;
  const options = { gate: "qa-handoff" };
  const atLimit = validateLedger(ledger, options);
  assert.equal(atLimit.ok, true, JSON.stringify(atLimit.errors));

  code.validRounds = 6;
  design.validRounds = 4;
  testCase.validRounds = 4;
  const overLimit = validateLedger(ledger, options);
  assert.deepEqual(
    overLimit.errors.filter((error) => error.code === "LOOP_ROUNDS_EXCEEDED").map((error) => error.path),
    ["loops.design.validRounds", "loops.code.validRounds", "loops.testCase.validRounds"]
  );

  code.maxRounds = 3;
  code.validRounds = 4;
  design.validRounds = 3;
  testCase.validRounds = 3;
  const overExplicitLimit = validateLedger(ledger, options);
  assert.ok(overExplicitLimit.errors.some((error) =>
    error.code === "LOOP_ROUNDS_EXCEEDED" && error.path === "loops.code.validRounds"
  ));
});

test("调用方不能调高代码审查上限，其他内环仍可独立设置", () => {
  const ledger = makeStandardLedger();
  const { code, design } = ledger.loops;
  design.maxRounds = 20;
  const options = { gate: "ut-entry" };
  for (const maxRounds of [1, 5]) {
    code.maxRounds = maxRounds;
    code.validRounds = maxRounds;
    const result = validateLedger(ledger, options);
    assert.equal(result.ok, true, JSON.stringify(result.errors));
  }
  for (const maxRounds of [6, 20]) {
    code.maxRounds = maxRounds;
    const result = validateLedger(ledger, options);
    assert.ok(result.errors.some((error) =>
      error.code === "LOOP_MAX_ROUNDS_INVALID" && error.path === "loops.code.maxRounds"
    ));
  }
});

test("进行中的缺陷批次可以交接，但完成复审和复测后才通过 QA 门禁", () => {
  const ledger = makeStandardLedger();
  const returned = ledger.loops.defectReturn;
  returned.cycles = 1;
  const batch = { cycle: 1, status: "active", fullRoundCompleted: true, failedCaseIds: ["UT-04"] };
  returned.history.push(batch);

  const inProgress = validateLedger(ledger, { gate: "ut-entry" });
  assert.equal(inProgress.ok, true, JSON.stringify(inProgress.errors));
  assert.ok(validateLedger(ledger, { gate: "qa-handoff" }).errors.some((error) =>
    error.code === "DEFECT_HISTORY_STILL_ACTIVE"
  ));

  batch.fullRoundCompleted = false;
  assert.ok(validateLedger(ledger, { gate: "ut-entry" }).errors.some((error) =>
    error.code === "DEFECT_RETURN_MID_UT_ABORT_FORBIDDEN"
  ));
  batch.fullRoundCompleted = true;

  batch.codeReviewRounds = 6;
  assert.ok(validateLedger(ledger, { gate: "ut-entry" }).errors.some((error) =>
    error.code === "DEFECT_HISTORY_REVIEW_ROUNDS_INVALID"
  ));
  batch.codeReviewRounds = 1;

  batch.status = "completed";
  assert.ok(validateLedger(ledger, { gate: "qa-handoff" }).errors.some((error) =>
    error.code === "DEFECT_HISTORY_RETEST_SNAPSHOT_MISSING"
  ));
  Object.assign(batch, {
    affectedScope: ["parser/retry.js"],
    reviewerVerifiedScope: true,
    codeReviewRounds: 1,
    retestSnapshot: ledger.versions.codeSnapshot,
    retestBuildOrDevice: ledger.versions.buildOrDevice,
  });
  assert.equal(validateLedger(ledger, { gate: "qa-handoff" }).ok, true);

  returned.pendingReturn = true;
  assert.ok(validateLedger(ledger, { gate: "qa-handoff" }).errors.some((error) =>
    error.code === "DEFECT_RETURN_PENDING"
  ));
  returned.pendingReturn = false;

  returned.cycles = 0;
  assert.ok(validateLedger(ledger, { gate: "qa-handoff" }).errors.some((error) =>
    error.code === "DEFECT_HISTORY_COUNT_MISMATCH"
  ));
});

test("UT 缺陷回流外环熔断、affectedScope 核验与停滞计数校验", () => {
  const validDefectReturn = makeStandardLedger();
  validDefectReturn.versions.codeSnapshot = "git:def5678";
  validDefectReturn.utEntry.codeSnapshot = "git:def5678";
  validDefectReturn.utEntry.devSelfTest.snapshot = "git:def5678";
  validDefectReturn.utEntry.devDiffSelfReview.snapshot = "git:def5678";
  validDefectReturn.utEntry.codeReview.snapshot = "git:def5678";
  validDefectReturn.qaHandoff.codeSnapshot = "git:def5678";
  validDefectReturn.loops.code.maxRounds = 5;
  validDefectReturn.loops.code.validRounds = 5;
  validDefectReturn.loops.defectReturn = {
    cycles: 1,
    maxCycles: 2,
    pendingReturn: false,
    history: [
      {
        cycle: 1,
        fullRoundCompleted: true,
        failedCaseIds: ["UT-04"],
        affectedScope: ["parser/retry.js", "config/validator.js"],
        reviewerVerifiedScope: true,
        codeReviewRounds: 5,
        retestSnapshot: "git:def5678",
        retestBuildOrDevice: "build-20261124-01",
      },
    ],
  };
  const sixthReturnRound = structuredClone(validDefectReturn);
  sixthReturnRound.loops.defectReturn.history[0].codeReviewRounds = 6;
  for (const options of [{ gate: "qa-handoff" }, { gate: "ut-entry", standalone: true }]) {
    const validRes = validateLedger(validDefectReturn, options);
    assert.equal(validRes.ok, true, JSON.stringify(validRes.errors));
    const rejected = validateLedger(sixthReturnRound, options);
    assert.ok(rejected.errors.some((error) =>
      error.code === "DEFECT_HISTORY_REVIEW_ROUNDS_INVALID" && error.path === "loops.defectReturn.history[0].codeReviewRounds"
    ));
  }

  const midUtAbort = structuredClone(validDefectReturn);
  midUtAbort.loops.defectReturn.history[0].fullRoundCompleted = false;
  const midAbortRes = validateLedger(midUtAbort, { gate: "qa-handoff" });
  assert.equal(midAbortRes.ok, false);
  assert.ok(midAbortRes.errors.some((item) => item.code === "DEFECT_RETURN_MID_UT_ABORT_FORBIDDEN"));

  const unverifiedScope = structuredClone(validDefectReturn);
  unverifiedScope.loops.defectReturn.history[0].reviewerVerifiedScope = false;
  const scopeRes = validateLedger(unverifiedScope, { gate: "qa-handoff" });
  assert.equal(scopeRes.ok, false);
  assert.ok(scopeRes.errors.some((item) => item.code === "DEFECT_HISTORY_SCOPE_UNVERIFIED"));

  const developerRetest = structuredClone(validDefectReturn);
  delete developerRetest.roles["fr-test-executor"];
  developerRetest.qaHandoff.executorRole = "fr-developer";
  const currentBuild = validateLedger(developerRetest, { gate: "qa-handoff" });
  assert.equal(currentBuild.ok, true, JSON.stringify(currentBuild.errors));
  developerRetest.loops.defectReturn.history[0].retestBuildOrDevice = "old-build";
  const oldBuild = validateLedger(developerRetest, { gate: "qa-handoff" });
  assert.ok(oldBuild.errors.some((error) => error.code === "DEFECT_RETEST_BUILD_MISMATCH"));
  delete developerRetest.loops.defectReturn.history[0].retestBuildOrDevice;
  const missingBuild = validateLedger(developerRetest, { gate: "qa-handoff" });
  assert.ok(missingBuild.errors.some((error) => error.code === "DEFECT_RETEST_BUILD_MISMATCH"));

  const exceededCycles = structuredClone(validDefectReturn);
  exceededCycles.loops.defectReturn.cycles = 3;
  const exceededRes = validateLedger(exceededCycles, { gate: "qa-handoff" });
  assert.equal(exceededRes.ok, false);
  assert.ok(exceededRes.errors.some((item) => item.code === "DEFECT_CYCLES_EXCEEDED"));

  const pendingAtLimit = structuredClone(validDefectReturn);
  pendingAtLimit.loops.defectReturn.cycles = 2;
  pendingAtLimit.loops.defectReturn.pendingReturn = true;
  const pendingRes = validateLedger(pendingAtLimit, { gate: "qa-handoff" });
  assert.equal(pendingRes.ok, false);
  assert.ok(pendingRes.errors.some((item) => item.code === "DEFECT_CYCLES_EXCEEDED"));

  const stagnant = makeStandardLedger();
  stagnant.loops.design.stagnationCount = 2;
  const stagnantRes = validateLedger(stagnant, { gate: "B" });
  assert.equal(stagnantRes.ok, false);
  assert.ok(stagnantRes.errors.some((item) => item.code === "LOOP_STAGNATION_REACHED" && item.message.includes("without blocker reduction")));
});

test("代码审查连续两轮无实质进展时停止，阻塞数量不是唯一依据", () => {
  const ledger = makeStandardLedger();
  ledger.loops.code.validRounds = 3;
  ledger.loops.code.stagnationCount = 2;
  const result = validateLedger(ledger, { gate: "ut-entry" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.code === "LOOP_STAGNATION_REACHED" && item.message.includes("without substantive progress")));
});

test("qa-handoff 拦截未通过必测项宣称完成或越权宣称 QA 通过", () => {
  const incomplete = makeStandardLedger();
  incomplete.qaHandoff.mandatorySummary.blocked = 1;
  incomplete.qaHandoff.readyForQa = true;
  const incompleteRes = validateLedger(incomplete, { gate: "qa-handoff" });
  assert.equal(incompleteRes.ok, false);
  assert.ok(incompleteRes.errors.some((item) => item.code === "QA_HANDOFF_INCOMPLETE_RESULTS"));

  const claimedQa = makeStandardLedger();
  claimedQa.qaHandoff.qaAccepted = true;
  const qaRes = validateLedger(claimedQa, { gate: "qa-handoff" });
  assert.equal(qaRes.ok, false);
  assert.ok(qaRes.errors.some((item) => item.code === "QA_ACCEPTANCE_CLAIMED_BY_DEV"));
});

test("CLI 模式支持 stdin 输入并返回正确退出码", () => {
  const scriptPath = path.resolve(__dirname, "validate-ledger.cjs");
  const validOutput = execFileSync(process.execPath, [scriptPath, "--gate", "qa-handoff", "-"], {
    input: JSON.stringify(makeStandardLedger()),
    encoding: "utf8",
  });
  assert.equal(JSON.parse(validOutput).ok, true);

  const invalidLedger = makeLiteLedger();
  invalidLedger.meta.liteRedlines.securityOrPermissionChange = true;
  let exitCode = 0;
  let stdoutText = "";
  try {
    execFileSync(process.execPath, [scriptPath, "--gate", "AB", "-"], {
      input: JSON.stringify(invalidLedger),
      encoding: "utf8",
    });
  } catch (execError) {
    exitCode = execError.status;
    stdoutText = execError.stdout;
  }
  assert.equal(exitCode, 1);
  assert.equal(JSON.parse(stdoutText).ok, false);

  const pendingOutput = execFileSync(process.execPath, [scriptPath, "--gate", "B", "--standalone", "--pending", "-"], {
    input: JSON.stringify(readEmbeddedJson("xu-design-review-loop/references/dispatch-and-ledger.md")),
    encoding: "utf8",
  });
  assert.equal(JSON.parse(pendingOutput).ok, true);
});

function makeFullDeliveryLedger() {
  const ledger = makeStandardLedger();
  ledger.versions.candidateBuild = "rc-20261201-01";
  ledger.versions.mergedRevision = "git:def5678";
  ledger.versions.releaseVersion = "v1.4.0";
  ledger.roles["fr-qa-auditor"] = makeRole({
    contextId: "ctx-qa-aud-1",
    runHandle: "run-qa-aud-1",
    resumeHandle: "res-qa-aud-1",
    readOnlyMode: "enforced",
  });
  ledger.roles["fr-qa-owner"] = {
    status: "completed",
    actorType: "external-human",
    verifiableIdentity: "qa-lead-001",
    responsibilities: ["qa"],
    contextId: "human-qa-lead",
    contextScope: "root-tree-01",
  };
  ledger.roles["fr-release-auditor"] = makeRole({
    contextId: "ctx-rel-aud-1",
    runHandle: "run-rel-aud-1",
    resumeHandle: "res-rel-aud-1",
    readOnlyMode: "enforced",
  });
  ledger.roles["fr-release-owner"] = {
    status: "completed",
    actorType: "external-human",
    verifiableIdentity: "release-owner-001",
    responsibilities: ["maintainer", "release", "product"],
    contextId: "human-rel-owner",
    contextScope: "root-tree-01",
  };
  ledger.qaAcceptance = {
    candidateBuild: "rc-20261201-01",
    codeSnapshot: "git:abc1234",
    qaSummary: { passed: 24, failed: 0, blocked: 0, notRun: 0 },
    specialChecks: [
      { type: "soak", required: false, status: "waived", evidence: "no long-running state change" },
      { type: "security", required: true, status: "passed", evidence: "authz matrix 12/12 passed" },
    ],
    residualRisks: [],
    qaPassed: true,
  };
  ledger.mergeLanding = {
    candidateBuild: "rc-20261201-01",
    codeSnapshot: "git:abc1234",
    diffVerified: true,
    diffEvidence: "reviewer confirmed exact snapshot match using xu-code-review-standards",
    mergedRevision: "git:def5678",
    integrationCheck: { passed: true, evidence: "mainline CI green" },
  };
  ledger.releaseLanding = {
    releaseVersion: "v1.4.0",
    mergedRevision: "git:def5678",
    deliveryMode: "merge-after-qa",
    rollbackReady: true,
    rollbackPlanEvidence: "verified rollback playbook and previous artifact hash",
    canaryEvidence: "canary 10% error rate 0% for 30m",
    rollbackTriggered: false,
    releaseAccepted: true,
    businessAccepted: true,
    closed: true,
    businessAcceptanceEvidence: "product acceptance record PRODUCT-1",
    businessAcceptanceSignatory: makeSignatory("release-owner-001", ["maintainer", "release", "product"]),
  };
  ledger.gates.D = {
    status: "confirmed",
    targetVersion: "rc-20261201-01",
    confirmedBy: "qa-lead-001",
    evidence: "qa-signoff-1",
    signatory: makeSignatory("qa-lead-001", ["qa"]),
  };
  ledger.gates.E = {
    status: "confirmed",
    targetVersion: "rc-20261201-01",
    confirmedBy: "release-owner-001",
    evidence: "merge-approval-1",
    mergeAuthorized: true,
    signatory: makeSignatory("release-owner-001", ["maintainer", "release", "product"]),
  };
  ledger.gates.F = {
    status: "confirmed",
    targetVersion: "v1.4.0",
    confirmedBy: "release-owner-001",
    evidence: "release-signoff-1",
    signatory: makeSignatory("release-owner-001", ["maintainer", "release", "product"]),
  };
  ledger.gates.D.decision = {
    candidateBuild: ledger.versions.candidateBuild,
    confirmedBy: ledger.gates.D.confirmedBy,
    evidence: ledger.gates.D.evidence,
    signatory: ledger.gates.D.signatory,
  };
  ledger.gates.E.decision = {
    candidateBuild: ledger.versions.candidateBuild,
    confirmedBy: ledger.gates.E.confirmedBy,
    evidence: ledger.gates.E.evidence,
    signatory: ledger.gates.E.signatory,
  };
  ledger.gates.F.decision = {
    releaseVersion: ledger.versions.releaseVersion,
    mergedRevision: ledger.versions.mergedRevision,
    confirmedBy: ledger.gates.F.confirmedBy,
    evidence: ledger.gates.F.evidence,
    signatory: ledger.gates.F.signatory,
  };
  ledger.releaseLanding.businessAcceptanceDecision = {
    releaseVersion: ledger.versions.releaseVersion,
    mergedRevision: ledger.versions.mergedRevision,
    businessAcceptedBy: ledger.releaseLanding.businessAcceptanceSignatory.verifiableIdentity,
    businessAcceptanceEvidence: ledger.releaseLanding.businessAcceptanceEvidence,
    signatory: ledger.releaseLanding.businessAcceptanceSignatory,
  };
  ledger.loops.qa = { validRounds: 1, maxRounds: 3, stagnationCount: 0, openBlockers: [] };
  ledger.loops.release = { validRounds: 1, maxRounds: 3, stagnationCount: 0, openBlockers: [] };
  return ledger;
}

test("全链路 standard 台账通过 D/E/F 门禁，支持独立短名角色与 pending 等待态", () => {
  const full = makeFullDeliveryLedger();
  for (const gate of ["D", "E", "F"]) {
    const res = validateLedger(full, { gate });
    assert.equal(res.ok, true, `gate ${gate} failed: ${JSON.stringify(res.errors)}`);
  }

  const pendingD = {
    meta: { schemaVersion: 1, standalone: true, taskId: "QA-01", updatedAt: "2026-12-01T16:00:00+08:00" },
    versions: { codeSnapshot: "git:abc1234", candidateBuild: "rc-1" },
    roles: {
      "qa-auditor": makeRole({ contextId: "ctx-qa-1", runHandle: "run-qa-1", readOnlyMode: "enforced" }),
    },
    qaAcceptance: {
      candidateBuild: "rc-1",
      codeSnapshot: "git:abc1234",
      qaSummary: { passed: 0, failed: 0, blocked: 0, notRun: 12 },
      specialChecks: [{ type: "soak", required: false, status: "waived", evidence: "stateless change" }],
      residualRisks: [],
      qaPassed: false,
    },
    gates: { D: { status: "pending", targetVersion: "rc-1", confirmedBy: null, evidence: null } },
  };
  assert.equal(validateLedger(pendingD, { gate: "D", standalone: true, requireConfirmed: false }).ok, true);

  const pendingDWithUnacceptedRisk = structuredClone(pendingD);
  pendingDWithUnacceptedRisk.qaAcceptance.residualRisks = ["R1: awaiting QA owner signoff"];
  assert.equal(validateLedger(pendingDWithUnacceptedRisk, { gate: "D", standalone: true, requireConfirmed: false }).ok, true);

  const pendingDPartialRisk = structuredClone(pendingDWithUnacceptedRisk);
  pendingDPartialRisk.qaAcceptance.riskAcceptedBy = "qa-lead-001";
  const pendingPartialRes = validateLedger(pendingDPartialRisk, { gate: "D", standalone: true, requireConfirmed: false });
  assert.equal(pendingPartialRes.ok, false);
  assert.ok(pendingPartialRes.errors.some((item) => item.code === "SIGNATORY_MISSING"));
  assert.ok(pendingPartialRes.errors.some((item) => item.code === "DECISION_MISSING"));

  const pendingE = {
    meta: { schemaVersion: 1, standalone: true, taskId: "REL-01", updatedAt: "2026-12-01T16:00:00+08:00" },
    versions: { codeSnapshot: "git:abc1234", candidateBuild: "rc-1" },
    roles: {
      "release-auditor": makeRole({ contextId: "ctx-rel-1", runHandle: "run-rel-1", readOnlyMode: "enforced" }),
    },
    mergeLanding: {
      candidateBuild: "rc-1",
      codeSnapshot: "git:abc1234",
      diffVerified: true,
      diffEvidence: "verified match",
    },
    gates: { E: { status: "pending", targetVersion: "rc-1", confirmedBy: null, evidence: null, mergeAuthorized: true } },
  };
  assert.equal(validateLedger(pendingE, { gate: "E", standalone: true, requireConfirmed: false }).ok, true);

  const pendingF = makeFullDeliveryLedger();
  pendingF.meta.standalone = true;
  pendingF.gates.F = { status: "pending", targetVersion: "v1.4.0", confirmedBy: null, evidence: null };
  pendingF.releaseLanding.releaseAccepted = false;
  pendingF.releaseLanding.businessAccepted = false;
  pendingF.releaseLanding.closed = false;
  delete pendingF.releaseLanding.canaryEvidence;
  delete pendingF.releaseLanding.businessAcceptanceEvidence;
  delete pendingF.releaseLanding.businessAcceptanceSignatory;
  delete pendingF.releaseLanding.businessAcceptanceDecision;
  assert.equal(validateLedger(pendingF, { gate: "F", standalone: true, requireConfirmed: false }).ok, true);

  delete pendingF.gates.E;
  const pendingWithoutE = validateLedger(pendingF, { gate: "F", standalone: true, requireConfirmed: false });
  assert.equal(pendingWithoutE.ok, false);
  assert.ok(pendingWithoutE.errors.some((item) => item.code === "GATE_MISSING" && item.path === "gates.E"));
});

test("门禁 D 拦截 Agent 代签 QA、未通过必跑专项、未授权剩余风险与 QA 回流来源校验", () => {
  const agentAsQa = makeFullDeliveryLedger();
  agentAsQa.roles["fr-qa-owner"] = makeRole({
    contextId: "ctx-fake-qa",
    runHandle: "run-fake-qa",
    verifiableIdentity: "qa-lead-001",
  });
  const fakeQaRes = validateLedger(agentAsQa, { gate: "D" });
  assert.equal(fakeQaRes.ok, false);
  assert.ok(fakeQaRes.errors.some((item) => item.code === "EXTERNAL_HUMAN_REQUIRED"));

  const missingSpecial = makeFullDeliveryLedger();
  missingSpecial.qaAcceptance.specialChecks[1].status = "not-run";
  const specialRes = validateLedger(missingSpecial, { gate: "D" });
  assert.equal(specialRes.ok, false);
  assert.ok(specialRes.errors.some((item) => item.code === "QA_SPECIAL_CHECK_INCOMPLETE"));

  const unacceptedRisk = makeFullDeliveryLedger();
  unacceptedRisk.qaAcceptance.residualRisks = ["minor log delay under peak load"];
  const riskRes = validateLedger(unacceptedRisk, { gate: "D" });
  assert.equal(riskRes.ok, false);
  assert.ok(riskRes.errors.some((item) => item.code === "QA_RESIDUAL_RISK_UNACCEPTED"));
  assert.ok(riskRes.errors.some((item) => item.code === "SIGNATORY_MISSING"));
  assert.ok(riskRes.errors.some((item) => item.code === "QA_RISK_ACCEPTANCE_EVIDENCE_MISSING"));
  unacceptedRisk.qaAcceptance.riskAcceptedBy = "qa-lead-001";
  unacceptedRisk.qaAcceptance.riskAcceptanceEvidence = "QA owner accepted risk QA-RISK-01 for rc-20261201-01";
  unacceptedRisk.qaAcceptance.riskAcceptanceSignatory = makeSignatory("qa-lead-001", ["qa", "risk"]);
  unacceptedRisk.qaAcceptance.riskAcceptanceDecision = {
    candidateBuild: unacceptedRisk.versions.candidateBuild,
    residualRisks: [...unacceptedRisk.qaAcceptance.residualRisks],
    riskAcceptedBy: unacceptedRisk.qaAcceptance.riskAcceptedBy,
    riskAcceptanceEvidence: unacceptedRisk.qaAcceptance.riskAcceptanceEvidence,
    signatory: unacceptedRisk.qaAcceptance.riskAcceptanceSignatory,
  };
  unacceptedRisk.roles["fr-qa-owner"].responsibilities = ["qa", "risk"];
  const acceptedRisk = validateLedger(unacceptedRisk, { gate: "D" });
  assert.equal(acceptedRisk.ok, true, JSON.stringify(acceptedRisk.errors));

  const appendedRisk = structuredClone(unacceptedRisk);
  appendedRisk.qaAcceptance.residualRisks.push("new unaccepted memory spike");
  const appendedRiskRes = validateLedger(appendedRisk, { gate: "D" });
  assert.equal(appendedRiskRes.ok, false);
  assert.ok(appendedRiskRes.errors.some((item) =>
    item.code === "DECISION_MISMATCH" && item.path === "qaAcceptance.riskAcceptanceDecision.residualRisks"
  ));
  appendedRisk.qaAcceptance.riskAcceptanceDecision.residualRisks = [...appendedRisk.qaAcceptance.residualRisks];
  assert.equal(validateLedger(appendedRisk, { gate: "D" }).ok, true);

  const clearedRisksWithStaleDecision = structuredClone(unacceptedRisk);
  clearedRisksWithStaleDecision.qaAcceptance.residualRisks = [];
  const clearedRes = validateLedger(clearedRisksWithStaleDecision, { gate: "D" });
  assert.equal(clearedRes.ok, false);
  assert.ok(clearedRes.errors.some((item) =>
    item.code === "QA_STALE_RISK_ACCEPTANCE" && item.path === "qaAcceptance.riskAcceptanceDecision"
  ));

  const omittedRisksWithStaleDecision = structuredClone(unacceptedRisk);
  delete omittedRisksWithStaleDecision.qaAcceptance.residualRisks;
  const omittedRes = validateLedger(omittedRisksWithStaleDecision, { gate: "D" });
  assert.equal(omittedRes.ok, false);
  assert.ok(omittedRes.errors.some((item) =>
    item.code === "QA_STALE_RISK_ACCEPTANCE" && item.path === "qaAcceptance.riskAcceptanceDecision"
  ));

  unacceptedRisk.qaAcceptance.riskAcceptedBy = "qa-auditor-001";
  const impersonatedRisk = validateLedger(unacceptedRisk, { gate: "D" });
  assert.equal(impersonatedRisk.ok, false);
  assert.ok(impersonatedRisk.errors.some((item) => item.code === "SIGNATORY_IDENTITY_MISMATCH"));

  const qaDefectReturn = makeFullDeliveryLedger();
  qaDefectReturn.loops.defectReturn = {
    cycles: 1,
    maxCycles: 2,
    pendingReturn: false,
    history: [
      {
        cycle: 1,
        source: "qa",
        status: "completed",
        fullRoundCompleted: true,
        failedCaseIds: ["QA-E2E-03"],
        codeReviewRounds: 2,
        affectedScope: ["api/report"],
        reviewerVerifiedScope: true,
        retestSnapshot: "git:abc1234",
        retestBuildOrDevice: "build-20261124-01",
      },
    ],
  };
  assert.equal(validateLedger(qaDefectReturn, { gate: "D" }).ok, true);

  qaDefectReturn.loops.defectReturn.history[0].source = "unknown";
  const badSourceRes = validateLedger(qaDefectReturn, { gate: "D" });
  assert.equal(badSourceRes.ok, false);
  assert.ok(badSourceRes.errors.some((item) => item.code === "DEFECT_HISTORY_SOURCE_INVALID"));
});

test("门禁 E 与 F 拦截差异漂移、缺合入授权、回退冲突及未业务验收关闭", () => {
  const unverifiedDiff = makeFullDeliveryLedger();
  unverifiedDiff.mergeLanding.diffVerified = false;
  const diffRes = validateLedger(unverifiedDiff, { gate: "E" });
  assert.equal(diffRes.ok, false);
  assert.ok(diffRes.errors.some((item) => item.code === "MERGE_DIFF_UNVERIFIED"));

  const noMergeAuth = makeFullDeliveryLedger();
  noMergeAuth.gates.E.mergeAuthorized = false;
  const authRes = validateLedger(noMergeAuth, { gate: "E" });
  assert.equal(authRes.ok, false);
  assert.ok(authRes.errors.some((item) => item.code === "MERGE_AUTH_MISSING"));

  const rollbackConflict = makeFullDeliveryLedger();
  rollbackConflict.releaseLanding.rollbackTriggered = true;
  const rbRes = validateLedger(rollbackConflict, { gate: "F" });
  assert.equal(rbRes.ok, false);
  assert.ok(rbRes.errors.some((item) => item.code === "RELEASE_ROLLBACK_CONFLICT"));
  assert.ok(rbRes.errors.some((item) => item.code === "RELEASE_ROLLBACK_TRIGGERED"));

  const closedWithoutBiz = makeFullDeliveryLedger();
  closedWithoutBiz.releaseLanding.businessAccepted = false;
  closedWithoutBiz.releaseLanding.closed = true;
  const bizRes = validateLedger(closedWithoutBiz, { gate: "F" });
  assert.equal(bizRes.ok, false);
  assert.ok(bizRes.errors.some((item) => item.code === "RELEASE_CLOSED_WITHOUT_BIZ_ACCEPTANCE"));

  const acceptedNotClosed = makeFullDeliveryLedger();
  acceptedNotClosed.releaseLanding.businessAccepted = false;
  acceptedNotClosed.releaseLanding.closed = false;
  acceptedNotClosed.roles["fr-release-owner"].responsibilities = ["maintainer", "release"];
  acceptedNotClosed.gates.E.signatory.responsibilities = ["maintainer", "release"];
  acceptedNotClosed.gates.F.signatory.responsibilities = ["maintainer", "release"];
  delete acceptedNotClosed.releaseLanding.businessAcceptanceEvidence;
  delete acceptedNotClosed.releaseLanding.businessAcceptanceSignatory;
  delete acceptedNotClosed.releaseLanding.businessAcceptanceDecision;
  assert.equal(validateLedger(acceptedNotClosed, { gate: "F" }).ok, true);

  const bizAcceptedWithoutProof = structuredClone(acceptedNotClosed);
  bizAcceptedWithoutProof.releaseLanding.businessAccepted = true;
  const bizAcceptedRes = validateLedger(bizAcceptedWithoutProof, { gate: "F" });
  assert.equal(bizAcceptedRes.ok, false);
  assert.ok(bizAcceptedRes.errors.some((item) => item.code === "BUSINESS_ACCEPTANCE_EVIDENCE_MISSING"));
  assert.ok(bizAcceptedRes.errors.some((item) => item.code === "SIGNATORY_MISSING"));
  assert.ok(bizAcceptedRes.errors.some((item) => item.code === "DECISION_MISSING"));

  const staleBizConfirmed = structuredClone(acceptedNotClosed);
  staleBizConfirmed.releaseLanding.businessAcceptanceDecision = { releaseVersion: "v1.4.0" };
  const staleBizConfirmedRes = validateLedger(staleBizConfirmed, { gate: "F" });
  assert.equal(staleBizConfirmedRes.ok, false);
  assert.ok(staleBizConfirmedRes.errors.some((item) =>
    item.code === "RELEASE_STALE_BUSINESS_ACCEPTANCE" && item.path === "releaseLanding.businessAcceptanceDecision"
  ));
});

test("standalone F 必须先有 confirmed E 与已合入基线，完整 E→F 可使用短名角色", () => {
  const standalone = makeFullDeliveryLedger();
  standalone.meta.standalone = true;
  for (const localId of ["qa-auditor", "qa-owner", "release-auditor", "release-owner"]) {
    standalone.roles[localId] = standalone.roles[`fr-${localId}`];
    delete standalone.roles[`fr-${localId}`];
  }
  standalone.releaseLanding.businessAccepted = false;
  standalone.releaseLanding.closed = false;
  standalone.roles["release-owner"].responsibilities = ["maintainer", "release"];
  standalone.gates.E.signatory.responsibilities = ["maintainer", "release"];
  standalone.gates.F.signatory.responsibilities = ["maintainer", "release"];
  delete standalone.releaseLanding.businessAcceptanceEvidence;
  delete standalone.releaseLanding.businessAcceptanceSignatory;
  delete standalone.releaseLanding.businessAcceptanceDecision;
  assert.equal(
    validateLedger(standalone, { gate: "F", standalone: true }).ok,
    true,
    JSON.stringify(validateLedger(standalone, { gate: "F", standalone: true }).errors)
  );

  const noMergeChain = structuredClone(standalone);
  delete noMergeChain.versions.mergedRevision;
  delete noMergeChain.mergeLanding;
  delete noMergeChain.gates.E;
  const result = validateLedger(noMergeChain, { gate: "F", standalone: true });
  assert.equal(result.ok, false);
  const missingRevision = structuredClone(standalone);
  delete missingRevision.versions.mergedRevision;
  const revisionResult = validateLedger(missingRevision, { gate: "F", standalone: true });
  assert.equal(revisionResult.ok, false);
  assert.ok(revisionResult.errors.some((item) => item.code === "VERSION_MERGED_REVISION_MISSING"));
  assert.ok(result.errors.some((item) => item.code === "MERGE_LANDING_MISSING"));
  assert.ok(result.errors.some((item) => item.code === "GATE_MISSING" && item.path === "gates.E"));
});

test("D/E/F confirmedBy 必须绑定当前负责人身份，关闭还需 product 职责", () => {
  for (const [gate, roleId] of [["D", "fr-qa-owner"], ["E", "fr-release-owner"], ["F", "fr-release-owner"]]) {
    const wrongSigner = makeFullDeliveryLedger();
    wrongSigner.gates[gate].confirmedBy = "some-other-human";
    wrongSigner.gates[gate].signatory.verifiableIdentity = "some-other-human";
    const result = validateLedger(wrongSigner, { gate });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((item) => item.code === "SIGNATORY_NOT_IN_OWNER_CHAIN"));

    const missingIdentity = makeFullDeliveryLedger();
    delete missingIdentity.roles[roleId].verifiableIdentity;
    const identityResult = validateLedger(missingIdentity, { gate });
    assert.equal(identityResult.ok, false);
    assert.ok(identityResult.errors.some((item) => item.code === "ROLE_VERIFIABLE_IDENTITY_MISSING"));
  }

  const noMaintainer = makeFullDeliveryLedger();
  noMaintainer.roles["fr-release-owner"].responsibilities = ["release", "product"];
  const maintainerResult = validateLedger(noMaintainer, { gate: "E" });
  assert.equal(maintainerResult.ok, false);
  assert.ok(maintainerResult.errors.some((item) => item.code === "SIGNATORY_NOT_IN_OWNER_CHAIN"));

  const noRelease = makeFullDeliveryLedger();
  noRelease.roles["fr-release-owner"].responsibilities = ["maintainer", "product"];
  const releaseResult = validateLedger(noRelease, { gate: "F" });
  assert.equal(releaseResult.ok, false);
  assert.ok(releaseResult.errors.some((item) => item.code === "SIGNATORY_NOT_IN_OWNER_CHAIN"));

  const noProduct = makeFullDeliveryLedger();
  noProduct.roles["fr-release-owner"].responsibilities = ["maintainer", "release"];
  noProduct.gates.E.signatory.responsibilities = ["maintainer", "release"];
  noProduct.gates.F.signatory.responsibilities = ["maintainer", "release"];
  noProduct.releaseLanding.businessAcceptanceSignatory.responsibilities = ["maintainer", "release"];
  const productResult = validateLedger(noProduct, { gate: "F" });
  assert.equal(productResult.ok, false);
  assert.ok(productResult.errors.some((item) => item.code === "ROLE_RESPONSIBILITY_MISSING"));
});

test("发布责任人交接后保留甲签 E、当前乙签 F，拒绝倒签与历史身份越权", () => {
  const handedOff = makeFullDeliveryLedger();
  handedOff.roles["fr-release-owner"] = {
    status: "completed",
    actorType: "external-human",
    verifiableIdentity: "release-owner-002",
    responsibilities: ["release", "product"],
    contextId: "human-rel-owner-2",
    contextScope: "root-tree-01",
    handoffs: [{
      reason: "maintainer handed release responsibility to release lead",
      evidence: "release-handoff-approval-1",
      fromContextId: "human-rel-owner",
      toContextId: "human-rel-owner-2",
      from: {
        actorType: "external-human",
        verifiableIdentity: "release-owner-001",
        responsibilities: ["maintainer"],
      },
      to: {
        actorType: "external-human",
        verifiableIdentity: "release-owner-002",
        responsibilities: ["release", "product"],
      },
    }],
  };
  handedOff.gates.E.confirmedBy = "release-owner-001";
  handedOff.gates.E.signatory = makeSignatory("release-owner-001", ["maintainer"]);
  handedOff.gates.F.confirmedBy = "release-owner-002";
  handedOff.gates.F.signatory = makeSignatory("release-owner-002", ["release", "product"]);
  handedOff.releaseLanding.businessAcceptanceSignatory = makeSignatory("release-owner-002", ["release", "product"]);
  handedOff.gates.E.decision = { candidateBuild: handedOff.versions.candidateBuild, confirmedBy: "release-owner-001", evidence: handedOff.gates.E.evidence, signatory: handedOff.gates.E.signatory };
  handedOff.gates.F.decision = { releaseVersion: handedOff.versions.releaseVersion, mergedRevision: handedOff.versions.mergedRevision, confirmedBy: "release-owner-002", evidence: handedOff.gates.F.evidence, signatory: handedOff.gates.F.signatory };
  handedOff.releaseLanding.businessAcceptanceDecision = { releaseVersion: handedOff.versions.releaseVersion, mergedRevision: handedOff.versions.mergedRevision, businessAcceptedBy: "release-owner-002", businessAcceptanceEvidence: handedOff.releaseLanding.businessAcceptanceEvidence, signatory: handedOff.releaseLanding.businessAcceptanceSignatory };
  const validResult = validateLedger(handedOff, { gate: "F" });
  assert.equal(validResult.ok, true, JSON.stringify(validResult.errors));

  const backdatedE = structuredClone(handedOff);
  backdatedE.gates.E.confirmedBy = "release-owner-002";
  backdatedE.gates.E.signatory = makeSignatory("release-owner-002", ["release", "product"]);
  const backdatedResult = validateLedger(backdatedE, { gate: "F" });
  assert.equal(backdatedResult.ok, false);
  assert.ok(backdatedResult.errors.some((item) => item.code === "ROLE_RESPONSIBILITY_MISSING"));

  const formerOwnerSignsF = structuredClone(handedOff);
  formerOwnerSignsF.roles["fr-release-owner"].handoffs[0].from.responsibilities = ["maintainer", "release"];
  formerOwnerSignsF.gates.F.confirmedBy = "release-owner-001";
  formerOwnerSignsF.gates.F.signatory = makeSignatory("release-owner-001", ["maintainer", "release"]);
  const formerOwnerResult = validateLedger(formerOwnerSignsF, { gate: "F" });
  assert.equal(formerOwnerResult.ok, false);
  assert.ok(formerOwnerResult.errors.some((item) =>
    item.code === "GATE_CONFIRMED_BY_MISMATCH" && item.path === "gates.F.confirmedBy"
  ));

  const brokenChain = structuredClone(handedOff);
  brokenChain.roles["fr-release-owner"].verifiableIdentity = "release-owner-003";
  const brokenResult = validateLedger(brokenChain, { gate: "F" });
  assert.equal(brokenResult.ok, false);
  assert.ok(brokenResult.errors.some((item) => item.code === "ROLE_HANDOFF_IDENTITY_MISMATCH"));
});

test("QA 责任人交接后 D 与剩余风险绑定当时 QA 主体，新负责人不能倒签", () => {
  const handedOff = makeFullDeliveryLedger();
  handedOff.roles["fr-qa-owner"] = {
    status: "completed",
    actorType: "external-human",
    verifiableIdentity: "qa-lead-002",
    responsibilities: ["qa"],
    contextId: "human-qa-lead-2",
    contextScope: "root-tree-01",
    handoffs: [{
      reason: "QA owner handoff after candidate acceptance",
      evidence: "qa-handoff-approval-1",
      fromContextId: "human-qa-lead",
      toContextId: "human-qa-lead-2",
      from: {
        actorType: "external-human",
        verifiableIdentity: "qa-lead-001",
        responsibilities: ["qa", "risk"],
      },
      to: {
        actorType: "external-human",
        verifiableIdentity: "qa-lead-002",
        responsibilities: ["qa"],
      },
    }],
  };
  handedOff.qaAcceptance.residualRisks = ["minor log delay under peak load"];
  handedOff.qaAcceptance.riskAcceptedBy = "qa-lead-001";
  handedOff.qaAcceptance.riskAcceptanceEvidence = "QA-RISK-01 accepted by original QA owner";
  handedOff.qaAcceptance.riskAcceptanceSignatory = makeSignatory("qa-lead-001", ["qa", "risk"]);
  handedOff.gates.D.signatory = makeSignatory("qa-lead-001", ["qa", "risk"]);
  handedOff.gates.D.decision = { candidateBuild: handedOff.versions.candidateBuild, confirmedBy: "qa-lead-001", evidence: handedOff.gates.D.evidence, signatory: handedOff.gates.D.signatory };
  handedOff.qaAcceptance.riskAcceptanceDecision = { candidateBuild: handedOff.versions.candidateBuild, residualRisks: [...handedOff.qaAcceptance.residualRisks], riskAcceptedBy: "qa-lead-001", riskAcceptanceEvidence: handedOff.qaAcceptance.riskAcceptanceEvidence, signatory: handedOff.qaAcceptance.riskAcceptanceSignatory };
  const validResult = validateLedger(handedOff, { gate: "D" });
  assert.equal(validResult.ok, true, JSON.stringify(validResult.errors));

  const backdatedD = structuredClone(handedOff);
  backdatedD.gates.D.confirmedBy = "qa-lead-002";
  const backdatedResult = validateLedger(backdatedD, { gate: "D" });
  assert.equal(backdatedResult.ok, false);
  assert.ok(backdatedResult.errors.some((item) => item.code === "SIGNATORY_IDENTITY_MISMATCH"));

  const removedHistory = structuredClone(handedOff);
  removedHistory.roles["fr-qa-owner"].handoffs = [];
  const removedHistoryResult = validateLedger(removedHistory, { gate: "D" });
  assert.equal(removedHistoryResult.ok, false);
  assert.ok(removedHistoryResult.errors.some((item) => item.code === "SIGNATORY_NOT_IN_OWNER_CHAIN"));

  const newOwnerAcceptsOldRisk = structuredClone(handedOff);
  newOwnerAcceptsOldRisk.qaAcceptance.riskAcceptedBy = "qa-lead-002";
  newOwnerAcceptsOldRisk.qaAcceptance.riskAcceptanceSignatory = makeSignatory("qa-lead-002", ["qa"]);
  const riskResult = validateLedger(newOwnerAcceptsOldRisk, { gate: "D" });
  assert.equal(riskResult.ok, false);
  assert.ok(riskResult.errors.some((item) => item.code === "ROLE_RESPONSIBILITY_MISSING"));

  const backdatedEWithMaintainer = makeFullDeliveryLedger();
  backdatedEWithMaintainer.roles["fr-release-owner"] = structuredClone(handedOff.roles["fr-qa-owner"]);
  backdatedEWithMaintainer.roles["fr-release-owner"].contextId = "human-rel-owner-2";
  backdatedEWithMaintainer.roles["fr-release-owner"].handoffs[0].fromContextId = "human-rel-owner";
  backdatedEWithMaintainer.roles["fr-release-owner"].handoffs[0].toContextId = "human-rel-owner-2";
  backdatedEWithMaintainer.roles["fr-release-owner"].verifiableIdentity = "release-owner-002";
  backdatedEWithMaintainer.roles["fr-release-owner"].responsibilities = ["maintainer", "release", "product"];
  backdatedEWithMaintainer.roles["fr-release-owner"].handoffs[0].from = {
    actorType: "external-human",
    verifiableIdentity: "release-owner-001",
    responsibilities: ["maintainer"],
  };
  backdatedEWithMaintainer.roles["fr-release-owner"].handoffs[0].to = {
    actorType: "external-human",
    verifiableIdentity: "release-owner-002",
    responsibilities: ["maintainer", "release", "product"],
  };
  backdatedEWithMaintainer.gates.E.confirmedBy = "release-owner-002";
  backdatedEWithMaintainer.gates.E.signatory = makeSignatory("release-owner-001", ["maintainer"]);
  backdatedEWithMaintainer.gates.F.confirmedBy = "release-owner-002";
  backdatedEWithMaintainer.gates.F.signatory = makeSignatory("release-owner-002", ["maintainer", "release", "product"]);
  backdatedEWithMaintainer.releaseLanding.businessAcceptanceSignatory = makeSignatory("release-owner-002", ["maintainer", "release", "product"]);
  backdatedEWithMaintainer.gates.F.decision = { releaseVersion: backdatedEWithMaintainer.versions.releaseVersion, mergedRevision: backdatedEWithMaintainer.versions.mergedRevision, confirmedBy: "release-owner-002", evidence: backdatedEWithMaintainer.gates.F.evidence, signatory: backdatedEWithMaintainer.gates.F.signatory };
  backdatedEWithMaintainer.releaseLanding.businessAcceptanceDecision = { releaseVersion: backdatedEWithMaintainer.versions.releaseVersion, mergedRevision: backdatedEWithMaintainer.versions.mergedRevision, businessAcceptedBy: "release-owner-002", businessAcceptanceEvidence: backdatedEWithMaintainer.releaseLanding.businessAcceptanceEvidence, signatory: backdatedEWithMaintainer.releaseLanding.businessAcceptanceSignatory };
  const maintainerBackdateResult = validateLedger(backdatedEWithMaintainer, { gate: "F" });
  assert.equal(maintainerBackdateResult.ok, false);
  assert.ok(maintainerBackdateResult.errors.some((item) => item.code === "SIGNATORY_IDENTITY_MISMATCH"));
});

test("负责人职责与交接身份快照的类型和枚举错误被拒绝", () => {
  for (const responsibilities of ["maintainer", ["maintainer", "unknown"], [null]]) {
    const invalid = makeFullDeliveryLedger();
    invalid.roles["fr-release-owner"].responsibilities = responsibilities;
    const result = validateLedger(invalid, { gate: "F" });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((item) => item.code === "ROLE_RESPONSIBILITIES_INVALID"));
  }

  const invalidQa = makeFullDeliveryLedger();
  invalidQa.roles["fr-qa-owner"].responsibilities = ["maintainer"];
  const qaResult = validateLedger(invalidQa, { gate: "D" });
  assert.equal(qaResult.ok, false);
  assert.ok(qaResult.errors.some((item) => item.code === "ROLE_RESPONSIBILITIES_INVALID"));

  const invalidHandoff = makeFullDeliveryLedger();
  invalidHandoff.roles["fr-release-owner"].handoffs = [{
    reason: "invalid handoff",
    evidence: "handoff-evidence",
    from: { actorType: "agent", verifiableIdentity: "release-owner-001", responsibilities: ["maintainer"] },
    to: { actorType: "external-human", verifiableIdentity: "release-owner-001", responsibilities: "release" },
  }];
  const handoffResult = validateLedger(invalidHandoff, { gate: "F" });
  assert.equal(handoffResult.ok, false);
  assert.ok(handoffResult.errors.some((item) => item.code === "EXTERNAL_HUMAN_REQUIRED"));
  assert.ok(handoffResult.errors.some((item) => item.code === "ROLE_RESPONSIBILITIES_INVALID"));
});

test("签核快照固定时点：多段 QA 交接保留甲签核，全部交接后允许丙新验收", () => {
  const handedOff = makeFullDeliveryLedger();
  const first = makeSignatory("qa-lead-001", ["qa", "risk"]);
  const second = makeSignatory("qa-lead-002", ["qa", "risk"]);
  const third = makeSignatory("qa-lead-003", ["qa", "risk"]);
  handedOff.roles["fr-qa-owner"] = {
    status: "completed",
    ...third,
    contextId: "human-qa-lead-3",
    contextScope: "root-tree-01",
    handoffs: [
      { reason: "first QA handoff", evidence: "qa-handoff-1", from: first, to: second },
      { reason: "second QA handoff", evidence: "qa-handoff-2", from: second, to: third },
    ],
  };
  handedOff.qaAcceptance.residualRisks = ["accepted residual risk"];
  handedOff.qaAcceptance.riskAcceptedBy = "qa-lead-001";
  handedOff.qaAcceptance.riskAcceptanceEvidence = "risk acceptance by first owner";
  handedOff.qaAcceptance.riskAcceptanceSignatory = first;
  handedOff.qaAcceptance.riskAcceptanceDecision = { candidateBuild: handedOff.versions.candidateBuild, residualRisks: [...handedOff.qaAcceptance.residualRisks], riskAcceptedBy: "qa-lead-001", riskAcceptanceEvidence: handedOff.qaAcceptance.riskAcceptanceEvidence, signatory: first };
  handedOff.gates.D.signatory = first;
  handedOff.gates.D.decision = { candidateBuild: handedOff.versions.candidateBuild, confirmedBy: "qa-lead-001", evidence: handedOff.gates.D.evidence, signatory: first };
  const originalResult = validateLedger(handedOff, { gate: "D" });
  assert.equal(originalResult.ok, true, JSON.stringify(originalResult.errors));

  const impersonated = structuredClone(handedOff);
  impersonated.gates.D.confirmedBy = "qa-lead-002";
  const impersonatedResult = validateLedger(impersonated, { gate: "D" });
  assert.equal(impersonatedResult.ok, false);
  assert.ok(impersonatedResult.errors.some((item) => item.code === "SIGNATORY_IDENTITY_MISMATCH"));

  const acceptedAfterHandoffs = structuredClone(handedOff);
  acceptedAfterHandoffs.gates.D.confirmedBy = "qa-lead-003";
  acceptedAfterHandoffs.gates.D.signatory = third;
  acceptedAfterHandoffs.gates.D.evidence = "new acceptance by third owner";
  acceptedAfterHandoffs.qaAcceptance.riskAcceptedBy = "qa-lead-003";
  acceptedAfterHandoffs.qaAcceptance.riskAcceptanceSignatory = third;
  acceptedAfterHandoffs.qaAcceptance.riskAcceptanceEvidence = "new risk acceptance by third owner";
  acceptedAfterHandoffs.gates.D.decision = { candidateBuild: acceptedAfterHandoffs.versions.candidateBuild, confirmedBy: "qa-lead-003", evidence: acceptedAfterHandoffs.gates.D.evidence, signatory: third };
  acceptedAfterHandoffs.qaAcceptance.riskAcceptanceDecision = { candidateBuild: acceptedAfterHandoffs.versions.candidateBuild, residualRisks: [...acceptedAfterHandoffs.qaAcceptance.residualRisks], riskAcceptedBy: "qa-lead-003", riskAcceptanceEvidence: acceptedAfterHandoffs.qaAcceptance.riskAcceptanceEvidence, signatory: third };
  const currentResult = validateLedger(acceptedAfterHandoffs, { gate: "D" });
  assert.equal(currentResult.ok, true, JSON.stringify(currentResult.errors));

  const forged = structuredClone(handedOff);
  forged.gates.D.confirmedBy = "qa-lead-002";
  forged.gates.D.signatory = makeSignatory("qa-lead-002", ["qa", "unknown"]);
  const forgedResult = validateLedger(forged, { gate: "D" });
  assert.equal(forgedResult.ok, false);
  assert.ok(forgedResult.errors.some((item) => item.code === "ROLE_RESPONSIBILITIES_INVALID"));

  const exceededScope = structuredClone(handedOff);
  exceededScope.gates.E.signatory = makeSignatory("release-owner-001", ["maintainer"]);
  exceededScope.qaAcceptance.riskAcceptedBy = "qa-lead-001";
  exceededScope.qaAcceptance.riskAcceptanceSignatory = makeSignatory("qa-lead-001", ["risk"]);
  delete exceededScope.qaAcceptance.riskAcceptanceSignatory.responsibilities;
  exceededScope.qaAcceptance.riskAcceptanceSignatory.responsibilities = ["qa", "risk", "unknown"];
  const exceededResult = validateLedger(exceededScope, { gate: "D" });
  assert.equal(exceededResult.ok, false);
  assert.ok(exceededResult.errors.some((item) => item.code === "ROLE_RESPONSIBILITIES_INVALID"));
});

test("身份交接链不能被旧式 handoff 绕过，当前职责须与链尾一致且畸形记录不抛异常", () => {
  const valid = makeFullDeliveryLedger();
  const first = makeSignatory("release-owner-001", ["maintainer"]);
  const second = makeSignatory("release-owner-002", ["release", "product"]);
  valid.roles["fr-release-owner"] = {
    status: "completed",
    ...second,
    contextId: "human-rel-owner-2",
    contextScope: "root-tree-01",
    handoffs: [
      { reason: "identity handoff", evidence: "handoff-1", from: first, to: second },
      { reason: "legacy note" },
    ],
  };
  valid.gates.E.signatory = first;
  valid.gates.F.confirmedBy = "release-owner-002";
  valid.gates.F.signatory = second;
  valid.releaseLanding.businessAcceptanceSignatory = second;
  valid.gates.E.decision = { candidateBuild: valid.versions.candidateBuild, confirmedBy: valid.gates.E.confirmedBy, evidence: valid.gates.E.evidence, signatory: first };
  valid.gates.F.decision = { releaseVersion: valid.versions.releaseVersion, mergedRevision: valid.versions.mergedRevision, confirmedBy: "release-owner-002", evidence: valid.gates.F.evidence, signatory: second };
  valid.releaseLanding.businessAcceptanceDecision = { releaseVersion: valid.versions.releaseVersion, mergedRevision: valid.versions.mergedRevision, businessAcceptedBy: "release-owner-002", businessAcceptanceEvidence: valid.releaseLanding.businessAcceptanceEvidence, signatory: second };
  assert.equal(validateLedger(valid, { gate: "F" }).ok, true);

  const discontinuous = structuredClone(valid);
  discontinuous.roles["fr-release-owner"].handoffs.push({
    reason: "discontinuous identity handoff",
    evidence: "handoff-2",
    from: makeSignatory("release-owner-009", ["release", "product"]),
    to: second,
  });
  const discontinuousResult = validateLedger(discontinuous, { gate: "F" });
  assert.equal(discontinuousResult.ok, false);
  assert.ok(discontinuousResult.errors.some((item) => item.code === "ROLE_HANDOFF_IDENTITY_MISMATCH"));

  const inconsistent = structuredClone(valid);
  inconsistent.roles["fr-release-owner"].responsibilities = ["release"];
  const inconsistentResult = validateLedger(inconsistent, { gate: "F" });
  assert.equal(inconsistentResult.ok, false);
  assert.ok(inconsistentResult.errors.some((item) => item.code === "ROLE_HANDOFF_RESPONSIBILITIES_MISMATCH"));

  for (const handoffs of [{}, [null], null]) {
    const malformed = makeFullDeliveryLedger();
    malformed.roles["fr-release-owner"].handoffs = handoffs;
    assert.doesNotThrow(() => {
      const result = validateLedger(malformed, { gate: "F" });
      assert.equal(result.ok, false);
    });
  }
});

test("F 只认当前发布主体，发布后产品交接可用独立证据关闭", () => {
  const maintainer = makeSignatory("release-owner-001", ["maintainer", "release"]);
  const releaser = makeSignatory("release-owner-002", ["release"]);
  const product = makeSignatory("release-owner-003", ["product"]);
  const ledger = makeFullDeliveryLedger();
  ledger.roles["fr-release-owner"] = {
    status: "completed",
    ...product,
    contextId: "human-rel-owner-3",
    contextScope: "root-tree-01",
    handoffs: [
      { reason: "maintainer to release lead", evidence: "handoff-1", from: maintainer, to: releaser },
      { reason: "release lead to product owner", evidence: "handoff-2", from: releaser, to: product },
    ],
  };
  ledger.gates.E.signatory = maintainer;
  ledger.gates.F.confirmedBy = "release-owner-002";
  ledger.gates.F.signatory = releaser;
  ledger.releaseLanding.businessAcceptanceSignatory = product;
  ledger.releaseLanding.businessAcceptanceEvidence = "independent product acceptance";
  ledger.gates.E.decision = { candidateBuild: ledger.versions.candidateBuild, confirmedBy: ledger.gates.E.confirmedBy, evidence: ledger.gates.E.evidence, signatory: maintainer };
  ledger.gates.F.decision = { releaseVersion: ledger.versions.releaseVersion, mergedRevision: ledger.versions.mergedRevision, confirmedBy: "release-owner-002", evidence: ledger.gates.F.evidence, signatory: releaser };
  ledger.releaseLanding.businessAcceptanceDecision = { releaseVersion: ledger.versions.releaseVersion, mergedRevision: ledger.versions.mergedRevision, businessAcceptedBy: "release-owner-003", businessAcceptanceEvidence: ledger.releaseLanding.businessAcceptanceEvidence, signatory: product };
  const validResult = validateLedger(ledger, { gate: "F" });
  assert.equal(validResult.ok, true, JSON.stringify(validResult.errors));

  const historicalReleaseSigner = structuredClone(ledger);
  historicalReleaseSigner.gates.F.confirmedBy = "release-owner-001";
  historicalReleaseSigner.gates.F.signatory = maintainer;
  const historicalResult = validateLedger(historicalReleaseSigner, { gate: "F" });
  assert.equal(historicalResult.ok, false);
  assert.ok(historicalResult.errors.some((item) => item.code === "GATE_CONFIRMED_BY_MISMATCH"));

  const noProductEvidence = structuredClone(ledger);
  noProductEvidence.releaseLanding.businessAcceptanceEvidence = "";
  const evidenceResult = validateLedger(noProductEvidence, { gate: "F" });
  assert.equal(evidenceResult.ok, false);
  assert.ok(evidenceResult.errors.some((item) => item.code === "BUSINESS_ACCEPTANCE_EVIDENCE_MISSING"));

  const nonProductTrailing = structuredClone(ledger);
  const extraMaintainer = makeSignatory("release-owner-004", ["maintainer"]);
  nonProductTrailing.roles["fr-release-owner"] = {
    status: "completed",
    ...extraMaintainer,
    contextId: "human-rel-owner-4",
    contextScope: "root-tree-01",
    handoffs: [
      { reason: "maintainer to release lead", evidence: "handoff-1", from: maintainer, to: releaser },
      { reason: "release lead to maintainer", evidence: "handoff-2", from: releaser, to: extraMaintainer },
    ],
  };
  nonProductTrailing.releaseLanding.businessAccepted = false;
  nonProductTrailing.releaseLanding.closed = false;
  delete nonProductTrailing.releaseLanding.businessAcceptanceSignatory;
  delete nonProductTrailing.releaseLanding.businessAcceptanceEvidence;
  delete nonProductTrailing.releaseLanding.businessAcceptanceDecision;
  const nonProductResult = validateLedger(nonProductTrailing, { gate: "F" });
  assert.equal(nonProductResult.ok, false);
  assert.ok(nonProductResult.errors.some((item) => item.code === "GATE_CONFIRMED_BY_MISMATCH"));

  const activeClosed = structuredClone(ledger);
  activeClosed.roles["fr-release-owner"].status = "active";
  const activeClosedResult = validateLedger(activeClosed, { gate: "F" });
  assert.equal(activeClosedResult.ok, false);
  assert.ok(activeClosedResult.errors.some((item) => item.code === "ROLE_NOT_COMPLETED"));
});

test("F pending 接受 active 新 owner 与全 false 验收，拒绝提前关闭及合入修订漂移", () => {
  const pending = makeFullDeliveryLedger();
  pending.gates.F = { status: "pending", targetVersion: "v1.4.0", confirmedBy: null, evidence: null };
  pending.roles["fr-release-owner"].status = "active";
  pending.releaseLanding.releaseAccepted = false;
  pending.releaseLanding.businessAccepted = false;
  pending.releaseLanding.closed = false;
  delete pending.releaseLanding.canaryEvidence;
  delete pending.releaseLanding.businessAcceptanceEvidence;
  delete pending.releaseLanding.businessAcceptanceSignatory;
  delete pending.releaseLanding.businessAcceptanceDecision;
  const validResult = validateLedger(pending, { gate: "F", requireConfirmed: false });
  assert.equal(validResult.ok, true, JSON.stringify(validResult.errors));

  const closed = structuredClone(pending);
  closed.releaseLanding.closed = true;
  const closedResult = validateLedger(closed, { gate: "F", requireConfirmed: false });
  assert.equal(closedResult.ok, false);
  assert.ok(closedResult.errors.some((item) => item.code === "PENDING_RELEASE_ACCEPTANCE_FORBIDDEN"));

  const drifted = structuredClone(pending);
  drifted.releaseLanding.mergedRevision = "git:other999";
  const driftedResult = validateLedger(drifted, { gate: "F", requireConfirmed: false });
  assert.equal(driftedResult.ok, false);
  assert.ok(driftedResult.errors.some((item) => item.code === "RELEASE_MERGED_REVISION_MISMATCH"));

  const staleDecisionPending = structuredClone(pending);
  staleDecisionPending.gates.F.confirmedBy = "release-owner-001";
  staleDecisionPending.gates.F.evidence = "old-signoff";
  staleDecisionPending.gates.F.signatory = makeSignatory("release-owner-001", ["release"]);
  staleDecisionPending.gates.F.decision = {
    releaseVersion: "v1.3.0",
    mergedRevision: "git:old0000",
    confirmedBy: "release-owner-001",
    evidence: "old-signoff",
    signatory: staleDecisionPending.gates.F.signatory,
  };
  const stalePendingResult = validateLedger(staleDecisionPending, { gate: "F", requireConfirmed: false });
  assert.equal(stalePendingResult.ok, false);
  assert.ok(stalePendingResult.errors.some((item) => item.code === "PENDING_GATE_CONFIRMATION_FORBIDDEN" && item.path === "gates.F.decision"));
  assert.ok(stalePendingResult.errors.some((item) => item.code === "PENDING_GATE_CONFIRMATION_FORBIDDEN" && item.path === "gates.F.confirmedBy"));

  const staleBizPending = structuredClone(pending);
  staleBizPending.releaseLanding.businessAcceptanceDecision = { releaseVersion: "v1.3.0" };
  const staleBizResult = validateLedger(staleBizPending, { gate: "F", requireConfirmed: false });
  assert.equal(staleBizResult.ok, false);
  assert.ok(staleBizResult.errors.some((item) => item.code === "PENDING_RELEASE_ACCEPTANCE_FORBIDDEN" && item.path === "releaseLanding.businessAcceptanceDecision"));
});

test("连续 release 交接只接受当前 R2 签 F，历史 R1 即使职责相同也拒绝", () => {
  const maintainer = makeSignatory("release-owner-001", ["maintainer"]);
  const firstReleaser = makeSignatory("release-owner-002", ["release"]);
  const currentReleaser = makeSignatory("release-owner-003", ["release"]);
  const ledger = makeFullDeliveryLedger();
  ledger.roles["fr-release-owner"] = {
    status: "completed",
    ...currentReleaser,
    contextId: "human-rel-owner-3",
    contextScope: "root-tree-01",
    handoffs: [
      { reason: "maintainer to R1", evidence: "handoff-1", from: maintainer, to: firstReleaser },
      { reason: "R1 to R2", evidence: "handoff-2", from: firstReleaser, to: currentReleaser },
    ],
  };
  ledger.gates.E.signatory = maintainer;
  ledger.gates.E.decision = { candidateBuild: ledger.versions.candidateBuild, confirmedBy: maintainer.verifiableIdentity, evidence: ledger.gates.E.evidence, signatory: maintainer };
  ledger.gates.F.confirmedBy = currentReleaser.verifiableIdentity;
  ledger.gates.F.signatory = currentReleaser;
  ledger.gates.F.decision = { releaseVersion: ledger.versions.releaseVersion, mergedRevision: ledger.versions.mergedRevision, confirmedBy: currentReleaser.verifiableIdentity, evidence: ledger.gates.F.evidence, signatory: currentReleaser };
  ledger.releaseLanding.businessAccepted = false;
  ledger.releaseLanding.closed = false;
  delete ledger.releaseLanding.businessAcceptanceSignatory;
  delete ledger.releaseLanding.businessAcceptanceEvidence;
  delete ledger.releaseLanding.businessAcceptanceDecision;
  const currentResult = validateLedger(ledger, { gate: "F" });
  assert.equal(currentResult.ok, true, JSON.stringify(currentResult.errors));

  const historical = structuredClone(ledger);
  historical.gates.F.confirmedBy = firstReleaser.verifiableIdentity;
  historical.gates.F.signatory = firstReleaser;
  historical.gates.F.decision.confirmedBy = firstReleaser.verifiableIdentity;
  historical.gates.F.decision.signatory = firstReleaser;
  historical.gates.F.decision.evidence = "new R1 evidence cannot restore current authority";
  historical.gates.F.evidence = historical.gates.F.decision.evidence;
  const historicalResult = validateLedger(historical, { gate: "F" });
  assert.equal(historicalResult.ok, false);
  assert.ok(historicalResult.errors.some((item) => item.code === "GATE_CONFIRMED_BY_MISMATCH"));

  const product = makeSignatory("release-owner-004", ["product"]);
  const closedByProduct = structuredClone(ledger);
  closedByProduct.roles["fr-release-owner"] = {
    status: "completed",
    ...product,
    contextId: "human-rel-owner-4",
    contextScope: "root-tree-01",
    handoffs: [
      { reason: "maintainer to R1", evidence: "handoff-1", from: maintainer, to: firstReleaser },
      { reason: "R1 to R2", evidence: "handoff-2", from: firstReleaser, to: currentReleaser },
      { reason: "R2 to product", evidence: "handoff-3", from: currentReleaser, to: product },
    ],
  };
  closedByProduct.releaseLanding.businessAccepted = true;
  closedByProduct.releaseLanding.closed = true;
  closedByProduct.releaseLanding.businessAcceptanceEvidence = "product accepted after R2 release";
  closedByProduct.releaseLanding.businessAcceptanceSignatory = product;
  closedByProduct.releaseLanding.businessAcceptanceDecision = {
    releaseVersion: closedByProduct.versions.releaseVersion,
    mergedRevision: closedByProduct.versions.mergedRevision,
    businessAcceptedBy: product.verifiableIdentity,
    businessAcceptanceEvidence: closedByProduct.releaseLanding.businessAcceptanceEvidence,
    signatory: product,
  };
  assert.equal(validateLedger(closedByProduct, { gate: "F" }).ok, true);

  const firstReleaserAfterProduct = structuredClone(closedByProduct);
  firstReleaserAfterProduct.gates.F.confirmedBy = firstReleaser.verifiableIdentity;
  firstReleaserAfterProduct.gates.F.signatory = firstReleaser;
  firstReleaserAfterProduct.gates.F.decision = {
    releaseVersion: firstReleaserAfterProduct.versions.releaseVersion,
    mergedRevision: firstReleaserAfterProduct.versions.mergedRevision,
    confirmedBy: firstReleaser.verifiableIdentity,
    evidence: firstReleaserAfterProduct.gates.F.evidence,
    signatory: firstReleaser,
  };
  const firstAfterProductResult = validateLedger(firstReleaserAfterProduct, { gate: "F" });
  assert.equal(firstAfterProductResult.ok, false);
  assert.ok(firstAfterProductResult.errors.some((item) => item.code === "GATE_CONFIRMED_BY_MISMATCH"));
});

test("decision 绑定版本证据与签核主体，换签名保留旧 decision 拒绝，完整重新验收通过", () => {
  const first = makeSignatory("qa-lead-001", ["qa", "risk"]);
  const current = makeSignatory("qa-lead-002", ["qa", "risk"]);
  const ledger = makeFullDeliveryLedger();
  ledger.roles["fr-qa-owner"] = {
    status: "completed",
    ...current,
    contextId: "human-qa-lead-2",
    contextScope: "root-tree-01",
    handoffs: [{ reason: "QA handoff", evidence: "handoff-1", from: first, to: current }],
  };
  ledger.gates.D.signatory = first;
  ledger.gates.D.decision = { candidateBuild: ledger.versions.candidateBuild, confirmedBy: first.verifiableIdentity, evidence: ledger.gates.D.evidence, signatory: first };
  ledger.qaAcceptance.residualRisks = ["residual risk"];
  ledger.qaAcceptance.riskAcceptedBy = first.verifiableIdentity;
  ledger.qaAcceptance.riskAcceptanceEvidence = "original risk evidence";
  ledger.qaAcceptance.riskAcceptanceSignatory = first;
  ledger.qaAcceptance.riskAcceptanceDecision = { candidateBuild: ledger.versions.candidateBuild, residualRisks: [...ledger.qaAcceptance.residualRisks], riskAcceptedBy: first.verifiableIdentity, riskAcceptanceEvidence: ledger.qaAcceptance.riskAcceptanceEvidence, signatory: first };
  const originalResult = validateLedger(ledger, { gate: "D" });
  assert.equal(originalResult.ok, true, JSON.stringify(originalResult.errors));

  const reusedDecision = structuredClone(ledger);
  reusedDecision.gates.D.confirmedBy = current.verifiableIdentity;
  reusedDecision.gates.D.signatory = current;
  reusedDecision.qaAcceptance.riskAcceptedBy = current.verifiableIdentity;
  reusedDecision.qaAcceptance.riskAcceptanceSignatory = current;
  const reusedResult = validateLedger(reusedDecision, { gate: "D" });
  assert.equal(reusedResult.ok, false);
  assert.ok(reusedResult.errors.some((item) => item.code === "DECISION_MISMATCH" && item.path === "gates.D.decision.confirmedBy"));
  assert.ok(reusedResult.errors.some((item) => item.code === "DECISION_MISMATCH" && item.path === "qaAcceptance.riskAcceptanceDecision.riskAcceptedBy"));

  const reaccepted = structuredClone(reusedDecision);
  reaccepted.gates.D.evidence = "new QA acceptance evidence";
  reaccepted.gates.D.decision = { candidateBuild: reaccepted.versions.candidateBuild, confirmedBy: current.verifiableIdentity, evidence: reaccepted.gates.D.evidence, signatory: current };
  reaccepted.qaAcceptance.riskAcceptanceEvidence = "new risk acceptance evidence";
  reaccepted.qaAcceptance.riskAcceptanceDecision = { candidateBuild: reaccepted.versions.candidateBuild, residualRisks: [...reaccepted.qaAcceptance.residualRisks], riskAcceptedBy: current.verifiableIdentity, riskAcceptanceEvidence: reaccepted.qaAcceptance.riskAcceptanceEvidence, signatory: current };
  const reacceptedResult = validateLedger(reaccepted, { gate: "D" });
  assert.equal(reacceptedResult.ok, true, JSON.stringify(reacceptedResult.errors));

  const driftedDecision = structuredClone(reaccepted);
  driftedDecision.gates.D.decision.candidateBuild = "rc-other";
  const driftedResult = validateLedger(driftedDecision, { gate: "D" });
  assert.equal(driftedResult.ok, false);
  assert.ok(driftedResult.errors.some((item) => item.code === "DECISION_MISMATCH" && item.path === "gates.D.decision.candidateBuild"));
});

test("畸形 handoff responsibilities 数字与对象返回结构错误而不抛异常", () => {
  for (const [side, responsibilities] of [["from", 2], ["to", {}]]) {
    const malformed = makeFullDeliveryLedger();
    malformed.roles["fr-release-owner"].handoffs = [{
      reason: "malformed responsibility handoff",
      evidence: "handoff-evidence",
      from: makeSignatory("release-owner-000", ["maintainer", "release", "product"]),
      to: makeSignatory("release-owner-001", ["maintainer", "release", "product"]),
    }];
    malformed.roles["fr-release-owner"].handoffs[0][side].responsibilities = responsibilities;
    assert.doesNotThrow(() => {
      const result = validateLedger(malformed, { gate: "F" });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some((item) => item.code === "ROLE_RESPONSIBILITIES_INVALID"));
    });
  }

  const duplicateInHandoff = makeFullDeliveryLedger();
  duplicateInHandoff.roles["fr-release-owner"].handoffs = [{
    reason: "duplicate responsibilities in handoff",
    evidence: "handoff-dup",
    from: makeSignatory("release-owner-001", ["maintainer", "maintainer"]),
    to: makeSignatory("release-owner-001", ["maintainer", "release", "product"]),
  }];
  const dupResult = validateLedger(duplicateInHandoff, { gate: "F" });
  assert.equal(dupResult.ok, false);
  assert.ok(dupResult.errors.some((item) => item.code === "ROLE_RESPONSIBILITIES_INVALID"));

  const blockedReleaseOwner = makeFullDeliveryLedger();
  blockedReleaseOwner.roles["fr-release-owner"].status = "blocked";
  const blockedResult = validateLedger(blockedReleaseOwner, { gate: "E" });
  assert.equal(blockedResult.ok, false);
  assert.ok(blockedResult.errors.some((item) => item.code === "ROLE_NOT_COMPLETED"));
});
