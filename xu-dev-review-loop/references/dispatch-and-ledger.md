# 分派、只读与台账契约（自包含，Harness 无关）

本文件独立定义能力驱动分派、两级只读隔离与 `flow-ledger` 契约，不依赖外部目录或特定 Harness。

## 能力驱动独立上下文分派

- **绑定角色**：按 [角色与职责](../SKILL.md#角色与职责) 确定 `developer` 的经办者。送审材料就绪后，为该 Bug 或新功能绑定独立的 `code-reviewer`，各轮续接同一对上下文。这两个名称标识职责；宿主提供通用独立上下文时，可在分派中指定职责与权限。
- **上下文身份与句柄分离**：记录稳定 `contextId`、`contextScope`、`runHandle` 和 `resumeHandle`。
  同一 `contextScope` 下不同角色不得共用 `contextId`（含 `handoffs[]`）。
  续接原上下文只更新句柄；换用新的同角色上下文才登记新身份和交接。
- **交接**：派给 Reviewer 的首份任务含版本化 diff、填写好的送审说明、自验结果、只读权限和完成条件。如属复审，再给出上轮结论、逐项答复与增量。除下述主 Agent 移交开发角色的情形外，仅在原会话确实不可续接时记录原因并同角色交接。
  已分派的角色子 Agent 直接履约，禁止再次委派（宿主支持时关闭其分派权限）。
  外部人工代码审查记 `actorType: "external-human"` 与可核对身份，不虚构 Agent 会话。

### 多项目并行

- 主 Agent 从自验前开始按项目并行派工，分别交代项目根目录、任务、允许的改动和验证范围、权限及交付要求。并行写入范围不得重叠；共享资源上的冲突操作错开执行。
- **开发子 Agent 模型**：逐项目按以下顺序选择，选定后直接并行派工，无需另行确认。此规则不改变 Reviewer 的模型配置。
  1. 用户明确指定开发子 Agent 的模型时，按指定设置，优先于子 Agent 自带配置。
  2. 用户未指定、开发子 Agent 已有模型配置时，直接沿用该配置。宿主不传覆盖项即可沿用时，不传覆盖项。
  3. 用户未指定且开发子 Agent 无模型配置时，使用主会话当前的模型提供方、模型及变体（如有）。优先使用宿主继承，不能保证一致时显式设置。
  若宿主无法按选定配置启动，将受影响项目标为 `BLOCKED` 并报告原因，不擅自换模型或由主 Agent 代做。
- 主 Agent 收到该项目的实际送审材料后才分派其独立只读 Reviewer，无需等待其他项目。按项目转交答复与增量，分别记录快照、双方会话、证据、轮次、授权与结论；返工和复审续接原经办者。
- 若从单项目切换为并行，将主 Agent 已承担的开发工作按同角色交给该项目的开发子 Agent，记录切换原因并保留原快照、证据、审查记录和轮次。并行批次只剩一个项目时仍沿用已绑定的角色。

## Reviewer 两级只读隔离协议

1. **一级（`enforced`，默认必需）**：用宿主只读工具、只读沙箱或隔离只读副本限制写入。
   口头“不要写入”或仅切目录不构成只读隔离。
2. **二级（`verified-zero-write`，仅显式批准后降级）**：无法强制禁写时，先停报缺口；
   用户获知缺口并明确批准后，才可继续派工。派工前后采集可核验的工作区／VCS 指纹，
   确认 `beforeFingerprint === afterFingerprint`，并在台账与结论中标注模式、批准记录和指纹。
   检出任何非预期写入或漂移时，立即作废审查结论并报告阻塞。开发者需要新增本地测试材料补证时，在只读核验窗口之外执行，再把证据交给原 Reviewer。

## 状态卡与按需台账

日常切换和交付末尾输出 6–8 行紧凑状态卡，记录步骤与结论、已审版本、开发者与 Reviewer、只读约束、轮次和待解决的问题。
跨会话交接、调用台账校验或用户明确要求时，才输出稀疏 `flow-ledger` JSON（`schemaVersion: 1`）。
独立台账使用 `meta.standalone: true` 与下例角色键。需要核验开发自验与审查交接证据时，在仓库根目录运行 `node scripts/validate-ledger.cjs --gate ut-entry path/to/ledger.json`，将示例路径替换为实际台账路径。若从标准输入读取 JSON，将路径参数改为 `-`。
仅当用户明确给出保存路径并授权写入时才落盘。

```json
{
  "meta": { "schemaVersion": 1, "standalone": true, "taskId": "DEV-2026-001", "updatedAt": "2026-11-24T16:00:00+08:00" },
  "versions": { "codeSnapshot": "git:abc1234+diff:7bc91d2", "buildOrDevice": "build-20261124-01" },
  "roles": {
    "developer": {
      "status": "completed",
      "contextId": "ctx-dev-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-dev1"
    },
    "code-reviewer": {
      "status": "completed",
      "contextId": "ctx-rev-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-rev1",
      "readOnlyMode": "enforced"
    }
  },
  "utEntry": {
    "codeSnapshot": "git:abc1234+diff:7bc91d2",
    "devSelfTest": { "passed": true, "snapshot": "git:abc1234+diff:7bc91d2", "evidence": "unit tests 42/42" },
    "devDiffSelfReview": { "passed": true, "snapshot": "git:abc1234+diff:7bc91d2", "evidence": "reviewed full diff" },
    "codeReview": { "passed": true, "snapshot": "git:abc1234+diff:7bc91d2", "openBlockers": 0, "evidence": "approved R1" }
  },
  "loops": { "code": { "validRounds": 1, "maxRounds": 6, "stagnationCount": 0, "openBlockers": [] } }
}
```

## 由其他工作流复用

调用方可以传入已绑定的开发者与 Reviewer，也可以在开发者自验通过后分派独立 Reviewer。角色名称的转换只涉及调用方的记录，两位经办者的上下文、权限、证据与轮次随交接保留。

例如，`xu-fr-flow` 在阶段 3 由已绑定的开发者实现并送审，由外层主 Agent 分派或续接 Reviewer。写回其完整台账时，`developer` 对应 `fr-developer`，`code-reviewer` 对应 `fr-code-reviewer`。已有的独立旧台账也可按原有 `fr-*` 键读取。
