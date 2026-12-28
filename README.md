# UX Check · Experimental Preview / Alpha

UX Check 是本地图像差异检测与 AI Agent 证据解读相结合的设计检视辅助工作流。给已授权且角色明确的两张 PNG，说“帮我检视一下”或显式 `$ux-check 帮我检视一下`。预期获得中文可视化复核报告 index.html 与原始检视报告 report.html。机器检测独立可用，助手需要宿主发现技能、执行工具并获准看图；无此能力仅交机器证据。没有自动验收或缺陷率结论。

工作流 v0.1.0-alpha.1 · [GitHub 预发布列表](https://github.com/mingzhenglei5-create/UX-CHECK/releases)。在 macOS 上使用 Codex CLI 0.180.0-alpha.5.1 的独立临时会话测试原创图：两种简短请求均触发双报告，显式调用同图未给修改项。曾出现助手把待核轮廓定性为错误的情况；调整回复要求后复测，仍须人工核实。不同宿主、版本和模型可能表现不同。下述脚本可独立执行。

UX Check 是本地候选工具，用来核对干净界面上的实色矩形、细线、相邻间距与稳定填色。对照设计和实现的局部证据，并以显式父报告复验。不是全页质量评分。复杂纹理、文字、阴影、渐变、圆角、重叠、长页和重复对象可能失配或留下大量疑点；未验证真实节省工时。

仅静态 PNG，可选人工父区和内容例外；不支持网址、浏览器采集、真实 OCR、CSS 或 Token 证明、自动改码、联网模型。实测 macOS arm64、Node 24.18.0、npm 11.16.0。声明 Node ≥22，仅上述环境有运行记录。未验证其他宿主自动触发。

独立检测内核 0.1.0-local.2（context-v2） 支持部分有曲边的胶囊控件。仅支持单一连通实色部分少于 131072 px 的胶囊；更大的色域不作曲边判定，需分区复核。端点位移已单列且精确解释的间距保留原数。独立纹理锚点只提供搜索原点，坐标不重写；背景复用、卡片换序或内容更换仍可能错配。优先检查位移及宽差，再逐一确认等价关系和剩余去向。可在原命令追加 `--trace local` 输出私有诊断，默认关闭。诊断与图像同级保护。受控场景改善不等于节省工时。

## 复制安装与演示

从对应预发布页下载带锁资产 ux-check-v0.1.0-alpha.1.zip，设置 ARCHIVE 为本地 ZIP 路径、SHA256 为公布的校验值；不能用未经核实的副本。现从空项目根运行，SRC 指向本目录的绝对路径。白名单复制只创建新的项目级安装目录，拒绝覆盖；不要用 npm pack 代替带锁目录。首次安装可能连接 npm 注册表；完全离线需要已有可信缓存并使用 --offline。运行无需服务或密钥。

```sh
set -eu
ROOT="$(pwd -P)"
# 从预发布资产安装：先在空项目目录执行以下几行；本地源码安装则仅设置 SRC 并跳过下载。
if [ -z "${SRC:-}" ]; then
  BASE="https://github.com/mingzhenglei5-create/UX-CHECK/releases/download/v0.1.0-alpha.1"
  FILE=ux-check-v0.1.0-alpha.1.zip
  curl -fL "$BASE/$FILE" -o "$FILE"
  curl -fL "$BASE/$FILE.sha256" -o "$FILE.sha256"
  ARCHIVE="$ROOT/$FILE"
  SHA256="$(cut -d ' ' -f1 "$FILE.sha256")"
fi
if [ -n "${ARCHIVE:-}" ]; then
  test "$(shasum -a 256 "$ARCHIVE" | cut -d ' ' -f1)" = "$SHA256"
  mkdir "$ROOT/source copy"
  unzip "$ARCHIVE" -d "$ROOT/source copy"
  SRC="$ROOT/source copy/ux-check"
fi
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
