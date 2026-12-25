# 分派、只读与台账契约（自包含，Harness 无关）

本文件定义发布审计与发布责任人的能力驱动分派、两级只读隔离，以及阶段 E/F 的 `flow-ledger` 契约。
不依赖特定 Harness、外部目录或运行时。

## 能力驱动分派

- 角色与别名：发布审计使用 `fr-release-auditor`，独立调用别名 `release-auditor`；
  发布责任人使用 `fr-release-owner`，独立调用别名 `release-owner`。
- 独立上下文：发布审计使用独立上下文，独立于主 Agent 和责任人；
  审计不得由实现者、合入执行者或主 Agent 兼任。
- 首次分派：给出完整任务、版本化输入、权限、交付物、完成条件和停止条件；
  角色直接履约，禁止再次委派（宿主支持时关闭其分派权限）。
- 上下文身份：记录稳定 `contextId`、`contextScope`、`runHandle` 和 `resumeHandle`。
  同一 `contextScope` 下不同角色不得共用 `contextId`（含 `handoffs[]`）。
- 续接与换人：续接原上下文只更新句柄；换用新的同角色上下文才登记新身份和交接。
  交接须带固定版本、审计发现、未结项、授权记录和指纹。
- `handoffs[]` 使用 `reason`、非空 `evidence`、`fromContextId`、`toContextId`、`contextScope`，
  并以嵌套 `from`、`to` 对象保存交接双方身份快照。
  每个快照包含 `actorType: "external-human"`、非空 `verifiableIdentity` 和 `responsibilities` 数组。
  身份交接链中不得插入缺少 `from`／`to` 的 reason-only 记录绕过连续性校验。
  后一项 `from` 必须承接前一项 `to`；链尾 `to` 的身份、类型和职责必须等于当前角色对应字段。
- 外部人工：`release-owner` 记 `actorType: "external-human"`、非空字符串 `verifiableIdentity`
  和 `responsibilities` 数组；职责只取 `maintainer`、`release`、`product`，允许一人承担多项职责。
  不虚构 Agent `runHandle`/`resumeHandle`。
- confirmed `gates.E.signatory` 固定 E 签核主体，包含 `actorType: "external-human"`、
  非空 `verifiableIdentity` 和含 `maintainer` 的 `responsibilities`。
  `signatory.verifiableIdentity` 必须等于 `gates.E.confirmedBy`，且同一身份职责须能在
  当前 `release-owner` 或合法 handoff 的 `from`／`to` 链中匹配；不得按交接先后猜测签核人。
  confirmed E 另含 `decision: {candidateBuild, confirmedBy, evidence, signatory}`；
  候选等于 `versions.candidateBuild`，其余字段与 gate 同名字段深一致。pending 不加。
- F 由当前 `release-owner` 签核，须含 `release` 职责且 `gates.F.confirmedBy` 等于其身份。
  confirmed `gates.F.signatory` 以相同快照结构固定该签核主体，其身份等于 `confirmedBy`，
  并匹配当前 owner 的同一身份职责；M→R1→R2 后只有当前 R2 可签 F，历史 R1 不可再签 F。
  若 F 确认后再交接给不含 `release`、含 `product` 职责的产品负责人关闭（如 M→R1→P 或 M→R1→R2→P），
  则 F 保留交接链中最后一个 `release` 负责人的签核，更早的历史负责人仍不可签 F。
  confirmed F 的 `decision` 为 `{releaseVersion, mergedRevision, confirmedBy, evidence, signatory}`；
  版本分别等于目标发布版本和 `releaseLanding.mergedRevision`，其余字段与 gate 同名字段深一致。
  `businessAccepted: true` 或 `closed: true` 时另用 `releaseLanding.businessAcceptanceSignatory`
  与 `businessAcceptanceDecision` 固定产品验收主体和决定。
- 甲签 E 后交乙、丙，或当前丙签 E，都由 `gates.E.signatory` 明确表达；
  signatory 只固定签核时点，不赋予未在当前角色或合法交接链中出现的身份权限。
- 更换签核人却沿用旧 decision/evidence 必须拒绝；新负责人重新验收须完整填写新 decision。
  decision 只做结构化一致性校验，不是密码学签名，真实证据仍须可从外部来源核对。
- 一人承担多职责时无需构造 handoff；主 Agent 与审计者不得代签。
- 角色不可用：同角色交接；新审计至少复核未结阻塞和指纹，新责任人重新确认授权；
  主 Agent 不得代审、代批或代做发布决策。

## 两级只读隔离

