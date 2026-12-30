# UX Check 变更记录

## v0.1.0-alpha.7

R3：只对用户明确指定的上轮已确认项复验。每页先用 run 的 --previous 全页重测，随后 `node scripts/history.mjs OLD review.json map.json NEW`。映射示例见 references/batch.md。0 表示已生成，3 需补上下文，2 拒绝。打开独立子档 index.html。仅用户明确确认回到范围项时运行 `node scripts/close.mjs NEW closure.json NEW_DECISION`，历史不回写。

## v0.1.0-alpha.6

R2：逐项确认、忽略、请求补证、记备注、撤销。保存复核记录后核实下载，在同源工作台载入；批量与单页不实时同步，分别保存。`node scripts/records.mjs reopen REPORT review.json NEW` 重建副本。选择已确认项后导出私有请求，`node scripts/records.mjs handoff REPORT private-request.json NEW` 生成物理裁片；先检查，仅分享 NEW 内 index.html。其余文件包含内部记录，禁止分享。过大、重叠或缺证据拒绝。仅接受本人可信生成的本版包。摘要不认证身份。

## v0.1.0-alpha.5

R1b：批量 prepare 后、任何 attach 前执行 `node scripts/batch.mjs budget --state WORK/state.json --out NEW`。按私有 budget.json 的 scheduled.order 逐组预留并实际读全，original 为两张原图。退出 3 说明有缺口，查看 deferred 和 excluded。规划不是已读，未读取的保留未读；检查点仅冻结计划，不自动续读或重置预算。无可靠宿主回执时保留受限报告，不自动恢复。旧报告只读。

## v0.1.0-alpha.4

- R1：新增来源规划和单组、批量共用问题索引与离线双图查看器。按空间筛选、同步平移缩放、切换标注与差异图。保留原报告与任务页。
- 静态图比较判据不变；未验证新宿主附件触发和业务效果。无自动验收。

## v0.1.0-alpha.3

- 批量 index.html 改为离线工作台。标签切页、三图并排、放大、定位待核观察和机器证据，支持键盘及小屏，按当前页加载图像。
- 分列待核观察、未归类任务和助手未读证据。未配对、损坏、不可比及未运行不记为通过；保留原双报告入口。
- 检测算法、配对规则、证据目录与依赖不变。旧报告不自动改写。仅实验预览，未验证真实客户端附件入口、独立宿主触发或业务准确率。

## v0.1.0-alpha.2

- 支持一个本地 ZIP：设计稿与开发截图同名配对，可带一层共同外目录。多张 PNG 支持显式配对和严格角色后缀，保留原双图检视、报告与复验。
- 先核完整归档、类型、路径、头部、CRC 和资源上限，再串行处理。待配对、坏图和阅读限制按页展示。新增依赖 yauzl 3.4.0 和 pend 1.2.0，许可证随包提供。
- 增加批量总览和每页双报告；助手观察按本页证据绑定。仅静态 PNG，未接入网站、设备或设计平台采集。
- 本地路径和原创样本完成工程验证。真实客户端 ZIP 附件交接、独立宿主自动触发、真实业务准确率与节时仍待验证。观察不是人工确认或自动放行。

## v0.1.0-alpha.1

首版双图检测、证据索引、中文复核、原始报告与显式父报告复验。
