# UX Check · Experimental Preview / Alpha

**[v0.1.0-alpha.10](https://github.com/mingzhenglei5-create/UX-CHECK/releases/tag/v0.1.0-alpha.10)** · [下载与更新](https://github.com/mingzhenglei5-create/UX-CHECK/releases) · [变更记录](CHANGELOG.md)

**设计师快速使用**：提供自己的中文 TXT、Markdown 或条款 JSON，说“按这份规范检视首页”。可附获准的开发 PNG；只有明确画面范围、尺度和组件对应关系时才测独立实色矩形。无需写 JSON。看 index.html 与 results.json。缺证据保留待补，保存记录后随整包保留。详见[离线规范流程](references/runtime.md)。不访问用户网址或本地预览。

单组或批量均打开 index.html，按区域查看待核与补证，选中后拖动双图或切换差异图。请保留整个目录。可保存复核记录、选择已确认项并通过本地命令生成分享页；显式父报告复验和旧事件见下文。网址、平台链接、原生工程请先导出授权 PNG；仅内置样本可执行结构化规则。读图由宿主提供，可能联网收费；独立宿主附件及真实业务效果未验证。

**批量检视** · 把 `设计稿/` 和 `开发截图/` 中的同页 PNG 取同名（如 `01.png`、`设置 页面.png`），将两个目录压成一个 ZIP。对已授权原件说：“帮我批量检视一下”。

本地 ZIP 路径可用，客户端 ZIP 附件和本轮新会话自动触发未验证。可改用明确本地路径或多图严格后缀；原两张角色明确的 PNG 仍按单组检视。离线打开批量目录的 `index.html`，用页面标签切换双图与按需差异图，选待核项定位、点图放大，单页复核与原始报告仍可单独打开；缺图先看已完成页，补同名另一侧；拒包请用普通静态 PNG 重建单卷 ZIP。无权读图时只交机器包。没有人工决定均待核。详见[批量流程、状态和限额](references/batch.md)及[安全](SECURITY.md)。

UX Check 是本地检视工具，用来核对干净界面上的实色矩形、细线、相邻间距与稳定填色。对照设计和实现的局部证据，并以显式父报告复验。不是全页质量评分。复杂纹理、文字、阴影、渐变、圆角、重叠、长页和重复对象可能失配或留下大量疑点；未验证真实节省工时。

静态双图路径仅支持 PNG，可选人工父区和内容例外；不支持用户网址、任意浏览器采集、真实 OCR、CSS 或 Token 证明、自动改码、联网模型。实测 macOS arm64、Node 24.18.0、npm 11.16.0。声明 Node ≥22，仅上述环境有运行记录。未验证其他宿主自动触发。

独立检测内核 0.1.0-local.2（context-v2） 支持部分有曲边的胶囊控件。仅支持单一连通实色部分少于 131072 px 的胶囊；更大的色域不作曲边判定，需分区复核。端点位移已单列且精确解释的间距保留原数。独立纹理锚点只提供搜索原点，坐标不重写；背景复用、卡片换序或内容更换仍可能错配。优先检查位移及宽差，再逐一确认等价关系和剩余去向。可在原命令追加 `--trace local` 输出私有诊断，默认关闭。诊断与图像同级保护。受控场景改善不等于节省工时。

## 安装或更新

Node.js 22 及以上。在原项目使用即可。下载 [Skill ZIP](https://github.com/mingzhenglei5-create/UX-CHECK/releases/download/v0.1.0-alpha.10/ux-check-v0.1.0-alpha.10.zip) 和 [SHA-256](https://github.com/mingzhenglei5-create/UX-CHECK/releases/download/v0.1.0-alpha.10/ux-check-v0.1.0-alpha.10.zip.sha256)，不要把安装包当作检视素材。以下在下载目录执行，ROOT 设为已有项目的绝对路径。更新前先关闭正在使用旧版的会话，将旧目录 `.agents/skills/ux-check` 移到技能目录外备份。安装拒绝覆盖；回退时移开新版并恢复备份。报告和素材无需移动。

```sh
(
  set -eu
  : "${ROOT:?请先设置 ROOT 为项目绝对路径}"
  shasum -a 256 -c ux-check-v0.1.0-alpha.10.zip.sha256
  SRC="$(mktemp -d)"
  unzip -q ux-check-v0.1.0-alpha.10.zip -d "$SRC"
  node "$SRC/ux-check/scripts/copy.mjs" "$ROOT"
  cd "$ROOT/.agents/skills/ux-check"
  npm ci --ignore-scripts --no-audit --no-fund
)
```

重新打开 Codex 项目，提供授权本地 ZIP 路径，说 **`$ux-check 帮我批量检视一下`**。附件无法读取时，不要用预览代替原件。建议反馈宿主版本、入口、错误码及可公开的最小复现，勿上传私有报告。

## 从源码安装与演示

先核发布包 SHA-256，解压到新目录，设置 SRC 为解压后的 ux-check 绝对路径。以下示例仅供首次安装演示，已安装用户跳过复制步骤。依赖安装可能访问 npm，可信缓存齐备可给 npm ci 加 --offline。不覆盖已有安装。重启宿主后按本地项目授权启用。

```sh
set -eu
ROOT="$(pwd -P)"
node "$SRC/scripts/copy.mjs" "$ROOT"
SKILL_DIR="$ROOT/.agents/skills/ux-check"
CASE="$ROOT/sample case"
OUT="$ROOT/local-results"
(cd "$SKILL_DIR" && npm ci --ignore-scripts --no-audit --no-fund)
node "$SKILL_DIR/examples/make-demo.mjs" --out "$CASE"
node "$SKILL_DIR/scripts/run.mjs" --task "$CASE/task.json" --out "$OUT" > "$ROOT/first.json"
PREVIOUS_REPORT="$(node -e 'const fs=require("node:fs"),p=require("node:path")
const s=JSON.parse(fs.readFileSync(process.argv[1],"utf8"))
process.stdout.write(p.resolve(process.argv[2],s.report))' "$ROOT/first.json" "$OUT")"
node "$SKILL_DIR/scripts/review.mjs" --report "$PREVIOUS_REPORT" --out "$ROOT/view"
node "$SKILL_DIR/scripts/present.mjs" --report "$PREVIOUS_REPORT" --plan "$ROOT/view/plan.json" --machine --out "$ROOT/report bundle" || test "$?" = 3
# macOS 本地打开；其他平台双击这两个文件
open "$ROOT/report bundle/index.html" "$ROOT/report bundle/report.html"
# 以下两条仅模拟演示原创样本：确认两项，撤回其中一项，不会写回原报告
node "$SKILL_DIR/examples/make-decisions.mjs" "$ROOT/view/plan.json" "$ROOT/sample-events.json"
node "$SKILL_DIR/scripts/review.mjs" --report "$PREVIOUS_REPORT" --decisions "$ROOT/sample-events.json" --out "$ROOT/replay"
node "$SKILL_DIR/scripts/run.mjs" --task "$CASE/recheck.json" --out "$OUT" --previous "$PREVIOUS_REPORT"
```

独立复核见 [离线契约](references/review-plan.md)。先看 view/index.html，演示回放见 replay/index.html。实际决定只用空白模板；不要用演示决定处理真实报告。停用复核不影响原检测；卸载前另存授权输出，核对项目后只移走该项目新装的技能目录。

最短调用就是上面第一条 run.mjs。打开 OUT 下本次 ID 目录的 report.html，移动时保留整个目录。原创示例实测摘要（省略随机字段和路径）：

```json
{"comparison":"comparable","outcome":"differences","counts":{"deviationGroups":2,"reviewGroups":0,"reviewMembers":0,"unmatchedDesign":0,"unmatchedActual":0,"explained":1,"coverageGaps":0}}
```

三个操作块下移 32，中间宽度另增 18，关联间距另列已说明。修复图恢复几何，复验按成员对照，不按列表总数判定。两图、父报告和设置均由调用者显式指定。

## 助手解读与降级

以上 CLI 给出预期码 3 的机器版。获授权的当前助手按 [工作流](SKILL.md) 读取证据并依 [观察与渲染](references/observations.md) 新建观察、生成独立新包，不需要额外模型 API。仅搬移整个结果目录，勿单发 HTML。卸载时仅移出本次 ROOT 下 .agents/skills/ux-check，另行清理结果和输入。

原创数字牌：以 `node "$SKILL_DIR/examples/make-board.mjs" --out "$ROOT/board"` 生成，再用独立输出位置运行 task.json、same.json、variant.json、tail.json、scale.json。当前助手读图示例：“右侧矩形向左下方移动，左侧图形目读像从 2 变为 7”；待确认：“是否为同一数据状态？两者是否仍应对齐？”不是 OCR 或缺陷结论。模拟夹具仅验证结构，不代表宿主测试。

## 输入和退出

最小任务 `{"schema":"ux-check/task@1","design":{"file":"design.png"},"actual":{"file":"actual.png"}}`。可声明 scale/state/theme/build、scope、pairs、exceptions。详见 [任务](references/tasks.md)、[报告](references/report.md)、[复核](references/review.md)。

|码|含义与处理|
|---|---|
|0|stdout 单 JSON。可比较，可含偏差，绝非业务通过。|
|3|stdout 单 JSON。部分覆盖或不可比，读缺口并补图。|
|2|stderr 单 JSON。先核参数、输入、包内依赖、父报告、写权限；不猜最近结果。|

## 验证、隐私与卸载

在安装目录执行 `npm test` 和 `npm run verify`。后者生成 32 对原创样本，每对三次，做契约、退出码、成员、证据和稳定性检查。默认写系统临时目录，可将 UX_SCRATCH 设为已有的私有试验目录。`node tests/inspect.mjs <报告路径>` 可检查自有结果。注入测试不是人工真值。贡献前复核测试、依赖锁、白名单、敏感信息、样本权利；新增文件须显式更新复制清单。

本地私有，分享前复核。宿主可能传输上下文或产生费用，本地引擎不联网不能保证宿主免费或离线。详见 [安全边界](SECURITY.md)。MingZheng Lei 有权对外许可的原创部分采用 [MIT](LICENSE)，不涵盖第三方作品、输入材料和用户数据。第三方依赖保留[原许可与署名](THIRD_PARTY_NOTICES.md)。private 仅防误发 npm。卸载时先核实路径和结果备份，只移除自己安装的独立 ux-check 目录，输入、报告及其他项目单独管理。

R1b：批量 prepare 后、任何 attach 前执行 `node scripts/batch.mjs budget --state WORK/state.json --out NEW`。按私有 budget.json 的 scheduled.order 逐组预留并实际读全，original 为两张原图。退出 3 说明有缺口，查看 deferred 和 excluded。规划不是已读，未读取的保留未读；检查点仅冻结计划，不自动续读或重置预算。无可靠宿主回执时保留受限报告，不自动恢复。旧报告只读。

R2：逐项确认、忽略、请求补证、记备注、撤销。保存复核记录后核实下载，在同源工作台载入；批量与单页不实时同步，分别保存。`node scripts/records.mjs reopen REPORT review.json NEW` 重建副本。选择已确认项后导出私有请求，`node scripts/records.mjs handoff REPORT private-request.json NEW` 生成物理裁片；先检查，仅分享 NEW 内 index.html。其余文件包含内部记录，禁止分享。过大、重叠或缺证据拒绝。仅接受本人可信生成的本版包。摘要不认证身份。

R3：只对用户明确指定的上轮已确认项复验。每页先用 run 的 --previous 全页重测，随后 `node scripts/history.mjs OLD review.json map.json NEW`。映射示例见 references/batch.md。0 表示已生成，3 需补上下文，2 拒绝。打开独立子档 index.html。仅用户明确确认回到范围项时运行 `node scripts/close.mjs NEW closure.json NEW_DECISION`，历史不回写。

R4：仅限内置原创离线样本。新增已批准 JSON 规则、12 组视口采集、清单复核、选项交付与复验。外部 URL 关闭，未验证真实业务效果。

见[运行步骤](references/runtime.md)。

R5：纯文本与 Markdown 模板逐行候选、摘要绑定确认、ready / sale 独立矩阵、行高、字距、行数、左边缘、等值圆角与 CSS 单项字体栈。仅内置样本；实际字体回退、外部网址与业务效果未验证。

文档识别和本地有限检视：中文 TXT、Markdown 与结构化条款，已核映射的独立实色矩形几何。修复复核状态筛选，补充运行图缩放与标注。未开放真实网站及本地预览。