1. **一级 `enforced`（默认必需）**：用宿主只读工具、只读沙箱或隔离只读副本限制写入。
   口头“不要写入”或仅切目录不构成只读隔离。
2. **二级 `verified-zero-write`（仅显式批准后降级）**：无法强制禁写时先停报缺口；
   用户获知缺口并明确批准后，才可继续。派工前后用同一方法采集可核验的工作区/VCS 指纹，
   确认 `beforeFingerprint === afterFingerprint`，并在台账与结论中记录模式、批准记录和指纹。
3. **漂移处理**：检出任何非预期写入或指纹不一致，立即作废审计结论并报告 `BLOCKED`；
   不得用“只读检查”掩盖修改。
4. **动作边界**：审计只读；合入、推送、发布、放量、回退和开关变更由主 Agent 在责任人授权下执行。
   审计不得代执行，也不得在审计窗口内修复。

## 状态卡

日常切换和交付末尾输出 6–8 行紧凑状态卡，记录阶段与终态、交付模式、固定版本、
活跃角色与只读约束、门禁状态、轮次/停滞、阻塞与待确认、下一步。

```text
阶段: E 差异核验 | 终态: ADVANCE | 模式: merge-after-qa
候选: rc-20261201-01 | 快照: git:abc1234 | 合入: 待授权
审计: release-auditor enforced | 责任人: maintainer 待确认
门禁: E pending | F 未开始 | 轮次: 1/3 | 停滞: 0
阻塞: 无 | 待确认: 目标分支与合入授权
下一步: 授权后合入并运行主线集成
```

## flow-ledger 输出

- 触发：跨会话交接、调用 `scripts/validate-ledger.cjs` 或用户明确要求时才输出；
  日常不落盘，仅当用户给出保存路径并明确授权写入时才保存。
- 格式：`schemaVersion: 1`；独立调用置 `meta.standalone: true`；只填写适用字段，
  省略未激活角色和未触达门禁。
- 稀疏：不要复制完整模板；但目标门禁依赖的版本、角色、证据和授权字段不得省略。
- 模式：`meta.mode` 沿用共享 schema 的 `standard`/`lite`；发布交付模式记在
  `releaseLanding.deliveryMode`。
- 角色键：独立台账用 `release-auditor`/`release-owner`；并入 `xu-fr-flow` 时改为
  `fr-release-auditor`/`fr-release-owner`，保留上下文、证据和授权。
- 轮次：`loops.release` 记录 `validRounds`、`maxRounds`、`stagnationCount`、`openBlockers`；
  `maxRounds` 可设 `1–20`，默认 3，连续两轮无进展时不得继续加轮。

### 门禁 E 关键字段

- `versions.codeSnapshot`、`versions.candidateBuild`、`versions.mergedRevision`。
- `roles.release-auditor` 为 `completed` 并记录 `readOnlyMode`。
  confirmed E 的签核以 `gates.E.signatory` 为准，不要求已交接的当前新 owner 也是 `completed`。
- `mergeLanding.candidateBuild`/`codeSnapshot` 与 `versions` 一致，`diffVerified: true`，
  `diffEvidence` 非空。
- `mergeLanding.mergedRevision` 与 `versions.mergedRevision` 一致，
  `integrationCheck.passed: true` 且有证据。
- `gates.E.status: "confirmed"`，`targetVersion` 等于 `candidateBuild`，
  `confirmedBy`、`evidence` 非空，`mergeAuthorized: true`。
- `gates.E.signatory` 含 `actorType: "external-human"`、非空 `verifiableIdentity`
  和含 `maintainer` 的职责；其身份等于 `confirmedBy`，并匹配当前 owner 或合法交接链中的同身份职责。
- confirmed `gates.E.decision` 绑定 `candidateBuild`、`confirmedBy`、`evidence`、`signatory`，
  与目标候选和 gate 同名字段深一致；E pending 不加 decision。
- `loops.release.validRounds` 至少 1，`maxRounds` 在 `1–20`，`stagnationCount` 小于 2，
  `openBlockers` 为空。

### 门禁 F 关键字段

- 先满足门禁 E 的完整链条。
- `versions.releaseVersion` 非空；`releaseLanding.releaseVersion` 与之一致。
- `releaseLanding.mergedRevision` 在 F pending/confirmed 均必填，且等于
  `versions.mergedRevision` 与 `mergeLanding.mergedRevision`。
- `deliveryMode` 为 `merge-after-qa` 或 `trunk-based`。
- `rollbackReady: true`，`rollbackPlanEvidence` 与 `canaryEvidence` 非空。
- `rollbackTriggered: false`；`releaseAccepted: true`。
- `gates.F.status: "confirmed"`，`targetVersion` 等于 `releaseVersion`，
  `confirmedBy`、`evidence` 非空。
