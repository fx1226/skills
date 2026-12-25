# 基线与文档元数据

本文件是 `xu-fr-flow` 的台账元数据与状态卡速查，不重复各阶段技能的方法细则。
各阶段方法、评审清单与验收标准以对应技能为准；这里只保留跨阶段固定版本、门禁、角色和交接所需字段。
各项注明来源和适用版本，未知项标为待确认，不把推断写成事实。

## 日常状态卡与按需台账

日常阶段切换、门禁等待和交接末尾输出以下 8 行紧凑状态卡；未激活角色、未触达门禁和空轮次不占行。

```text
档位：standard
阶段／终态：3 实现、自验与代码审查 / ADVANCE
固定版本：req-v1、design-v1、codeSnapshot=git:abc1234
活跃角色：fr-developer
只读约束：Reviewer 待分派
门禁：A、B 已确认；C、D、E、F 未触达
轮次／回流：code 0/5；defectReturn 0/2
阻塞／待确认：无
```

跨会话交接、调用 `scripts/validate-ledger.cjs` 或用户明确要求时，才输出按需稀疏的 `flow-ledger` JSON（`schemaVersion: 1`），省略未激活角色、门禁与空环。
`pre-draft` 与门禁 C 等待中不得正式执行。落盘须同时有明确路径和写入授权。

## `flow-ledger` 字段速查

| 区域 | 关键字段 | 用途 |
| --- | --- | --- |
| `meta` | `schemaVersion`、`taskId`、`mode`、`preDraftCases`、`updatedAt` | 标识任务与契约；`lite` 另附 `liteRedlines` 五项布尔值 |
| `versions` | `requirements`、`design`、`codeSnapshot`、`testCases`、`testCasesStatus`、`buildOrDevice`、`caseFormat` | 固定各阶段产物与研发运行版本 |
| `versions`（交付） | `candidateBuild`、`mergedRevision`、`releaseVersion` | 固定 QA 候选、合入基线与发布版本 |
| `roles.<roleId>` | `status`、`actorType`、`verifiableIdentity`、`responsibilities`、`contextId`、`contextScope`、`runHandle`、`resumeHandle`、`readOnlyMode`、`readOnlyEvidence`、`handoffs` | 核对角色隔离、外部身份、职责、续接、只读和交接 |
| `gates` | `status`、`targetVersion`、`confirmedBy`、`evidence`、`signatory`、`decision`、`implementationAuthorized`、`mergeAuthorized` | A/B/AB/C/D/E/F 的人工确认与具体版本；confirmed D/E/F 固定签核决定 |
| `loops` | `validRounds`、`maxRounds`、`stagnationCount`、`openBlockers` | 记录 requirements/design/code/testCase/qa/release 内环 |
| `loops.defectReturn` | `cycles`、`maxCycles`、`pendingReturn`、`history` | 记录 UT/QA/发布缺陷的批量回流与熔断 |
| `loops.defectReturn.history[]` | `cycle`、`source`（`ut`/`qa`/`release`）、`status`、`fullRoundCompleted`、`failedCaseIds`、`codeReviewRounds`、`affectedScope`、`reviewerVerifiedScope`、`retestSnapshot`、`retestBuildOrDevice` | 逐批保留归因、复审、影响面与复测证据 |
| `utEntry` | `codeSnapshot`、`devSelfTest`、`devDiffSelfReview`、`codeReview` | 研发提测技术卡点的四项同快照证据 |
| `qaHandoff` | `executorRole`、`buildOrDevice`、`codeSnapshot`、`testCases`、`mandatorySummary`、`readyForQa`、`qaAccepted` | 汇总研发 UT 逐例状态与 QA 交接边界 |
| `qaAcceptance` | `candidateBuild`、`codeSnapshot`、`qaSummary`、`specialChecks`、`residualRisks`、`riskAcceptedBy`、`riskAcceptanceSignatory`、`riskAcceptanceEvidence`、`riskAcceptanceDecision`、`qaPassed` | 门禁 D 的 QA 实测、专项与风险接受决定 |
| `mergeLanding` | `candidateBuild`、`codeSnapshot`、`diffVerified`、`diffEvidence`、`mergedRevision`、`integrationCheck` | 门禁 E 的合入前核验与主线集成证据 |
| `releaseLanding` | `releaseVersion`、`mergedRevision`、`deliveryMode`、`rollbackReady`、`rollbackPlanEvidence`、`canaryEvidence`、`rollbackTriggered`、`releaseAccepted`、`businessAccepted`、`closed`、`businessAcceptanceEvidence`、`businessAcceptanceSignatory`、`businessAcceptanceDecision` | 门禁 F 的合入版本、灰度、回退与业务验收决定 |

以下为省略未激活角色和未触达门禁的稀疏示例；该样例须通过 `node scripts/validate-ledger.cjs --gate A`。

```json
{
  "meta": { "schemaVersion": 1, "taskId": "FR-2026-001", "mode": "standard", "preDraftCases": false, "updatedAt": "2026-11-24T16:00:00+08:00" },
  "versions": { "requirements": "req-v1", "design": "design-v1", "codeSnapshot": "git:abc1234" },
  "roles": {
    "fr-requirements": {
      "status": "completed",
      "contextId": "ctx-req-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-req-1",
      "readOnlyMode": "enforced"
    }
  },
  "gates": {
    "A": { "status": "confirmed", "targetVersion": "req-v1", "confirmedBy": "user", "evidence": "chat-turn-2" }
  },
  "loops": {
    "design": { "validRounds": 1, "maxRounds": 3, "stagnationCount": 0, "openBlockers": [] }
  }
}
```

