# 完整山石 UT 默认格式

本文件用于 Hillstone 完整 UT 文档任务；仅撰写或修订单条、若干条用例时，只使用第六节标准用例表，不输出完整文档骨架。用户给了任何实际模板，都以用户模板为准，不混入本骨架。

本格式吸收山石 UT 模板和编写指南中的结构与填写要求；《UT编写指南以及总体要求》本身不作为成稿章节输出。

## 一、文档结构

```text
<Feature Name> Unit Testing Specification

Reviewers（文档审批人）
Modification History（修改历史）
Table of Contents

1  Testing Overview（总体测试说明）
2  单元测试环境
3  CLI Testing（命令行测试）
4  Front and back interface Testing（前后台接口测试）
5  WebUI Testing（WebUI 测试）
6  RESTful API Testing（RESTful API 测试）
7  SNMP Testing（SNMP 测试）
8  HSM Testing（HSM 测试）
9  Function Testing（软件功能测试）
10 SYSLOG Testing（日志测试）
11 Debug Testing（调试命令）
12 Capacity Testing（容量测试）
13 Memory & Performance Testing（内存与性能测试）
14 Typical Case Testing（典型案例测试）
15 Security Testing（安全方面测试）
16 Other Testing（其他方面测试）
17 Testing Tips To QA（对 QA 补充测试建议）
18 References & Attachment（参考与附件）
19 Glossary（术语表）
20 Review Action Items（评审纪要）

End of Document
```

各测试章按“测试类别 → 测试点 → 用例表”组织。每章都须经过分析并给出内容；确实不适用时写 `N/A`，不留没有解释的空章，也不为了填满模板而编造用例。

大型项目拆成多个子 UT 时，在第 1 章说明拆分关系；已完成的补充 UT 同时列入第 18 章。

## 二、前置页面

### Reviewers（文档审批人）

| Department（部门） | Name（姓名） | Approval Date（批准日期） |
| --- | --- | --- |
| Software（软件） |  |  |
| Software（软件） |  |  |
| QA（测试） |  |  |
| QA（测试） |  |  |

设计阶段不预填审批信息。

### Modification History（修改历史）

| Revision（版本） | Date（日期） | Author（作者） | Comments（修改说明） |
| --- | --- | --- | --- |

只记录真实版本、日期、作者和修改内容。

### Table of Contents

Markdown 输出使用可跳转的章节索引；每次增删章节后同步更新。Word 输出使用自动目录。

## 三、Testing Overview（总体测试说明）

先写需求或 FD 功能点到测试项的映射，再保留执行统计区域。

### 需求与测试项映射

| Requirement / FD Item | Test Item / Case | Coverage Note |
| --- | --- | --- |
|  |  |  |

- 映射到真实章节、测试点或用例编号。
- 覆盖说明用于解释拆分、合并、子 UT 归属或有依据的限制，不写空泛的“已覆盖”。
- 映射依据不足时先澄清，不虚构需求编号。

### 总体测试报告

```text
总的测试项个数：
已完成测试项个数：
已完成测试项的通过率：
UT 文档工程师：              测试工程师：
测试起始日期以及完成日期：
```

设计阶段以上执行数据留空。执行稿只根据真实执行记录计算，分母和统计口径保持一致。

### 测试失败项分析

| Item No. | Short Description | Analyze of the problem | Actions item |
| --- | --- | --- | --- |
|  |  |  |  |

失败分析区分产品缺陷、环境问题、用例问题和未决原因；没有证据时不写确定根因。

## 四、单元测试环境

写清理解整套用例所需的拓扑、设备或仿真环境、软硬件版本、基础配置、公共账号或权限、工具及观测入口。

- 公共内容只在本章维护一次，用例中只写与公共环境不同的部分。
- 拓扑中的设备、接口、地址和连接关系应能对应到步骤。
- 版本、工具参数和测试数据位置必须真实可用。
- 模拟器或测试替身注明已验证契约和未证明范围，不替代真实环境的必要验证。

## 五、各测试章的内容边界