- F 签核时点的负责人快照须含非空 `verifiableIdentity` 和 `release` 职责，
  `gates.F.signatory.verifiableIdentity` 等于 `gates.F.confirmedBy`，并匹配当前 `release-owner`
  （若 F 后已交接给不含 `release`、含 `product` 职责的产品负责人，则匹配交接链中最后一个 `release` 负责人）。
- confirmed `gates.F.decision` 绑定 `releaseVersion`、`mergedRevision`、`confirmedBy`、`evidence`、
  `signatory`，与目标版本、`releaseLanding.mergedRevision` 和 gate 同名字段深一致；pending 不加。
- 此时允许 `businessAccepted: false`、`closed: false`，等待产品验收。
  仅产品负责人完成业务验收后才记 `businessAccepted: true`、`closed: true`；
  F confirmed 但尚未业务验收时，不要求且不得残留业务验收证据、signatory 或决定字段。
- `businessAccepted: true` 或 `closed: true` 时均须有非空 `releaseLanding.businessAcceptanceEvidence` 和
  `businessAcceptanceSignatory`；后者含 `actorType: "external-human"`、非空身份及 `product` 职责，
  并匹配当前 owner 或合法交接链中的同身份职责。
- 同时提供 `businessAcceptanceDecision`，结构为 `{releaseVersion, mergedRevision, businessAcceptedBy,
  businessAcceptanceEvidence, signatory}`；版本与发布一致，`businessAcceptedBy` 等于 signatory 身份，
  证据和 signatory 与 `releaseLanding` 同名字段深一致。`closed: true` 另要求 `releaseAccepted: true`
  且 `release-owner` 为 `completed`。
- F 的发布负责人与产品验收 signatory 可以不同，支持乙签 F 后交丙完成产品关闭。

## 校验命令

在仓库根目录执行，把示例路径替换为实际台账路径：

```bash
node scripts/validate-ledger.cjs --gate E --standalone path/to/ledger.json
node scripts/validate-ledger.cjs --gate E --standalone --pending path/to/ledger.json
node scripts/validate-ledger.cjs --gate F --standalone path/to/ledger.json
node scripts/validate-ledger.cjs --gate F --standalone --pending path/to/ledger.json
```

- 默认要求目标门禁为 `confirmed`；门禁 E 还要求 `mergeAuthorized: true`，
  门禁 F 还要求灰度证据和 `releaseAccepted: true`，不要求已经完成业务验收或关闭。
- `--pending` 校验等待中的快照：目标门禁为 `pending`，`targetVersion` 与当前固定版本一致
  （门禁 E 对 `candidateBuild`，门禁 F 对 `releaseVersion`），且不得保留残留的
  `confirmedBy`、`evidence`、`signatory`、`decision` 或业务验收决定；它只说明尚未确认，不代表通过。
- 待确认门禁 E 仍须通过差异核验并保留 `mergeAuthorized: true`，可暂缺 `mergedRevision`、
  `integrationCheck` 和 `release-owner` 完成记录；待确认门禁 F 也须具备完整且已确认的 E 链，
  其中 E 签核来自 `gates.E.signatory`，不要求当前新 owner 为 `completed`。
- 待确认门禁 F 须保留版本、模式、`rollbackReady`、回退证据与一致的 `mergedRevision`，
  `releaseAccepted`、`businessAccepted`、`closed` 必须均为 `false`；
  当前 owner 可为 `active`，可暂缺 `canaryEvidence` 和 owner 完成记录。
- 路径参数可用 `-` 从标准输入读取；退出码 `0` 表示通过，`1` 表示校验错误，
  `2` 表示参数、读取或 JSON 解析错误。
- `--standalone` 允许使用独立别名和只含发布字段的台账。门禁 E 独立校验仅不递归门禁 D；
  门禁 F 独立校验仍须完整且已确认的 E 链，不能省略 E 证据。
- 从已合入基线直接进入 F 时，仍须提供 `versions.mergedRevision`、完整 `mergeLanding`、
  `gates.E` 及对应角色与集成证据；无需本轮重跑 E，不等于跳过 E。
- 并入 `xu-fr-flow` 后按 `fr-*` 键合并，并复核上下文、门禁 D 与 E/F 证据。
- 不得为了通过校验删改证据或把 `pending` 改成 `confirmed`；先补齐实际证据。

## 最小可校验样例