- `meta.mode`：`standard` 或 `lite`；`lite` 可省略 `versions.design`，以 AB 替代 A／B，且五项红线均为 `false`。
- `versions.testCasesStatus`：`pre-draft` 或 `formal`，门禁 C 要求显式记录为 `formal`。
- 同一 `contextScope` 下不同角色不得共用 `contextId`（含 `handoffs[]`）；续接只更新 `runHandle`／`resumeHandle`。
- 外部负责人使用非空 `verifiableIdentity`；confirmed D／E／F 的 `signatory` 分别含 `qa`／`maintainer`／`release` 职责，
  其身份等于对应 `confirmedBy`，并匹配当前 owner 或合法交接链中的同身份职责。
  `release-owner.responsibilities` 可取 `maintainer`／`release`／`product`，QA 剩余风险接受另需 `risk` 职责。
- `handoffs[]` 使用 `reason`、`evidence`、上下文字段及嵌套 `from`／`to` 身份快照；
  快照记录 `actorType`、`verifiableIdentity`、`responsibilities`。链尾 `to` 三个字段须等于当前角色，
  后一 `from` 须承接前一 `to`，不得以 reason-only 项绕过。signatory 只固定签核时点，不授予链外权限。
- 剩余风险用 `riskAcceptanceSignatory` 固定 `risk` 负责人；业务关闭用 product signatory 和验收证据。
  不同门禁允许不同负责人，一人多职责无需 handoff。
- confirmed D/E/F、剩余风险接受（含 `residualRisks` 清单）和业务验收／关闭分别以 decision 绑定目标版本、签核人、证据与 signatory；
  `pending` 门禁不得保留残留的 `confirmedBy`、`evidence`、`signatory` 或 `decision`。
  重新验收须完整新决定。decision 是结构化一致性校验，不是密码学签名，证据仍须可外部核对。
- 只读角色为 `enforced` 或 `verified-zero-write`，非只读角色为 `na`；降级须记录批准与一致的前后指纹。
- 门禁状态：`pending`、`confirmed`、`waived`、`invalidated`。
- 代码审查 `loops.code.maxRounds` 默认 5，只可调低。各项目的 `validRounds` 从 `code 0/5` 起，首次正式送审计 1 轮。相对上次送审的交付内容有变并重送才加一轮。同版补证、复核重判或多人审查均不加轮。前批审查通过结案且应做的复测完成后，正式回流的新缺陷批次独立计轮，保留历史并遵守外环限制。
- `loops.code.stagnationCount` 从首审之后按相邻轮次比较。解决根因、降低实质风险或补齐关键证据时归零，否则加一。同版往返不重复累计。其他内环 `maxRounds` 为 `1–20`。各内环 `stagnationCount >= 2` 时停止并汇报。
- 外环 `maxCycles` 默认 2，可设 `1–10`；UT 批次须 `fullRoundCompleted: true` 后才允许批量回流，`source` 记 `ut`／`qa`／`release`。
  批次刚发起记 `active`，复审及复测证据齐全后记 `completed`。`codeReviewRounds` 取 `xu-code-review-loop` 返回的本批正式送审轮次（单批 1–5），同版补证后更新结论仍属本轮。
- 门禁 D／E／F 分别绑定 `candidateBuild`、`candidateBuild + mergeAuthorized`、`releaseVersion`；E／F 还依赖前序门禁链。
- `scripts/validate-ledger.cjs` 全量门禁：`A | B | AB | ut-entry | C | qa-handoff | D | E | F`。

## 阶段元数据与交接

| 阶段 | 固定版本 | 门禁／卡点 | 至少记录 |
| --- | --- | --- | --- |
| 1 需求与可行性 | `requirements` | A／AB | 来源、目标与非目标、可判定验收条件及来源、待确认项、可行性、风险与依赖；`lite` 记五项红线布尔结果与 AB 授权 |
| 2 技术设计 | `design` + `requirements` | B | 方案与影响面、接口与状态、独立评审结论、确认的设计版本与实现授权 |
| 3 实现与代码审查 | `codeSnapshot` | `ut-entry` | 调用方核对实现范围、同版自测与本阶段必验结果、完整 diff 自查、独立审查结论、未解阻塞与影响面。提交条件另行核实。 |
| 4 正式用例 | `testCases`（`formal`） | C | 覆盖映射、独立评审、结论与用户确认版本；`pre-draft` 不满足 C |
| 5 研发黑盒 UT | `buildOrDevice` + 已审快照 | `qa-handoff` | 逐例状态、缺陷批次、复测快照与构建、`fullRoundCompleted`、交接边界 |
| 6 QA 与候选验收 | `candidateBuild` | D | QA 汇总、专项判定、缺陷回流、剩余风险接受与 QA 负责人结论 |
| 7 合入与发布 | `mergedRevision`、`releaseVersion` | E／F | diff 核验、合入授权、主线集成、灰度指标、回退状态与业务验收 |

- 各逻辑角色、实际分派方式、稳定上下文身份或外部人员身份、输出和版本均须可追溯；外部人工记 `actorType: "external-human"`。
- 返工或换人记录原因、交接双方、时间、材料、未决事项及责任接收；保留历史角色与独立结论，不因恢复会话伪造新工作。
- 需求、设计、用例、快照、候选构建、合入修订或发布制品变化时，回最早受影响阶段重估；旧门禁与旧证据保留原版本并标注失效。