| 章节 | 关注内容 |
| --- | --- |
| CLI Testing | 配置、查询、清除等命令的参数、返回、状态读回及对象隔离 |
| Front and back interface Testing | 前后台接口的设置、查询、删除、异常返回和状态一致性 |
| WebUI Testing | 页面操作、展示、校验、刷新读回及与后台状态的一致性 |
| RESTful API Testing | 请求参数、响应码、响应字段、鉴权、异常和幂等性 |
| SNMP Testing | 相关 MIB 对象、读写、陷阱或异常行为；项目无此接口时写 `N/A` |
| HSM Testing | 按项目资料和模板定义验证对应 HSM 接口或模块；含义不明时先确认，不自行展开缩写 |
| Function Testing | 核心业务行为、状态、异常、重试、生命周期及功能交互 |
| SYSLOG Testing | 日志级别、事件、关键字段、敏感信息和触发条件 |
| Debug Testing | 调试命令、诊断输出、计数或状态观测及开关恢复 |
| Capacity Testing | 规格上限、超限、回落、满配下的功能和资源表现 |
| Memory & Performance Testing | 有依据的内存、CPU、吞吐、时延、稳定性及反复操作检查 |
| Typical Case Testing | 高风险端到端组合场景；不重复堆砌已在单功能用例覆盖的相同判据 |
| Security Testing | 权限、隔离、敏感信息、抗异常输入及安全相关配置 |
| Other Testing | 无法归入已有章节但确属本次范围的内容，不作无边界杂项集合 |

同一测试逻辑只放在一个主位置，其他章节确有引用需要时指向原用例，不复制整表。

## 六、标准用例表

每个测试点使用下表；步骤与检查点按同一编号对应。用例表后不另附“说明”“防假通过依据”“自查结论”等模板外内容；这些属于内部分析或交付自查，不进入成稿。

| Item | Content |
| --- | --- |
| Summary | 用一句话写清测试意图、关键条件和观察点。已有真实自动化脚本时，可另起一行写 `脚本 id：<真实 ID>`。 |
| Input and Step | 写输入、必要准备和有序操作。每步一个动作，命令、对象和参数具体；不在步骤中写预期、设计论证或取证流程。 |
| Expected Result | 只写影响结论的检查点，并与相关步骤编号对应。写明观察对象、属性、比较关系、目标值及关键“不应发生”。无检查点的步骤不写 `NONE`。 |
| Actual Result | 设计阶段留空；执行后记录真实观察结果，不复制 Expected Result。 |
| Pass and Analyze | 设计阶段留空；执行后依据检查点填写结论，失败时给出有证据的分析。 |
| UT Automation | 按当前环境和可用工具填 `YES` 或 `NO`。部分环节可自动化但不能完成整条自动判定时填 `NO`，并在下一行说明。 |
| Non-Automation Reason | `UT Automation = NO` 时写明具体原因、人工环节、缺失环境或工具，以及已经可自动化的部分；`YES` 时留空。 |

### 写作示例片段

以下仅展示用例表的写法；完整 UT 文档任务不得据此省略完整文档骨架。

| Item | Content |
| --- | --- |
| Summary | 验证按版本清除 IPSec SA 时仅删除 IKEv1 SA，不影响 IKEv2 SA |
| Input and Step | 1. 在已建立 IKEv1、IKEv2 隧道的设备上记录两种 IPSec SA 的索引和数量。<br>2. 执行 `clear ipsec sa v1`。<br>3. 执行 `show ipsec sa`，分别检查 IKEv1 和 IKEv2 SA。 |
| Expected Result | 2. 命令返回成功。<br>3. IKEv1 IPSec SA 数量为 0；IKEv2 SA 的索引和数量与步骤 1 记录一致。 |
| Actual Result |  |
| Pass and Analyze |  |
| UT Automation | YES |
| Non-Automation Reason |  |

## 七、Testing Tips To QA

记录研发 UT 无法覆盖或需要 QA 在真实环境继续验证的具体事项：

- 未覆盖的行为及原因；
- 需要真实设备、组网、互通、长稳或专项工具的场景；
- 已观察到的风险、边界和复现线索；
- 建议的补充方向及其与现有用例的关系。

不把未执行写成已通过，不用笼统的“建议 QA 加强测试”代替具体内容。

## 八、参考、术语与评审

- **References & Attachment**：列真实文档、版本、链接或附件位置，以及子 UT 的归档位置。
- **Glossary**：解释项目专用缩写和术语；常见领域常识不堆砌。
- **Review Action Items**：记录真实评审意见、责任人、处理结论和关闭证据；设计阶段留空。

## 九、输出形式

用户未指定格式时输出 Markdown。用户要求 Word 时保留相同章节层级、表格和自动目录；山石指南的版式建议为：章标题 20 磅黑体，章内一级标题 18 磅黑体，二级标题 16 磅黑体，正文小四常规字体，图表名称五号常规字体。用户提供实际 Word 模板时，以模板样式为准。