以下为完整确认态样例，同时包含 `mergeLanding`、`releaseLanding`、`gates.E` 与 `gates.F`，
可直接通过 `node scripts/validate-ledger.cjs --gate F --standalone`。

```json
{
  "meta": { "schemaVersion": 1, "standalone": true, "taskId": "REL-2026-001", "mode": "standard", "preDraftCases": false, "updatedAt": "2026-12-01T16:00:00+08:00" },
  "versions": {
    "codeSnapshot": "git:abc1234",
    "candidateBuild": "rc-20261201-01",
    "mergedRevision": "git:def5678",
    "releaseVersion": "v1.4.0"
  },
  "roles": {
    "release-auditor": {
      "status": "completed",
      "contextId": "ctx-rel-aud-1",
      "contextScope": "root-tree-01",
      "runHandle": "run-rel-aud-1",
      "readOnlyMode": "enforced"
    },
    "release-owner": {
      "status": "completed",
      "actorType": "external-human",
      "verifiableIdentity": "maintainer",
      "responsibilities": ["maintainer", "release", "product"],
      "contextId": "human-rel-owner",
      "contextScope": "root-tree-01"
    }
  },
  "mergeLanding": {
    "candidateBuild": "rc-20261201-01",
    "codeSnapshot": "git:abc1234",
    "diffVerified": true,
    "diffEvidence": "xu-code-review-standards diff matches approved snapshot",
    "mergedRevision": "git:def5678",
    "integrationCheck": { "passed": true, "evidence": "mainline CI green" }
  },
  "releaseLanding": {
    "releaseVersion": "v1.4.0",
    "mergedRevision": "git:def5678",
    "deliveryMode": "merge-after-qa",
    "rollbackReady": true,
    "rollbackPlanEvidence": "verified rollback playbook and previous artifact hash",
    "canaryEvidence": "canary 10% healthy for 30m, error rate 0%",
    "rollbackTriggered": false,
    "releaseAccepted": true,
    "businessAccepted": true,
    "closed": true,
    "businessAcceptanceEvidence": "product acceptance record PROD-2026-001",
    "businessAcceptanceSignatory": {
      "actorType": "external-human",
      "verifiableIdentity": "maintainer",
      "responsibilities": ["maintainer", "release", "product"]
    },
    "businessAcceptanceDecision": {
      "releaseVersion": "v1.4.0",
      "mergedRevision": "git:def5678",
      "businessAcceptedBy": "maintainer",
      "businessAcceptanceEvidence": "product acceptance record PROD-2026-001",
      "signatory": {
        "actorType": "external-human",
        "verifiableIdentity": "maintainer",
        "responsibilities": ["maintainer", "release", "product"]
      }
    }
  },
  "gates": {
    "E": {
      "status": "confirmed",
      "targetVersion": "rc-20261201-01",
      "confirmedBy": "maintainer",
      "evidence": "merge-approval-1",
      "mergeAuthorized": true,
      "signatory": {
        "actorType": "external-human",
        "verifiableIdentity": "maintainer",
        "responsibilities": ["maintainer", "release", "product"]
      },
      "decision": {
        "candidateBuild": "rc-20261201-01",
        "confirmedBy": "maintainer",
        "evidence": "merge-approval-1",
        "signatory": {
          "actorType": "external-human",
          "verifiableIdentity": "maintainer",
          "responsibilities": ["maintainer", "release", "product"]
        }
      }
    },
    "F": {
      "status": "confirmed",
      "targetVersion": "v1.4.0",
      "confirmedBy": "maintainer",
      "evidence": "release-signoff-1",
      "signatory": {
        "actorType": "external-human",
        "verifiableIdentity": "maintainer",
        "responsibilities": ["maintainer", "release", "product"]
      },
      "decision": {
        "releaseVersion": "v1.4.0",
        "mergedRevision": "git:def5678",
        "confirmedBy": "maintainer",
        "evidence": "release-signoff-1",
        "signatory": {
          "actorType": "external-human",
          "verifiableIdentity": "maintainer",
          "responsibilities": ["maintainer", "release", "product"]
        }
      }
    }
  },
  "loops": {
    "release": { "validRounds": 1, "maxRounds": 3, "stagnationCount": 0, "openBlockers": [] }
  }
}
```

该样例演示一人多职责的完整确认链；多负责人按上述 handoff 原则保留各签核时点快照。
等待态不要直接改 `status` 后复用，
应删除未发生的合入/发布结论并保留实际证据。
真实稀疏台账可省略未激活角色、未触达门禁和无关版本字段；
但 `--gate E` 至少保留 E 链，`--gate F` 至少保留 E 链与 F 链。
