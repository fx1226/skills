---
name: xu-qa-acceptance
description: "QA 系统测试跟踪、风险专项裁剪与候选版本门禁 D 验收证据汇总。"
disable-model-invocation: true
---

# xu-qa-acceptance

承接 `xu-dev-ut-loop` 的 `qa-handoff`，或独立调用时传入的候选构建、代码快照与变更范围。
本技能负责交接版本核对、风险专项裁剪、外部 QA 实测与缺陷回流跟踪，以及汇总门禁 D（QA 与候选版本验收）准出证据。
主 Agent 只编排、核对和转交，严禁代替真实 QA 执行系统测试，也不得代签 QA 通过。

## 入口

仅在用户显式调用 `$xu-qa-acceptance` 时启动；普通提测、发版或缺陷讨论不自动进入本技能。
入口必须固定同一候选版本的 `codeSnapshot`、`testCases`、`buildOrDevice` 或 `candidateBuild` 和变更范围。

| 模式 | 输入 | 必须满足 |
| --- | --- | --- |
| 交接续接 | `xu-dev-ut-loop` 的 `qa-handoff`、候选构建、变更范围与真实 QA 负责人 | 研发必测项已闭环，交接版本与当前候选一致 |
| 独立调用 | `versions.candidateBuild`、`codeSnapshot`、变更范围、`testCases` 与真实 QA 负责人 | 提供与候选版本对应的研发 UT 必测结论或可核对的等价证据 |

独立调用未提供 `qa-handoff` 时，仍须核对研发必测结论、用例确认状态和候选构建来源。
候选构建、代码快照、用例版本或必测结论任一项不一致时，进入 `BLOCKED`，不得沿用旧 QA 结论。

## 角色与分派

| 角色 | 逻辑标识 | 职责 | 身份与只读级别 |
| --- | --- | --- | --- |
| QA 审计 Agent | `fr-qa-auditor`（独立调用别名 `qa-auditor`） | 核对交接版本、评估风险专项、审查外部 QA 回填证据与阻塞项 | 独立上下文，强制只读 `enforced` |
| 真实 QA 负责人 | `fr-qa-owner`（独立调用别名 `qa-owner`） | 执行端到端系统测试、回归和专项测试，给出准出结论 | `actorType: "external-human"` |

- `qa-auditor` 使用独立上下文，且独立于主 Agent、研发、UT 执行者和 QA 负责人。
- `qa-auditor` 默认 `enforced`；无法强制禁写时先报告缺口，获用户明确批准并采用前后指纹一致的
  `verified-zero-write` 后才可继续，指纹漂移立即作废结论。
- `qa-owner` 是真实 QA 或专项测试负责人，记录非空 `verifiableIdentity`；
  confirmed D 增加 `gates.D.signatory`，含 `external-human` 类型、非空身份和 `qa` 职责；
  其身份等于 `confirmedBy`，并匹配当前 owner 或合法交接链，不得虚构 Agent 句柄。
- confirmed D 的 `decision` 固定 `candidateBuild`、`confirmedBy`、`evidence`、`signatory`，
  与候选及 gate 同名字段深一致；pending 不加，重新验收须填写完整新决定。
- 当前新 QA owner 不得倒签旧候选的既有 D。身份交接不得插入 reason-only 记录绕过连续性；
  链尾 `to` 的身份、类型和职责须等于当前角色对应字段。
- 首次分派即给出完整任务、固定版本、证据位置、权限、交付物和完成条件。
- 角色子 Agent 直接履约，禁止再次委派；主 Agent 只负责追加分派和结果核对。
- 分派身份、只读证据与交接格式遵循 [分派与台账契约](references/dispatch-and-ledger.md)。

## 主流程

| 步骤 | 输入与动作 | 完成条件 |
| --- | --- | --- |
| 1. 核对入口与版本链 | `qa-auditor` 只读核对 `codeSnapshot`、`testCases`、`buildOrDevice` / `candidateBuild` 与 `qa-handoff` 必测结论 | 版本一致，必测项已闭环，角色和证据可核对；否则 `BLOCKED` |
| 2. 裁剪风险专项 | `qa-auditor` 按 [风险专项与验收标准](references/risk-and-acceptance.md) 判定五类专项的 `required` / `waived` | 每项有触发依据或豁免理由，输出 QA 与专项验收清单 |
| 3. 跟踪实测与回流 | 将清单交真实 QA 执行，收集回填证据；按归因分流缺陷并跟踪复审、重建和复测 | QA 轮次完整，代码缺陷经独立复审与新候选复测闭环 |
| 4. 汇总门禁 D | `qa-auditor` 核对 QA 汇总、必跑专项和剩余风险，主 Agent 形成候选验收包 | 满足准出条件后交付，并等待有权负责人确认门禁 D |

