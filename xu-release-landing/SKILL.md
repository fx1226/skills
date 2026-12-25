---
name: xu-release-landing
description: "候选冻结、合入主线门禁 E、灰度发布门禁 F 与业务验收关闭的显式发布闭环。"
disable-model-invocation: true
---

# xu-release-landing

仅由用户显式调用，承接已过门禁 D 的候选版本，完成合入主线（门禁 E）与发布、灰度观察、业务验收关闭（门禁 F）。
主 Agent 只编排、核对证据、执行已授权动作和汇报，不代替发布审计、维护者、发布负责人或产品负责人作判断。
合入、推送、发布、放量、回退和开关变更均须分别取得明确授权。

## 入口与交付模式

阶段 E 与阶段 F 可分别单独调用；阶段 F 也可凭已合入基线直接切入，不要求本轮重跑阶段 E，
但台账仍须包含完整且已确认的 E 链。

| 入口 | 输入 | 范围与出口 |
| --- | --- | --- |
| 阶段 E：候选冻结与合入主线 | 门禁 D 证据，`requirements`/`design`/`codeSnapshot`/`testCases`/`candidateBuild`，维护者身份 | 差异核验 → 显式合入授权 → 合入 → 主线集成验证；确认门禁 E 并固定 `versions.mergedRevision` |
| 阶段 F：发布、灰度观察与业务验收关闭 | 已确认门禁 E 的基线，或已合入基线与等价 E 证据；发布环境、监控基线与回退条件 | 发布前置检查 → 灰度观察 → 门禁 F → 产品业务验收；`closed: true` 后关闭 FR |

未指定交付模式时使用 `merge-after-qa`；切换模式须记录理由并重估受影响证据。

| 交付模式 | 适用场景 | 关键差异 |
| --- | --- | --- |
| `merge-after-qa`（默认） | 候选分支或版本先验收，再合入主线并从主线发布 | 阶段 E 合入后须从 `mergedRevision` 重建发布制品，或证明候选制品可由 `mergedRevision` 复现；合入冲突或制品差异须重验 |
| `trunk-based`（可选） | 变更已在主干，以开关或灰度控制暴露 | 阶段 E 核对已合入变更集与开关默认值，不重复合入；发布沿用同一构建，回退优先关开关 |

## 角色与分派

| 角色 | 逻辑标识/独立别名 | 职责 | 隔离 |
| --- | --- | --- | --- |
| 发布审计 Agent | `fr-release-auditor`/`release-auditor` | E：按 `xu-code-review-standards`只读比对 SVN/Git 待合入差异与已验 `codeSnapshot`/`candidateBuild`；F：核对制品哈希、配置/迁移、监控告警、回退预案及灰度指标证据 | 强制只读 `enforced` |
| 发布责任人 | `fr-release-owner`/`release-owner` | 维护者：合入授权与门禁 E；发布负责人：发布/放量/回退决策与门禁 F；产品负责人：业务验收关闭 | `actorType: "external-human"` |

- 审计与决策分离：审计结论不能替代维护者授权，维护者授权也不能替代审计证据。
- 发布审计使用独立上下文，独立于主 Agent 和发布责任人；首次分派即给出完整任务、版本化输入、权限、交付物和完成条件。
- 角色子 Agent 直接履约，禁止再次委派；主 Agent 负责追加分派和核对实际产物。
- 记录稳定 `contextId`、`contextScope` 与 `runHandle`/`resumeHandle`；续接原上下文只更新句柄，换用新上下文须登记新身份和交接。
- `release-owner` 为外部人工，记录非空 `verifiableIdentity` 和 `responsibilities`，
  职责取 `maintainer`、`release`、`product`，允许一人多职责；不虚构 Agent 句柄。
- confirmed E 用 `gates.E.signatory` 固定含 `maintainer` 职责的签核主体，其身份等于 `confirmedBy`，
  并匹配当前 owner 或合法交接链；confirmed F 同样用 `signatory` 固定当前含 `release` 职责的 owner。
