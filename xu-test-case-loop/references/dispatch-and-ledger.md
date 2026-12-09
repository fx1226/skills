# 分派、只读与台账契约（自包含）

本契约用于预起草、正式闭环和独立只读评审。独立编写或修订用例按项目或实际模板直接使用 `xu-write-richsun-test-case` 或 `xu-write-hillstone-test-case`，无需创建角色台账、状态卡或门禁记录；归属不明时先确认。

## 能力驱动分派

- **角色绑定**：`fr-test-case-author` 负责测试分析、预起草、正式编写、答复和修订；
  `fr-test-case-reviewer` 负责独立只读评审和复审。
- **独立上下文**：作者与 Reviewer 使用不同的 `contextId`，并与主 Agent、开发者
  （`fr-developer`／`developer`）和代码 Reviewer（`fr-code-reviewer`／`code-reviewer`）隔离。
- **能力选择**：优先使用宿主提供的专用角色能力；不可用时，才使用已获授权的通用工具创建独立上下文。
  不得因专用 profile 缺失而让主 Agent、作者或代码 Reviewer 兼任。
- **直接履约**：首次分派即给出完整任务、版本化输入、权限、交付物和完成条件。
  角色子 Agent 直接完成本角色工作，禁止再次委派；宿主支持时关闭其继续分派的能力。
- **上下文身份**：在同一 `contextScope` 下，不同角色不得共用 `contextId`，交接中的上下文身份也须可区分。
  当前运行记 `runHandle`，续接原上下文可记 `resumeHandle`；续接不改变原角色身份。
- **同角色交接**：无法续接时，给新的同角色上下文登记原 `contextId`、版本、上轮结论、未结项和增量。
  接手者须复核未结项与增量，不能凭交接自动通过；不得跨角色兜底。
- **模式边界**：`pre-draft` 只派作者形成骨架；`formal` 在 `ut-entry` 通过后派作者，收到实际材料后派 Reviewer；
  `review-only` 只派 Reviewer，不为代改而创建作者。

## Reviewer 两级只读隔离

1. **一级（`enforced`，默认必需）**：使用宿主只读工具、只读沙箱或隔离只读副本限制写入。
   口头要求“不要写入”、仅切换目录或声称只读不构成强制隔离。
2. **二级（`verified-zero-write`，仅明确批准后降级）**：无法强制禁写时先停止并报告缺口；
   用户获知缺口并明确授权后，才可继续派工。派工前和评审返回后采集可核验的工作区／VCS 指纹，
   确认 `beforeFingerprint === afterFingerprint`，并把模式、批准记录和前后指纹写入台账及结论。

检出任何非预期写入或指纹漂移时，立即作废评审结论并报告阻塞。
`review-only` 和 `formal` 的 Reviewer 都不得修改用例、源码、测试环境或执行测试。

## 6–8 行状态卡

日常切换、评审交接和交付末尾输出 6–8 行紧凑状态卡；不得用大段过程叙述代替。

```text
模式：formal
阶段/终态：独立用例评审完成 → WAIT_USER（门禁 C）
版本：req-v1 / design-v1 / git:abc1234 / ut-v1
角色：author ctx-tca-1；reviewer ctx-tcr-1（enforced）
评审：testCase 1/3 有效轮次；无未解阻塞
门禁：ut-entry 已通过；C pending
下一步：等待用户明确确认 ut-v1
```

状态卡应列出当前模式、阶段或终态、固定版本、活跃角色与只读级别、评审轮次、门禁和唯一待决事项。
与当前决定无关的历史轮次、未激活角色和已关闭问题不展开。

## 按需稀疏 `flow-ledger`

仅在跨会话交接、调用台账校验或用户明确要求时，才输出 `flow-ledger` JSON（`schemaVersion: 1`）。
平时不自动展开。独立调用可置 `meta.standalone: true`，只填写当前模式已触达的字段，省略未激活角色和未触达门禁。
保持 JSON 稀疏、可合并，不把对话全文、证据正文或无关历史塞入台账。

只有用户明确给出保存路径并授权写入时才落盘；在对话中展示或用管道校验不等于写入授权。
下列样例表示正式用例已经由独立 Reviewer 给出通过结论、当前等待用户确认门禁 C 的状态。

```json
{
  "meta": {
    "schemaVersion": 1,
    "standalone": true,
    "taskId": "TC-2026-001",
    "mode": "standard",
    "preDraftCases": false,
    "updatedAt": "2026-12-01T16:00:00+08:00"
  },
  "versions": {
    "requirements": "req-v1",
    "design": "design-v1",
    "codeSnapshot": "git:abc1234",
    "testCases": "ut-v1",
    "testCasesStatus": "formal",
    "caseFormat": "markdown"
  },
  "roles": {
    "fr-developer": {
      "status": "completed",
      "contextId": "ctx-dev-1",
      "contextScope": "tc-scope-01",
      "runHandle": "run-dev1"
    },
    "fr-code-reviewer": {
      "status": "completed",
      "contextId": "ctx-code-rev-1",
      "contextScope": "tc-scope-01",
      "runHandle": "run-code-rev1",
      "readOnlyMode": "enforced"
    },
    "fr-test-case-author": {
      "status": "completed",
      "contextId": "ctx-tca-1",
      "contextScope": "tc-scope-01",
      "runHandle": "run-tca1"
    },
    "fr-test-case-reviewer": {
      "status": "completed",
      "contextId": "ctx-tcr-1",
      "contextScope": "tc-scope-01",
      "runHandle": "run-tcr1",
      "readOnlyMode": "enforced"
    }
  },
  "utEntry": {
    "codeSnapshot": "git:abc1234",
    "devSelfTest": {
      "passed": true,
      "snapshot": "git:abc1234",
      "evidence": "dev self-test 42/42"
    },
    "devDiffSelfReview": {
      "passed": true,
      "snapshot": "git:abc1234",
      "evidence": "full diff self-review completed"
    },
    "codeReview": {
      "passed": true,
      "snapshot": "git:abc1234",
      "openBlockers": 0,
      "evidence": "independent code review approved R1"
    }
  },
  "gates": {
    "C": {
      "status": "pending",
      "targetVersion": "ut-v1",
      "confirmedBy": null,
      "evidence": null
    }
  },
  "loops": {
    "code": {
      "validRounds": 1,
      "maxRounds": 6,
      "stagnationCount": 0,
      "openBlockers": []
    },
    "testCase": {
      "validRounds": 1,
      "maxRounds": 3,
      "stagnationCount": 0,
      "openBlockers": []
    }
  }
}
```

台账规则：

- 门禁 C 只在真实独立评审通过且无未解阻塞后进入 `pending`，等待用户对 `targetVersion` 明确确认。
- `pre-draft` 版本的 `testCasesStatus` 必须为 `pre-draft`，不得以门禁 C 校验或交 UT 执行。
- 用例实质修订后，旧 C 结论作废；新版本完成复审并经用户重确后，才更新 `targetVersion` 和确认证据。
- Reviewer 使用 `verified-zero-write` 时必须保留批准引用和前后指纹；任何漂移都使结论无效。
- `loops.testCase.maxRounds` 默认 3，可在 `1–20` 内设置；`stagnationCount` 达到连续两轮无减少时停止。
- `runHandle`、`resumeHandle`、`contextId` 和 `contextScope` 用于核对接手，不得凭名称相近推定同一上下文。
