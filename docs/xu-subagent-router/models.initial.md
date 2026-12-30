# 模型与资源（初稿存档）

> 以下内容仅保留初稿的选型依据。当前模型顺序和强度建议见[子 Agent 路由](../../xu-subagent-router/SKILL.md)。

个人模型池快照：2026-12-27。下表是基于公开评测和个人资源偏好的**选型建议**，不是本地实测排名。名称用于识别模型，不是跨宿主通用的调用参数。实际权限、窗口和档位以当前接入为准。

## 按任务比较候选

| 渠道 | 模型 | 适合交付什么 | 选择时注意 |
| --- | --- | --- | --- |
| Codex | GPT-6.3 Astra | 高风险评审、跨模块根因分析、架构权衡 | 常规开发先考虑 Sol；困难任务也不必默认最高档 |
| Codex | GPT-6.2 Sol | 工程实现、常规审查、技术调研 | 多处证据冲突且难验证时考虑 Astra |
| Codex | GPT-6.1 Terra | 范围清楚的修改、重构、测试与界面操作 | 若需要最高档，先比较 Sol 中档 |
| Codex | GPT-6 Luna | 分类、清单、格式转换和可核对的摘要 | 不以简单提取表现推断复杂终端执行能力 |
| Kimi Code | Kimi K3.1 Pro | 长文档交叉核对、设计评审、终端分析 | 终端表现不代表仓库实现也占优；确认当前路由开放所需窗口 |
| Kimi Code | Kimi K2.8 Preview | 长材料整理、代码补全、明确的小修改 | 当前池中对应 `kimi-for-coding`；独立对照不足，勿套用 K3 成绩 |
| MiniMax | MiniMax-M4 | 长上下文工程实现、多步骤执行 | 复杂任务消耗较大，简单提取优先 Flash |
| MiniMax | MiniMax-M3.1-Flash | 大批量材料处理、轻量编码与工具辅助 | 多步任务难以逐步验收时优先 M4 |
| Richsun | GLM-5.4 | 综合方案分析、技术调研、工程任务 | 不因版本更新就替代专项审查候选 |
| Richsun | GLM-5.3 | 缺陷发现、独立代码审查 | 审查与落实修改是不同能力，复杂实现另选 |
| Richsun | GLM-5.3 Flash | 轻量编码、简单修复、批量处理 | 多步骤自主执行不是首选 |
| Richsun | DeepSeek-V4.1-Flash-1017 | 日间检索、调用关系、清单与可单独验收的修改 | 按目前显示的 1017 判断，未确认后台升级前不用 1214 成绩 |

## 按渠道判断成本

月费是订阅背景，无法直接换算为单次任务成本。同一模型换渠道时，重新核对授权、计费方式与可用窗口。初稿的资源条件见[交接记录](HANDOFF.md#初稿选型依据存档)。

| 渠道 | 资源与用量边界 |
| --- | --- |
| [Codex Pro 100](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers) | US$100/月，ChatGPT 与 Codex 共享周额度。四款模型不是四份额度。 |
| [Kimi Code 老版 Allegretto](https://www.kimi.com/code/docs/kimi-code/membership.html) | ¥199/月，5 小时滚动窗口及会员共享月额度；按新版公告，老套餐已取消周限。 |
| [MiniMax](https://platform.minimaxi.com/docs/m-plan/token-plan-notice) | ¥119/月，未确认是旧 Token Plan Max 还是 M Plan Explore。仅在确认新版后采用 [M4 只扣周额度、M3.1 Flash 同时受 5 小时和周窗口限制](https://platform.minimaxi.com/docs/m-plan/usage-rules)的规则。 |
| Richsun | 企业内部网关。DeepSeek 本地部署，服务时段内理论不限量；其余模型按原价累计，共用同一日预算。 |

## 复核依据

- [Artificial Analysis 分项榜](https://artificialanalysis.ai/leaderboards/models?status=all) 和 [LiveBench 2.0](https://livebench.ai/)：分开看仓库编程、终端、文档和长程执行。只在同版、相近设置下比较。标称窗口不保证能找全长文细节。
- [MacroscopeBench][macro] 与 [Qodo][qodo] 看缺陷发现与误报；[GoodCodeBench](https://arxiv.org/html/2612.07307v5) 看落实评审意见后的可维护性。
- 核对版本与别名：[Kimi Code 模型表](https://www.kimi.com/code/docs/en/kimi-code/models.html)、[MiniMax M4](https://github.com/MiniMax-AI/MiniMax-M4)、
  [GLM-5.4](https://docs.bigmodel.cn/cn/guide/models/glm-5.4)、[DeepSeek 1017 与 1214](https://api-docs.deepseek.com/zh-cn/news/news261214/)。

以上链接用于维护时复核，不要求派发前联网。调整推荐时保留能复现误选的场景，避免把单次限流或个别任务表现当作长期结论。

[macro]: https://fireworks.ai/specialized-intelligence-index/benchmarks/code-review/macroscope-code-review-benchmark
[qodo]: https://fireworks.ai/specialized-intelligence-index/benchmarks/code-review/qodo-code-review-benchmark
