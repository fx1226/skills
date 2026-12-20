# 山石（Hillstone）模板

## 标准用例表

单条或多条用例默认使用以下七栏。表内文字是填写说明，交付时替换为用例内容。见[完整示例](examples.md)和[逐项撰写指南](../field-writing-guide.md)。

| Item | Content |
| --- | --- |
| Summary | 一句话写测试意图、关键条件和主要观察点；仅已有真实脚本时另起一行写 `脚本 id：<真实 ID>`。 |
| Input and Step | 写必要输入、初态和有序动作，步骤编号与检查点对应。 |
| Expected Result | 按相关步骤编号写观察对象、属性、比较关系、目标值及必要的不变项；没有检查点的步骤省略对应预期。 |
| Actual Result | 设计稿留空；执行后记录真实观察值及必要证据。 |
| Pass and Analyze | 设计稿留空；执行后依据实际结果判定，失败分析区分产品、环境、用例和未决原因。 |
| UT Automation | 根据当前环境判断关键准备、动作、断言和恢复是否均有可调用入口，填写 `YES` 或 `NO`。 |
| Non-Automation Reason | `YES` 留空；`NO` 写明人工环节或缺失环境、已可自动化部分和补齐条件。 |

标准表只含以上七栏，顺序固定；不新增前提、需求、日期、优先级、备注或分析栏。公共环境放完整文档对应章节，单条用例将必要准备放入 `Input and Step`。恢复共享状态写入步骤或已有公共环境区域。

`YES` 不代表脚本存在或已执行；部分自动化不能完成整条判定时填 `NO`。若尚不清楚有哪些可用入口，草稿中暂留两栏空白，在交付说明列出待核实项，定稿前再据实填写。

用户提供变体时保留其实际栏位、顺序和分组，不补回省略项；操作与预期合栏时仍保留对应判据、非零基线、对照和读回。修订时保留有效内容和编号。用例级 QA 缺口在对话中说明，完整 UT 写入 `Testing Tips To QA`。

## 完整 UT 文档

仅在明确要求完整文档时使用下列结构。用户提供实际模板时以其为准。编写指南不作为成稿章节。设计阶段执行结果、审批和评审结论留空。

### 文档结构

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

### 前置页面

#### Reviewers（文档审批人）

| Department（部门） | Name（姓名） | Approval Date（批准日期） |
| --- | --- | --- |
| Software（软件） |  |  |
| Software（软件） |  |  |
| QA（测试） |  |  |
| QA（测试） |  |  |

设计阶段不预填审批信息。

#### Modification History（修改历史）

| Revision（版本） | Date（日期） | Author（作者） | Comments（修改说明） |
| --- | --- | --- | --- |

只记录真实版本、日期、作者和修改内容。

#### Table of Contents

Markdown 输出使用可跳转的章节索引；每次增删章节后同步更新。Word 输出使用自动目录。

### Testing Overview（总体测试说明）

先写需求或 FD 功能点到测试项的映射，再保留执行统计区域。

#### 需求与测试项映射

| Requirement / FD Item | Test Item / Case | Coverage Note |
| --- | --- | --- |
|  |  |  |

- 映射到真实章节、测试点或用例编号。
- 覆盖说明用于解释拆分、合并、子 UT 归属或有依据的限制，不写空泛的“已覆盖”。
- 映射依据不足时先澄清，不虚构需求编号。

#### 总体测试报告

```text
总的测试项个数：
已完成测试项个数：
已完成测试项的通过率：
UT 文档工程师：              测试工程师：
测试起始日期以及完成日期：
```

设计阶段以上执行数据留空。执行稿只根据真实执行记录计算，分母和统计口径保持一致。

#### 测试失败项分析

| Item No. | Short Description | Analyze of the problem | Actions item |
| --- | --- | --- | --- |
|  |  |  |  |

失败分析区分产品缺陷、环境问题、用例问题和未决原因；没有证据时不写确定根因。

### 单元测试环境

写清理解整套用例所需的拓扑、设备或仿真环境、软硬件版本、基础配置、公共账号或权限、工具及观测入口。

- 公共内容只在本章维护一次，用例中只写与公共环境不同的部分。
- 拓扑中的设备、接口、地址和连接关系应能对应到步骤。
- 版本、工具参数和测试数据位置必须真实可用。
- 模拟器或测试替身注明已验证契约和未证明范围，不替代真实环境的必要验证。

### 各测试章的内容边界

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

每个测试点使用上面的标准用例表。分析与自查内容按实际模板归位。

### Testing Tips To QA

记录研发 UT 无法覆盖或需要 QA 在真实环境继续验证的具体事项：

- 未覆盖的行为及原因；
- 需要真实设备、组网、互通、长稳或专项工具的场景；
- 已观察到的风险、边界和复现线索；
- 建议的补充方向及其与现有用例的关系。

不把未执行写成已通过，不用笼统的“建议 QA 加强测试”代替具体内容。

### 参考、术语与评审

- **References & Attachment**：列真实文档、版本、链接或附件位置，以及子 UT 的归档位置。
- **Glossary**：解释项目专用缩写和术语；常见领域常识不堆砌。
- **Review Action Items**：记录真实评审意见、责任人、处理结论和关闭证据；设计阶段留空。

## 输出形式

用户未指定格式时输出 Markdown。用户要求 Word 时保留相同章节层级、表格和自动目录；山石指南的版式建议为：章标题 20 磅黑体，章内一级标题 18 磅黑体，二级标题 16 磅黑体，正文小四常规字体，图表名称五号常规字体。用户提供实际 Word 模板时，以模板样式为准。
