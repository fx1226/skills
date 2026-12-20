# Hillstone 用例示例

示例中的需求与环境均为假设，展示设计稿，不代表执行结果。

## 端口越界拒绝与读回

假设服务 A 合法端口为 1～65535，管理员在服务设置操作；设备当前生效值为 443。页面允许输入并提交 65536，要求页面提示拒绝保存。关闭页面后重新进入并从设备读回仍为 443。当前环境只支持手工操作。可对照[盛阳同题设计稿](../richsun/examples.md)。

| Item | Content |
| --- | --- |
| Summary | 验证服务 A 的越界端口 65536 被拒绝保存，设备原生效端口 443 保持不变 |
| Input and Step | 1. 管理员进入服务设置，读取服务 A 当前端口。<br>2. 输入 65536 并提交保存。<br>3. 关闭服务设置页面，重新进入并从设备读回服务 A 端口。 |
| Expected Result | 1. 服务 A 当前生效端口为 443。<br>2. 页面提示拒绝保存。<br>3. 从设备读回的端口仍为 443。 |
| Actual Result |  |
| Pass and Analyze |  |
| UT Automation | NO |
| Non-Automation Reason | 当前环境只支持手工操作；尚无已确认的自动化部分，需补齐配置提交和设备读回接口后重新评估。 |

## 按版本清除 IPSec SA

假设 `clear ipsec sa v1` 只删除 IKEv1 SA，IKEv2 SA 保持不变。两种 SA 均可通过 `show ipsec sa` 读取，隧道准备、检查、清除和恢复均有可调用入口。

| Item | Content |
| --- | --- |
| Summary | 验证按版本清除 IPSec SA 时仅删除 IKEv1 SA，不影响 IKEv2 SA |
| Input and Step | 1. 在已建立 IKEv1、IKEv2 隧道的设备上执行 `show ipsec sa`，记录两种 SA 的索引和数量。<br>2. 执行 `clear ipsec sa v1`。<br>3. 再次执行 `show ipsec sa`，读取两种 SA 的索引和数量。<br>4. 按恢复入口重新建立 IKEv1 SA，再执行 `show ipsec sa` 读回两种 SA 的索引和数量。 |
| Expected Result | 1. IKEv1、IKEv2 SA 均存在且索引可区分。<br>3. IKEv1 IPSec SA 数量为 0；IKEv2 SA 的索引和数量与步骤 1 一致。<br>4. IKEv1 SA 恢复到用例所需的有效初态；IKEv2 SA 的索引和数量仍与步骤 1 一致。 |
| Actual Result |  |
| Pass and Analyze |  |
| UT Automation | YES |
| Non-Automation Reason |  |

步骤 1 记录两种 SA 均存在的有效初态，步骤 3 同时检查目标删除和对照对象不变，能够识别清除无效、误清另一版本或全部清除。步骤 4 恢复被清除的 SA，使下一条用例或重跑从相同初态开始；恢复动作也可写入完整 UT 的公共环境章节。
