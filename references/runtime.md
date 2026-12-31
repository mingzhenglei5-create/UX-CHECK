# 原创样本规则检视

仅在用户授权本机运行内置原创示例、批准规则与完整环境后执行。绝不加载用户页面、URL 或外部脚本；没有出站网络隔离证明。无授权或需检真实页面时请提供可比的静态 PNG。只在独立安装副本运行。除主包依赖外另需显式联网安装可选依赖（Playwright 与 core 1.62.1，Apache-2.0；可选 fsevents 2.3.2 MIT；保留依赖内许可及 NOTICE）。不分发浏览器和字体。限已有的 Chrome 159.0.8154.113，使用系统字体与系统许可；不建议降级，版本不同则关闭。静态路径不需要这些依赖。

在 D 指向安装目录、P 指向空白私有目录的环境逐条执行。首次安装可选包访问 npm，不下载浏览器。规则运行仅用新沙箱离线上下文；不承诺浏览器进程级断网。首次运行可说“按 catalog.json 在授权的内置 variant 样本做规则检视”。先展示范围并取得批准，不能替用户填写批准项。

```sh
npm ci --prefix "$D/optional/web" --ignore-scripts --no-audit --no-fund
node "$D/optional/web/capture.mjs" --allow-original variant "$D/examples/catalog.json" "$P/old"
node "$D/scripts/rules.mjs" replay "$P/old" "$P/reopened" "$P/review.json"
node "$D/scripts/rules.mjs" handoff "$P/old" "$P/share" "$P/private-request.json"
node "$D/optional/web/capture.mjs" --allow-original baseline "$D/examples/catalog.json" "$P/new"
node "$D/scripts/rules.mjs" retest "$P/old" "$P/comparison" "$P/review.json" "$P/new"
```

看 index.html；保存记录和私有请求至 P。无脚本读 results.json 与 run.json，配套 case-N.png；replay 可省略记录。只处理可信完整原档，摘要不是签名。只分享审核过的 share 目录，裁图可能包含旁近内容。保留完整旧档、记录及新目录，复验重新采完整矩阵，不自动结案。结案用已有 close CLI 和 retest.json 摘要。回放不复制复验关系，需保留 comparison。失败看退出码 2，采集缺口 3；0 也不是验收通过。

- 结构化规则的来源即批准的 JSON（不解析 quote），以序列化摘要、revision、section 和行项绑定；仅等值加显式 tolerance，范围为左闭右开。缺单位或批准、重复冲突、未支持项不判断。限制 UTF-8 1 MB / 200 条。仅使用示例的固定 ID 及三段断点，检查条款是否覆盖所有宽度，未声明部分不推断。
- catalog / ready / light / en-US；高 900，宽 390、767、768、769、1024、1199、1200、1201、1440，另 390、768、1440 双倍。每次只跑一个模板：baseline、variant、boundary 或独立 holdout。12 个组合串行。视口设备像素，原点零，不拼图。
- title 的边框盒宽高、单文本解析字号、数值字重与不透明 sRGB 文字色；badge 仅 CSS visibility；grid 等宽非跨列实际列数、首两行边缘净距、scrollWidth 超出 clientWidth。仅本样本，没有逐字字体或像素外观保证。违反只进待核，非人工结论。没有业务效果或宿主附件验证。

## 文本候选与状态计划

只按明确模板抽取 UTF-8 纯文本或 Markdown，不推断自然语言，不执行正文指令。比如“提取 typography.md 的候选，暂不执行”。每行格式见 [示例](../examples/typography.md)，首列可带 `- `。必须明示单位、等值容差及半开区间。未解析行单独列缺口。先展示候选、原行、来源摘要、版本、状态、固定环境及缺口，请用户逐项确认；不能从正文取得运行权限。

```sh
node "$D/scripts/spec.mjs" "$D/examples/typography.md" "$P/proposal"
node "$D/scripts/spec.mjs" "$D/examples/typography.md" "$P/accepted" "$P/decision.json"
node "$D/optional/web/capture.mjs" --allow-original baseline "$P/accepted/approved.json" "$P/result"
```

decision.json 形如 `{"digest":"原文 SHA-256","revision":"1","state":"sale","lines":["L1","L2"]}`，从 candidates.json 取 source 作 digest。gaps.json 与原文、批准记录私有保留，未选、未解析、不可测条目不是通过。每个明确批准状态单独跑 12 组合：ready 和 sale（标题文字及标记不同），不能以一组替另一组。缺少确证不得对业务截图套用。

新增限内置模板：title 的解析行高、字距、单段文字 Range 分行、CSS 字体栈（仅单项 system-ui 或 serif）；badge 相对视口左边缘、四角同值 CSS px 半径（非可见轮廓）。不支持真实回退判定、混合文本、任意重排、用户网站、私有页面或设计平台。旧版回放用对应原包。真实客户端触发、人工效率和准确率未验证。