- confirmed E/F 的 `decision` 分别绑定候选或发布版本、合入修订（F）、签核人、证据和 signatory；
  pending 不加，重新验收须完整填写新决定。M→R1→R2 后只有当前 R2 可签 F；
  F 后交接给独立产品负责人关闭时，F 保留最后一个 `release` 负责人的签核。
- `closed: true` 另需非空 `businessAcceptanceEvidence` 和含 `product` 职责的
  `businessAcceptanceSignatory` 及绑定版本、接受人、证据和签核主体的 `businessAcceptanceDecision`，
  产品签核人可与 F 的发布负责人不同。
- `from`／`to` 是嵌套身份快照，链中不得插入 reason-only 记录绕过连续性；
  链尾 `to` 的身份、类型和职责须等于当前角色对应字段。
  一人多职责无需 handoff；主 Agent 与审计者不得代签。
- 审计默认 `enforced`；无法强制只读时先报缺口，获用户明确批准后才可降级 `verified-zero-write`，
  并采集前后指纹；指纹漂移即作废结论。
- 分派细节、只读协议与台账字段见 [分派、只读与台账契约](references/dispatch-and-ledger.md)。

## 主流程

### 执行铁律

1. 固定版本追溯链：`requirements`（需求）、`design`（设计）、`codeSnapshot`、`testCases`（用例）、
   `candidateBuild` 与门禁 D 证据须指向同一候选。待合入 diff 与已验版本不一致、夹带无关改动，
   或候选源码、构建输入、制品哈希发生变化时立即停止（`BLOCKED`），重估失效证据。
2. 无维护者对本次合入的显式授权（`gates.E.mergeAuthorized: true`）严禁合入或推送。
   合入与推送是独立动作，须单独授权；合入后核验主线集成/CI 并固定 `versions.mergedRevision`，才能确认门禁 E。
3. 发布前须确认 `rollbackReady: true`，并核对制品哈希、配置/迁移、监控告警和回退预案；
   取得显式发布授权后，才可推进小批量、灰度或试点观察。
4. 灰度指标异常立即触发止损/暂停/回退（`rollbackTriggered: true`），保留现场证据，禁止宣称发布通过；
   缺陷交原开发者按授权批量修复、自验，再通过 `xu-code-review-loop` 交原审查者复审。
   本流程在 `loops.defectReturn.history[]` 记录 `source: "release"` 和 `xu-code-review-loop` 返回的本批轮次 `codeReviewRounds`。每批最多 5 轮，最后一轮可核实同版补证，仍未通过或需要再改版时暂停，进入 `WAIT_USER`。
5. 灰度达标由发布负责人确认门禁 F。合入主线 ≠ 发布成功，部署完成 ≠ 业务验收通过；
   仅当 `releaseAccepted === true` 且产品负责人确认 `businessAccepted === true` 后，才可记 `closed: true` 关闭 FR。
   `businessAccepted === true` 或 `closed === true` 均须记录产品验收证据、signatory 与 decision；
   F pending 时三个接受／关闭标志均为 `false`，且不得保留残留签核或业务验收决定。
   decision 仅做结构化一致性校验，不是密码学签名，真实证据仍须可外部核对。

### 步骤

