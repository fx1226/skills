# 分派、只读与台账契约（自包含，宿主无关）

本文件定义需求细化的独立上下文分派、只读隔离、状态卡和稀疏台账，不依赖外部目录或特定宿主。

## 能力驱动的独立上下文分派

本技能仅定义 `fr-requirements` 一个专业角色；所有模式均须由该角色直接完成实质取证与产出。
主 Agent 按当前宿主能力创建独立上下文，不得把主 Agent 的检查冒充角色产物。

| 字段 | 含义 | 记录要求 |
| --- | --- | --- |
| `contextId` | 角色上下文的稳定身份 | 同一 `contextScope` 内不同角色不得复用 |
| `contextScope` | 上下文隔离边界或任务树 | 与后续续接和移交使用同一口径 |
| `runHandle` | 当前实际运行的句柄 | 每次取得实际产物时记录 |
| `resumeHandle` | 后续续接该上下文的句柄 | 续接只更新句柄，不伪造新上下文 |
| `handoffs` | 更换上下文时的交接记录 | 写明原因、版本、未结项和接收方 |

首次分派一次性提供角色、固定输入、需求版本、权限、交付物、轮次和完成条件，不先建占位会话。
角色直接履约，禁止再次委派；宿主可限制分派能力时应收紧。
若角色把工作转交下层、只转述结论，该产物不能作为指定独立角色的正式交付。
返工优先通过 `resumeHandle` 续接原角色；只有上下文失配或不可用时才新建同角色上下文并登记交接。
外部人工分析记 `actorType: "external-human"` 与可核对身份，不填造 `runHandle` 或 `resumeHandle`。

## 两级只读隔离协议

1. **`enforced`（默认必需）**：通过宿主只读工具、只读沙箱或隔离只读副本实际禁止写入。
   仅口头要求“不要改”不构成隔离。取证范围应覆盖需求材料、代码快照和必要的版本状态。
2. **`verified-zero-write`（显式批准后降级）**：无法强制禁写时，先停止并向用户报告缺口。
   用户明确批准后，记录 `readOnlyEvidence.userApprovedDegradation: true` 和 `approvalRef`。
   派工前和返回后以同一方法采集目标工作区／版本库 `beforeFingerprint` 与 `afterFingerprint`。
   指纹至少覆盖目标范围的状态、受跟踪差异和相关内容哈希；临时文件排除项须预先声明。

只有两个指纹完全一致且无其他非预期写入时，方可接受结果。
任一漂移都使该轮基线和体检结论作废，不得沿用部分结论，并进入 `BLOCKED`。
降级运行必须如实记为 `verified-zero-write`，不得伪标为 `enforced`。

## 日常紧凑状态卡

日常切换、门禁等待和交付末尾输出 6–8 行；未激活字段合并，不为凑行数制造空项。

```text
模式／终态：standard / WAIT_USER
任务／版本：REQ-2026-001，req-v1
阶段：需求基线与可行性
角色：fr-requirements / completed / ctx-req-1
只读：enforced
门禁：A pending
轮次：1/3，停滞 0，未解阻塞 0
下一步：等待用户确认需求基线与可行性
```

## 按需稀疏台账

仅在跨会话交接、调用 `scripts/validate-ledger.cjs` 或用户明确要求时输出 `flow-ledger`。
日常对话只给状态卡，不每轮倾倒 JSON。台账使用 `schemaVersion: 1`，省略未激活角色、门禁和空环。

| 区域 | 本技能使用的字段 | 约束 |
| --- | --- | --- |
| `meta` | `schemaVersion`、`standalone`、`taskId`、`mode`、`preDraftCases`、`updatedAt` | `lite` 另附五项 `liteRedlines` 布尔值 |
| `versions` | `requirements` | 门禁 A／AB 均绑定具体 `req-vN` |
| `roles` | `fr-requirements` 的身份、状态、句柄和只读证据 | 完成态必须有实际产物 |
| `gates` | `A` 或 `AB` 的状态、目标版本、确认人和证据 | 仅确认对应需求版本与授权 |
| `loops` | `requirements` 的有效轮次、上限、停滞和未解阻塞 | `maxRounds` 为 `1–20` |

独立运行使用 `meta.standalone: true`。被 `xu-fr-flow` 调用时以父台账为主：
只合并 `versions.requirements`、`roles.fr-requirements`、`gates.A` 或 `gates.AB`、`loops.requirements`；
保留父流程其他角色、门禁、版本、回流与历史，不重置有效轮次，不用独立台账覆盖父上下文。

### 最小稀疏样例

以下样例对应 `standard`、`fr-requirements` 已完成、门禁 A 待确认的状态：

```json
{
  "meta": { "schemaVersion": 1, "standalone": true, "taskId": "REQ-2026-001", "mode": "standard", "preDraftCases": false, "updatedAt": "2026-12-01T16:00:00+08:00" },
  "versions": { "requirements": "req-v1" },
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
    "A": { "status": "pending", "targetVersion": "req-v1", "confirmedBy": null, "evidence": null }
  },
  "loops": {
    "requirements": { "validRounds": 1, "maxRounds": 3, "stagnationCount": 0, "openBlockers": [] }
  }
}
```

从仓库根目录将该 JSON 作为标准输入交给台账校验器：

```bash
node scripts/validate-ledger.cjs --gate A --pending -
```

仅当用户明确给出保存路径并授权写入时才落盘；台账保存不等于门禁 A／AB 已确认。
