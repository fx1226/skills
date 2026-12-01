# 分派、只读与台账契约（自包含，Harness 无关）

本文件独立定义能力驱动分派、QA 审计只读隔离、紧凑状态卡和门禁 D 台账契约。
它不依赖特定 Harness、角色市场或外部目录。

## 能力驱动独立上下文分派

- **角色绑定**：完整流程派 `fr-qa-auditor`，独立调用使用别名 `qa-auditor`。
  真实 QA 负责人记为 `fr-qa-owner` 或独立调用别名 `qa-owner`，身份类型为 `actorType: "external-human"`。
- **上下文身份与句柄分离**：记录稳定 `contextId`、`contextScope`、`runHandle` 和 `resumeHandle`。
  同一 `contextScope` 下不同角色不得共用 `contextId`，包括 `handoffs[]` 中的历史身份。
  续接原上下文只更新 `runHandle` / `resumeHandle`；换用新的同角色上下文才登记新身份和交接。
- **外部人工身份**：`qa-owner` 记录非空字符串 `verifiableIdentity`、组织角色和 `contextScope`。
  confirmed `gates.D.signatory` 固定签核主体，包含 `actorType: "external-human"`、
  非空 `verifiableIdentity` 和含 `qa` 的 `responsibilities`。
  其身份必须等于 `gates.D.confirmedBy`，且同一身份职责须匹配当前 owner 或合法交接链。
  confirmed D 另含 `decision`，结构为 `{candidateBuild, confirmedBy, evidence, signatory}`；
  `candidateBuild` 等于 `versions.candidateBuild`，其余字段与 gate 同名字段深一致。pending 不加。
  外部人工不是 Agent，不得虚构 `runHandle` 或 `resumeHandle`。
- **负责人交接**：`handoffs[]` 使用 `reason`、非空 `evidence`、`fromContextId`、`toContextId`、
  `contextScope`，并以嵌套 `from`、`to` 对象保存身份快照。
  每个快照包含 `actorType: "external-human"`、非空 `verifiableIdentity` 和 `responsibilities` 数组。
  身份交接链中不得插入缺少 `from`／`to` 的 reason-only 记录绕过连续性校验。
  后一项 `from` 必须承接前一项 `to`；链尾 `to` 的身份、类型和职责必须等于当前角色对应字段。
  D 的 `signatory` 与风险接受快照固定各自时点，不按交接先后猜测，也不要求整个流程始终为同一人。
  signatory 不赋予未在当前角色或合法交接链中出现的身份权限；新 QA owner 不得倒签旧候选验收。
- **独立审计**：`qa-auditor` 使用独立上下文，且独立于主 Agent、研发、UT 执行者和 `qa-owner`。
  审计者只核对版本、风险和证据，不执行系统测试，也不得替代 `qa-owner` 签结论。
- **完整分派**：首次分派即给出候选构建、代码快照、用例版本、变更范围、QA 证据位置、只读权限、
  交付物和完成条件；复审时附上一轮未结项、已核对证据和增量。
- **直接履约与禁再委派**：角色子 Agent 直接履约，禁止再次委派；宿主支持时关闭其分派权限。
  主 Agent 只追加分派、核对实际结果和转交缺陷。

宿主无法创建独立审计上下文或无法取得实际结果时，不得由主 Agent 兼任审计者；
按 `BLOCKED` 报告缺口，保留已有版本和证据。

## QA 审计两级只读隔离

1. **一级（`enforced`，默认必需）**：使用宿主只读工具、只读沙箱或隔离只读副本来限制写入。
   仅在提示词中写“不要修改”或只切换目录，不构成强制只读。
2. **二级（`verified-zero-write`，仅显式批准后降级）**：无法强制禁写时，先停报缺口。
   用户获知缺口并明确批准后，才可继续派工；派工前后采集可核验的工作区／VCS 指纹和候选制品摘要，
   确认 `beforeFingerprint === afterFingerprint`。

`readOnlyEvidence` 至少记录：

- `userApprovedDegradation: true`、`approvalRef` 和批准范围；
- `beforeFingerprint`、`afterFingerprint`、指纹算法和采集时间；
- 被核对的工作区、VCS 状态、候选制品或只读快照标识。

检出任何非预期写入或指纹漂移时，立即作废本次审计结论并进入 `BLOCKED`。
QA 负责人正常新增外部测试证据时，应在审计只读窗口之外完成，或将证据冻结为只读快照；
不得把合理的证据更新与审计者越界写入混为一谈。

## 状态卡

日常切换、QA 回填和门禁交接末尾固定输出 6–8 行紧凑状态卡，不复制整份台账：

```text
档位：standard / standalone
阶段／终态：风险裁剪 / D-verify / ADVANCE / WAIT_USER / BLOCKED
固定版本：codeSnapshot=...；candidateBuild=...；testCases=...
活跃角色：qa-auditor=...；qa-owner=...
只读约束：enforced 或 verified-zero-write（前后指纹一致）
门禁：D=pending / confirmed，目标版本=...
轮次／回流：qa 1/20；defectReturn（source=qa）0/20
阻塞／待确认：无 / ...
```

状态卡必须区分“已核对证据”“等待外部 QA”“待有权负责人确认”和“证据失效”。
`ADVANCE` 只用于当前步骤通过；门禁 D 未确认时保持 `WAIT_USER`；版本链或隔离失败时使用 `BLOCKED`。

## 按需稀疏 flow-ledger

只有跨会话交接、调用台账校验或用户明确要求时，才输出 `flow-ledger` JSON。
日常只输出状态卡，不把完整台账当作聊天记录。

稀疏台账规则：

