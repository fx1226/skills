# 分派、只读与台账契约（自包含，Harness 无关）

本文件独立定义 UT 执行角色的绑定、上游只读评审证据核验、状态卡与 `flow-ledger` 契约，不依赖外部目录或特定 Harness。

## 绑定开发者与同角色交接

- **唯一执行者**：入口绑定的开发者使用 `fr-developer`（FR 流程）或 `developer`（独立调用），负责整轮执行、逐例留证、缺陷汇总、新构建复测和 QA 交接。
  主 Agent 只编排与核对，不代写用例、不代审、不代修、不代测。
- **首次分派**：一次给出正式用例版本、`codeSnapshot`、门禁 C 确认记录、实际构建或设备、测试授权、交付物和完成条件。
  角色子 Agent 直接履约，禁止再次委派（宿主支持时关闭其分派权限）。
- **身份与句柄分离**：记录稳定 `contextId`、`contextScope`、`runHandle` 和 `resumeHandle`。
  同一 `contextScope` 下不同角色不得共用 `contextId`（含 `handoffs[]`）。续接原上下文只更新句柄；换用新的同角色上下文才登记交接。
- **交接**：原开发者不可续接时，按同角色交版本、门禁、证据、已计轮次和未结项。不得把执行工作转给主 Agent、用例作者或 Reviewer。
- **台账角色**：`qaHandoff.executorRole` 记录入口开发者标识。历史台账中的独立测试角色和证据可如实保留。

## 上游 Reviewer 两级只读隔离核验

入口必须核验 `fr-code-reviewer`（独立调用为 `code-reviewer`）和 `fr-test-case-reviewer` 的独立上下文与只读证据。
两者须与主 Agent、入口开发者及其他 Reviewer 使用不同 `contextId`，不得由实现者或用例作者兼任。

1. **一级（`enforced`，默认必需）**：Reviewer 使用宿主只读工具、只读沙箱或隔离只读副本限制写入。
   口头“不要写入”或仅切目录不构成只读隔离。
2. **二级（`verified-zero-write`，仅显式批准后降级）**：无法强制禁写时，先停报缺口；
   用户获知缺口并明确批准后才可继续。派工前后采集可核验的工作区／VCS 指纹，确认
   `beforeFingerprint === afterFingerprint`，并在台账和结论中记录 `readOnlyMode`、批准依据及前后指纹。

- 上游角色共用上下文、只读模式不合规、缺少批准记录、指纹不一致或检出非预期写入时，不信任相关评审产物并停止执行。
- 代码评审或用例评审失效时，分别回到 `xu-pre-commit-review` 或 `xu-test-case-loop`；本技能不补做评审。
- 外部人工代码审查可记 `actorType: "external-human"` 与可核对身份，不虚构 Agent 会话或句柄。

## 状态卡与按需台账

日常切换和交接末尾输出 6–8 行状态卡：

1. 档位／终态：`ADVANCE`、`WAIT_USER` 或 `BLOCKED`。
2. 当前步骤：入口核对、整轮执行、缺陷回流复测或 QA 交接。
3. 固定版本：`codeSnapshot`、正式用例版本、门禁 C 状态。
4. 实际运行：构建或设备版本及其与快照的对应关系。
5. 活跃角色：入口开发者及需核验的上游 Reviewer。
6. 隔离与门禁：只读模式、上下文冲突和入口缺口。
7. 轮次与结果：缺陷回流批次、复测进度、逐例汇总。
8. 待决事项：阻塞、授权或用户决定。

仅当跨会话交接、调用台账校验或用户明确要求时，才按需输出稀疏 `flow-ledger` JSON（`schemaVersion: 1`）。
省略未激活角色、未触达门禁和未发生的可选项；独立调用可置 `meta.standalone: true`，编入 `xu-fr-flow` 时合并至主台账。
仅当用户明确给出保存路径并授权写入时才落盘。