| 步骤 | 阶段 | 输入与动作 | 完成条件 |
| --- | --- | --- | --- |
| 1. 候选冻结 | E | 汇总门禁 D 证据、需求/设计/用例版本、源码快照、候选构建与制品哈希 | 追溯链完整且同源；候选冻结后源码、构建或配置变化按新候选重估 |
| 2. 差异核验 | E | `release-auditor` 依据 `xu-code-review-standards` 只读比对 SVN/Git 待合入差异与已验版本 | diff 与已验快照/候选构建一致，无无关改动；审计阻塞清零 |
| 3. 授权与合入 | E | 维护者给出 `mergeAuthorized: true` 及目标分支；主 Agent 在单独授权下执行合入或推送 | 合入结果可复核，记录 `versions.mergedRevision` |
| 4. 集成验证 | E | 在主线运行 CI/集成与必要冒烟，核对配置与迁移 | 结果通过且对应 `mergedRevision`；确认门禁 E |
| 5. 发布前置 | F | 核对制品、配置/迁移、监控告警、容量、开关默认值与回退预案 | `rollbackReady: true`，发布授权明确，观察阈值已定 |
| 6. 灰度观察 | F | 小批量、灰度或试点放量，按窗口采集指标与告警 | 指标达标且无未解异常；异常按止损路由处理 |
| 7. 关闭 | F | 发布负责人确认门禁 F；产品负责人验收业务结果 | `releaseAccepted` 与 `businessAccepted` 均为真，`closed: true` |

## 异常路由

| 触发条件 | 动作 | 终态/去向 |
| --- | --- | --- |
| 待合入 diff 与已验 `codeSnapshot`/`candidateBuild` 不一致，或夹带无关改动 | 停止合入，列出差异、受影响路径与失效证据，必要时重开审查 | `BLOCKED`，回到差异核验 |
| 缺维护者显式合入授权，或授权未覆盖目标分支 | 不执行合入或推送，只询问当前所需授权 | `WAIT_USER` |
| 合入后主线 CI/集成失败，或结果不对应 `mergedRevision` | 保留失败证据；修复须回开发闭环重新验证，回退须单独授权 | `BLOCKED`，修复后重走阶段 E |
| 制品、配置/迁移、监控或回退预案证据缺失 | 禁止发布，列出缺失项，补齐后重做前置检查 | `BLOCKED` |
| 灰度指标越界、告警触发或业务异常 | 立即触发止损/暂停/回退，记 `rollbackTriggered: true`，保留现场 | `BLOCKED`，交原开发者修复后再送审（`source: "release"`） |
| 部署完成但产品未验收，或验收证据不足 | 不记 `closed`，不宣称业务通过 | `WAIT_USER` |
| 审计只读失败或前后指纹漂移 | 作废审计结论，报告缺口 | `BLOCKED` |
| 轮次达上限、连续两轮阻塞未减，或单轮超时 | 汇总版本、轮次、已做检查、阻塞与缺口 | `WAIT_USER` |

核验与观察检查轮次可设 `1–20`，默认 3 轮；连续两轮阻塞未减，或单轮预计/实际超 `20–30` 分钟，
进入 `WAIT_USER`，重启不清零。

## 离散终态与交付边界

| 终态 | 使用条件 | 主 Agent 行为 |
| --- | --- | --- |
| `ADVANCE` | 当前步骤证据齐全，角色隔离与授权均满足 | 进入下一步，输出 6–8 行紧凑状态卡 |
| `WAIT_USER` | 等待合入、发布、放量、回退授权，产品验收或停滞决策 | 停下并只询问当前决定，附已完成证据与缺口 |
| `BLOCKED` | 追溯链断裂、diff 不一致、集成失败、制品或回退证据缺失、只读失败或指纹漂移 | 停止推进，报告缺口与失效证据，不宣称通过 |

日常切换和交付末尾输出 6–8 行紧凑状态卡；跨会话交接、台账校验或用户明确要求时，
才输出稀疏 `flow-ledger` JSON（`schemaVersion: 1`）。
默认在对话中输出；仅用户给出保存路径并明确授权时才落盘。合入、推送、发布、放量、回退、
开关变更和对外通知均须分别明确授权。
交付时报告已验证范围：`candidateBuild`、`mergedRevision`、`releaseVersion`、门禁 E/F 状态、
灰度窗口与指标、剩余风险；未验证项不得写成通过。
只有 `releaseAccepted === true` 且 `businessAccepted === true` 才能记 `closed: true`；回退后不得保留发布通过结论。
台账格式见 [分派、只读与台账契约](references/dispatch-and-ledger.md)，
合入与灰度细则见 [合入与灰度发布](references/merge-and-rollout.md)。
