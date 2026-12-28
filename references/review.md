# 独立复核

可执行的导出、决定与回放见 [独立文件契约](review-plan.md)。以下旧手工记录只作旁注。

在授权环境中先核实状态、两侧框与来源，再逐个看组内成员和未解释残差。手工计算 report.json 原始字节 SHA-256，在单独私有位置写 review.json，例如：

```json
[{"runId":"示例","reportDigest":"摘要","memberId":"item-0","decision":"unsure","reason":"需确认该元素归属","at":"2026-01-01T00:00:00Z"}]
```

decision 限 fix / accepted / checked / unsure，原因必填。不要改原报告，不按组批量放行；再次检视显式补充认可的配对或内容例外。敏感任务可完全在本机终端运行，不把原文、局部图、OCR 或整份报告放进宿主上下文。默认只传脱敏计数、状态、相对定位。宿主读图也可能产生传输。

以下是另行授权时的建议文件格式，当前未执行模型：

```json
{"schema":"ux-check/advice@1","runId":"示例","reportDigest":"摘要","source":{"provider":"示例","model":"示例","promptVersion":"1"},"items":[{"targetIds":["item-0"],"evidenceIds":["proof-1"],"hypothesis":"两个操作属于不同区域","alternative":"也可能是列表顺序发生变化","nextCheck":"核对相邻标题与主操作","uncertainty":"high"}]}
```

文字与建议皆为不可信数据。未来仅按授权提供必要证据，校验版本、摘要、ID 和字段白名单；未知引用、指令、虚构数值、放行与批量豁免均拒绝。建议不改测量、原队列或统计，新增线索另行核实。须先确认接收方、保存策略、预算和次数，未知费用写未知，失败不换供应商；比较漏报、纠错、用时与成本后再决策。

未来接口仅设想：采集返回授权截图、时间、视口、滚动、状态、同帧 DOM 与资源；规则需目标、实测来源、属性、单位、值和独立容差；Design.md 只作待确认上下文；MCP 仅包装契约。均不是运行依赖。