完成步骤 2 后进入 `WAIT_USER`，等待外部 QA 实测和证据回填；不得把计划、清单或推测写成实测通过。
风险专项按变更面裁剪：低风险文档或文案改动可豁免长稳；高风险改动必须覆盖适用的性能／容量、长稳、升级回退、
故障恢复及安全权限专项。每个 `waived` 项须附与当前版本绑定的具体理由和决定人。

步骤 3 固定当前 `candidateBuild`，先完成本轮可执行范围再批量回流，避免中途换版本污染证据。
代码缺陷交原开发者按授权批量修复、自验，再通过 `xu-code-review-loop` 交原审查者复审。
本流程在 `loops.defectReturn.history[]` 记录 `source: "qa"` 和 `xu-code-review-loop` 返回的本批轮次 `codeReviewRounds`。每批最多 5 轮，最后一轮可核实同版补证，仍未通过或需要再改版时暂停，进入 `WAIT_USER`。
复审通过、重建并由 `xu-dev-ut-loop` 复测后刷新 `candidateBuild`，旧 QA 证据按失效规则重估。
用例缺陷转 `xu-test-case-loop`；需求或设计歧义回对应上游；环境或数据阻塞在恢复条件后补测。

QA 核验轮次的 `maxRounds` 取 `1–20`；连续两轮阻塞未减或单轮预计／实际超过 `20–30` 分钟时触发护栏。
达到任一停止线时进入 `WAIT_USER`，报告版本、轮次、已关闭项、未解阻塞和预计耗时。

步骤 4 只有在 QA 实测汇总支持当前候选、全部 `required` 专项通过且无未解阻塞时才可汇总通过证据。
存在剩余风险时，增加含 `risk` 职责的 `qaAcceptance.riskAcceptanceSignatory`，
其身份等于 `riskAcceptedBy` 并匹配当前 owner 或合法交接链，同时保留非空 `riskAcceptanceEvidence`。
`riskAcceptanceDecision` 还须绑定候选、`residualRisks` 及上述接受人、证据、signatory；新增风险须重新接受。
接受后交接不改写该签核主体，也不得以新负责人身份倒签旧记录。
`qa-auditor` 和主 Agent 不得代签；无剩余风险时无需 `risk` 职责和上述风险接受字段。
候选验收包交付后进入 `WAIT_USER`，等待确认门禁 D。
decision 仅校验结构一致性，不构成密码学签名；真实证据仍须可外部核对。
门禁 D 通过后方可进入 `xu-release-landing`；本技能不自动启动发布、合入、部署或提交。

## 异常路由

| 触发条件 | 动作 | 终态／去向 |
| --- | --- | --- |
| 候选构建、代码快照、用例或环境漂移 | 标记受影响证据失效，重估风险与必测范围 | `BLOCKED`，恢复同一版本链后重入 |
| QA 负责人未回填或身份不可核对 | 保留清单与版本，不补造结果；可核对的新负责人按同角色交接 | `WAIT_USER` 或 `BLOCKED` |
| 确认为代码缺陷 | 整轮结束后交原开发者批量修复再转 `xu-code-review-loop`，记录 `source: "qa"` | 复审、重建、复测后回到步骤 1 |
| 用例步骤或预期有误 | 转 `xu-test-case-loop`，重新评审并确认受影响用例 | 更新用例版本后重测 |
| 需求或设计歧义 | 回对应上游确认基线，重新评估验收范围和专项 | 回到最早受影响阶段 |
| 环境、设备或数据受阻 | 记录阻塞、恢复条件和未测项，恢复后补测 | 不得误报通过或归因代码 |
| QA 审计无法强制只读或指纹漂移 | 停报缺口；未获降级批准或无法证明零写入时作废结论 | `BLOCKED` |
| 达到 `1–20` 轮次上限、连续两轮阻塞未减或超过 `20–30` 分钟 | 停止自动推进，汇报进展与决策项 | `WAIT_USER` |
| 门禁 D 待确认或剩余风险未获接受 | 保留候选验收包和 `gates.D.status: "pending"` | `WAIT_USER`，不得代签 |

## 离散终态与交付边界

每个步骤只能落入以下一种终态：

| 终态 | 使用条件 | 主 Agent 行为 |
| --- | --- | --- |
| `ADVANCE` | 当前步骤证据齐全且通过；最终门禁 D 已由有权负责人确认 | 进入下一步或允许后续流程，不越过缺失授权 |
| `WAIT_USER` | 等待 QA 实测回填、风险接受、门禁 D 确认、只读降级或停滞决策 | 停下并只询问当前所需决定 |
| `BLOCKED` | 角色缺失、版本链断裂、隔离失败、指纹漂移或必测未闭环 | 停止推进，报告缺口，不宣称 QA 通过 |

日常切换和交付末尾输出 6–8 行紧凑状态卡。
跨会话交接、调用台账校验或用户明确要求时，才输出稀疏 `flow-ledger` JSON（`schemaVersion: 1`）。
默认在对话中输出 Markdown 和候选验收包；只有用户给出保存路径并明确授权时才落盘。
提交、推送、合入、部署、设备改状态和对外发送验收材料均须分别取得授权。
