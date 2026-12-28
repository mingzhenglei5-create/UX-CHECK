# 输出 v1

可选 strategy=context-v1 保持 default-v1 revision 2 不变。胶囊轮廓要求曲面法线误差不超过 2 像素的采样行占至少 95%，颜色独立评估。searchHint 是搜索原点而非位移解释，来源为独立唯一纹理投票，不按相似面板颜色迁移身份；measurement 仍在原图测量。面板匹配失败、重排与相似素材有失配风险，不能认定真实业务删除。questions 仅提出问题，remainingIds 是选边后仍应确认去向的成员，不是自动放行。跨引擎复验不确认解决。

仅 CLI 的 --trace local 开启同目录 trace.json (ux-check/trace@1)，不属于任务字段。关闭时无此文件。zones 按 512 行记前置过滤，每种最多四例。decisions 中 search.priced 为实际计价对侧 ID；无第二名 margin=null，不因单候选自动接受。position 为欧氏距离除最大边或 48，shape 为宽高对数差绝对值和，color 为最大通道差/255，neighborhood 为邻居差数；权重 1/.8/.2/.04。成本与前两名见 best。stages 毫秒，峰值 KiB。cuts 非空或预算触顶须分段补检；超过 8 MB 只写截断说明。完整测量及图片引用按 report.json 对应查。

default-v1 修订 2：原实色判据仅要求主色采样占比 ≥97%。装饰点阵反例中主色占比约 98.73% 但离散达 182，故增加双侧样点最大离散 ≤22 的必要条件。几何照测，混色不能成为强填色报警。纯色改 64 及同排三色变更仍须独立验证。

report.schema.json 使用 JSON Schema 2020-12，定义基本结构；跨引用与计数用 tests/inspect.mjs 检查。stdout 为 ux-check/summary@1，含 runId、comparison、outcome、counts、report 与 html（相对输出根）。新 ID 下 report.json、report.html 和 evidence 一起搬移。每次独立写入，不改父档。

|条件|结果与补证|
|---|---|
|参数、路径、JSON、PNG、父档、依赖、输出异常|退出 2，stderr ux-check/error@1 的 code 与 message；修正后重新明确调用。|
|状态或栅格冲突|退出 3，not_comparable / unknown，仅并排，补齐对应截图。|
|尾部、预算或提供方失败|退出 3，partial，保留已有偏差和 coverage.gaps；分段补检。|
|可比|退出 0，differences / review / no_findings_in_scope。无发现仅限有效范围。|
|OCR off|文字数 null，不妨碍色块计算。注入接口还可为 ok/unavailable/timeout/failed，非真实识别认证。|

counts 中 deviationGroups、reviewGroups 按组；reviewMembers、explained 按成员。双侧 unmatched 和待核可重叠，coverageGaps 不可移出评估。覆盖的 common 与裁图坐标均原图 px；几何为实现减设计，按双方 scale 换算。原图热区 raw 包含抗锯齿，filtered 辅助，不是总分。精确像素变化按 measured/identity/exception/edge/residual 记账，稀疏框仅定位。每侧每类 proposed 减 excluded 得 afterFilter，等于 matched + unmatched + unprocessed。截断时 beforeFilter/truncated 可为 null，另报扫描下限。短扫描种子不等于对象。

candidates 有来源、原框、父框相对位置、质量、前两名代价及 margin 和 reason。matched 依赖双向最佳和差距；ambiguous、weak_edge、weak_ocr、no_candidate、content_unknown、outside_overlap 等都不是通过。仅高可靠对象测量，未知为 null 或未执行，文字大小、字重等不推断。measurements 保留正常、绝对变化、位移支持及残差。findings 指证据、组、属性和下一步；groups 按共同位移、同排同向同量填色及归属问题归组。证据按共同局部原点比较，extra 列出面积余量，差图不展示位置移动本身。原始位置另看 design/actualBox。稳定键指设计框、父区、类型、属性与邻居，不依赖组序。

--previous 只读显式 report.json（≤32,000,000 字节），不跟随文件引用。retest 包含摘要、父 ID、兼容性、重放标记及 persisting/resolved/new/inconclusive。只有同条件同对象可靠重测回到容差才说解决。状态、主题缺失、预算、范围、策略、例外、配对、尺度、设计摘要或能力冲突均保守处理。父报告是本地信任输入，摘要不证明真实性。