已发起的缺陷批次数 `loops.defectReturn.cycles` 与 `history` 条数一致。发起时保存 `status: "active"`、
`fullRoundCompleted: true` 和 `failedCaseIds`；复审及复测证据齐全后改为 `"completed"`，
并记录核验过的 `affectedScope`、`reviewerVerifiedScope: true`、`codeReviewRounds`、`retestSnapshot` 和 `retestBuildOrDevice`。
待开启的下一批用 `pendingReturn` 表示。旧记录缺少 `status` 时按已完成批次校验。

下例是同时满足独立与 FR 合并 `qa-handoff` 校验的最小充分台账。实际按需删减未激活字段；
独立核验若只关注 UT 交接，也可在 `meta` 中置 `"standalone": true`。

```json
{
  "meta": { "schemaVersion": 1, "taskId": "UT-2026-001", "mode": "standard", "preDraftCases": false, "updatedAt": "2026-11-24T16:00:00+08:00" },
  "versions": {
    "requirements": "req-v1",
    "design": "design-v1",
    "codeSnapshot": "git:abc1234",
    "testCases": "ut-v1",
    "testCasesStatus": "formal",
    "buildOrDevice": "build-20261124-01",
    "caseFormat": "markdown"
  },
  "roles": {
    "fr-requirements": {
      "status": "completed",
      "contextId": "ctx-req-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-req1",
      "readOnlyMode": "enforced"
    },
    "fr-designer": {
      "status": "completed",
      "contextId": "ctx-des-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-des1"
    },
    "fr-design-reviewer": {
      "status": "completed",
      "contextId": "ctx-drev-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-drev1",
      "readOnlyMode": "enforced"
    },
    "fr-developer": {
      "status": "completed",
      "contextId": "ctx-dev-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-dev1",
      "resumeHandle": "res-dev1"
    },
    "fr-code-reviewer": {
      "status": "completed",
      "contextId": "ctx-rev-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-rev1",
      "resumeHandle": "res-rev1",
      "readOnlyMode": "enforced"
    },
    "fr-test-case-author": {
      "status": "completed",
      "contextId": "ctx-tca-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-tca1"
    },
    "fr-test-case-reviewer": {
      "status": "completed",
      "contextId": "ctx-tcr-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-tcr1",
      "readOnlyMode": "enforced"
    }
  },
  "gates": {
    "A": { "status": "confirmed", "targetVersion": "req-v1", "confirmedBy": "user", "evidence": "chat-turn-2" },
    "B": {
      "status": "confirmed",
      "targetVersion": "design-v1",
      "confirmedBy": "user",
      "evidence": "chat-turn-5",
      "implementationAuthorized": true
    },
    "C": { "status": "confirmed", "targetVersion": "ut-v1", "confirmedBy": "user", "evidence": "chat-turn-9" }
  },
  "utEntry": {
    "codeSnapshot": "git:abc1234",
    "devSelfTest": { "passed": true, "snapshot": "git:abc1234", "evidence": "unit tests 42/42" },
    "devDiffSelfReview": { "passed": true, "snapshot": "git:abc1234", "evidence": "reviewed full diff" },
    "codeReview": { "passed": true, "snapshot": "git:abc1234", "openBlockers": 0, "evidence": "approved R1" }
  },
  "loops": {
    "design": { "validRounds": 1, "maxRounds": 3, "stagnationCount": 0, "openBlockers": [] },
    "code": { "validRounds": 1, "maxRounds": 5, "stagnationCount": 0, "openBlockers": [] },
    "testCase": { "validRounds": 1, "maxRounds": 3, "stagnationCount": 0, "openBlockers": [] }
  },
  "qaHandoff": {
    "executorRole": "fr-developer",
    "buildOrDevice": "build-20261124-01",
    "codeSnapshot": "git:abc1234",
    "testCases": "ut-v1",
    "mandatorySummary": { "passed": 10, "failed": 0, "blocked": 0, "notRun": 0 },
    "readyForQa": true,
    "qaAccepted": false
  }
}
```

在仓库根目录将上例保存为实际台账后，运行：

```bash
node scripts/validate-ledger.cjs --gate qa-handoff path/to/ledger.json
node scripts/validate-ledger.cjs --gate qa-handoff path/to/ledger.json --standalone
```

两条命令均须通过。`qaAccepted: false` 不可改为 `true`；研发交付不等于 QA 验收。