- `meta.schemaVersion` 固定为 `1`，独立调用使用 `meta.standalone: true`。
- 省略未激活角色和未触达门禁；只保留决定下一步的事实。
- `versions.candidateBuild` 与 `qaAcceptance.candidateBuild` 必须一致；`codeSnapshot` 同此规则。
- `qaAcceptance.specialChecks` 每项记录 `type`、`required`、`status` 和证据或豁免理由。
- `qaAcceptance.residualRisks` 非空时，`riskAcceptedBy` 必须等于风险接受时点的
  `riskAcceptanceSignatory.verifiableIdentity`，且 `riskAcceptanceEvidence` 为非空字符串。
  `riskAcceptanceSignatory` 含 `actorType: "external-human"` 和含 `risk` 的职责，
  同一身份职责须匹配当前 qa-owner 或合法 handoff `from`／`to` 链。
  `riskAcceptanceDecision` 结构为 `{candidateBuild, residualRisks, riskAcceptedBy, riskAcceptanceEvidence, signatory}`；
  候选等于 `versions.candidateBuild`，`residualRisks` 与当前风险清单深一致，其余字段与 `qaAcceptance` 同名字段深一致，
  其中 `signatory` 对应 `riskAcceptanceSignatory`。
  新增或变更剩余风险时，旧决定立即失配，必须由有权负责人重新接受并生成新决定。
  新 QA owner 不得替换旧风险接受签核主体，也不得倒签既有 `qaAcceptance` 的 D。
  `qa-auditor` 和主 Agent 不得代签；无剩余风险时不得保留残留的风险接受人、signatory、证据或决定。
  `gates.D` 为 `pending` 时可暂存待接受的 `residualRisks`；但一旦填写风险接受字段即须完整一致。
- `gates.D` 在负责人确认前保持 `pending`，可不加 `signatory`；确认后必须提供
  含 `qa` 职责的 `signatory`，其身份等于 `confirmedBy` 并匹配当前 owner 或合法交接链。
  多次交接后仍由该快照明确表示原签核人，不能改成未实际签核的当前新负责人。
- 更换签核人却沿用旧 decision/evidence 属于不一致；新负责人重新验收须完整填写新 decision。
  decision 仅做结构化一致性校验，不是密码学签名，真实证据仍须可从外部来源核对。
- QA 审计轮次使用 `loops.qa.validRounds` / `maxRounds`，上限范围 `1–20`；`stagnationCount >= 2` 须停止。
- 单轮预计或实际超过 `20–30` 分钟，或连续两轮阻塞未减，均进入 `WAIT_USER` 汇报，不静默续跑。
- `loops.defectReturn.history[]` 的每批记录 `source: "qa"`、`failedCaseIds`、复审、重建和复测证据。
- 编入 `xu-fr-flow` 时合并到主台账，保留版本、角色身份和 QA 回流历史，不另起平行结论。
- 默认在对话中展示；仅当用户明确给出保存路径并授权写入时才落盘。

最小稀疏 JSON 样例：

```json
{
  "meta": { "schemaVersion": 1, "standalone": true, "taskId": "QA-2026-001", "mode": "standard", "preDraftCases": false, "updatedAt": "2026-12-01T16:00:00+08:00" },
  "versions": { "codeSnapshot": "git:abc1234", "candidateBuild": "rc-20261201-01" },
  "roles": {
    "qa-auditor": {
      "status": "completed",
      "contextId": "ctx-qa-aud-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-qa-aud-1",
      "readOnlyMode": "enforced"
    },
    "qa-owner": {
      "status": "completed",
      "actorType": "external-human",
      "verifiableIdentity": "qa-lead-001",
      "responsibilities": ["qa"],
      "contextId": "human-qa-lead",
      "contextScope": "root-tree-01"
    }
  },
  "qaAcceptance": {
    "candidateBuild": "rc-20261201-01",
    "codeSnapshot": "git:abc1234",
    "qaSummary": { "passed": 24, "failed": 0, "blocked": 0, "notRun": 0 },
    "specialChecks": [
      { "type": "soak", "required": false, "status": "waived", "evidence": "UI copy change only; no runtime state change" }
    ],
    "residualRisks": [],
    "qaPassed": true
  },
  "gates": {
    "D": { "status": "pending", "targetVersion": "rc-20261201-01", "confirmedBy": null, "evidence": null }
  },
  "loops": {
    "qa": { "validRounds": 1, "maxRounds": 3, "stagnationCount": 0, "openBlockers": [] }
  }
}
```

## 门禁 D 校验

上例是待确认快照。在仓库根目录使用实际台账路径，先校验待确认快照，再校验最终确认记录：

```text
node scripts/validate-ledger.cjs --gate D --standalone --pending path/to/ledger.json
node scripts/validate-ledger.cjs --gate D --standalone path/to/ledger.json
```

`--pending` 只允许核对 `gates.D.status: "pending"` 的候选快照，不能把待确认写成已确认，
也不得保留残留的 `confirmedBy`、`evidence`、`signatory` 或 `decision`。
最终确认校验还会要求 `qa-owner` 为 `external-human`、`qaPassed: true`、必需专项均为 `passed`，
并要求 `gates.D.signatory` 含 `qa` 职责、身份等于 `confirmedBy` 且匹配当前 owner 或合法交接链。
confirmed D 还校验 decision 的候选、签核人、证据和 signatory 深一致。
剩余风险还须核对 `riskAcceptanceSignatory` 的 `risk` 职责、`riskAcceptedBy` 身份一致性和接受证据；
未完成 QA 回流或未确认的 `gates.D` 同样会被拒绝。
