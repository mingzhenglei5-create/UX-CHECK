# 本地双报告协议 · ux-check/observations@1

## 调用顺序

D 为安装根，TASK 为授权两图旁的任务，OUT 为本次新检测根，INDEX、MACHINE、BUNDLE 为其外部同级全新目录。所有路径用绝对参数传给 Node，不执行数据。以调用进程分别捕获 stdout、stderr、退出码，不对预期 3 使用提前退出。

```sh
node "$D/scripts/run.mjs" --task "$TASK" --out "$OUT"
# REPORT 是本次摘要 report 相对 OUT 解析后的真实普通文件
node "$D/scripts/review.mjs" --report "$REPORT" --out "$INDEX"
PLAN="$INDEX/plan.json"
node "$D/scripts/present.mjs" --report "$REPORT" --plan "$PLAN" --machine --out "$MACHINE"
# 将 MACHINE/observations.json 作为起点，写新的 OBS 文件，不改机器包
node "$D/scripts/present.mjs" --report "$REPORT" --plan "$PLAN" --observations "$OBS" --out "$BUNDLE"
```

首检或显式父档复验都只解析本次 stdout 的 ux-check/summary@1，核报告 schema、runId、真实路径、根内边界及输入 SHA-256。0 完成非通过，3 继续但限共同区；不可比仅并排，需补同状态、倍率、栅格截图。2 仅报脱敏错误，停止该分支。review 3 另核 missing 和 blockers。缺图不判定，不复制残缺包；保留原件和标注缺失的索引，先补证。仅当用户提供合法完整决定链时给 review 与 present 同时追加 `--decisions FILE`，不生成模拟决定。

## 写入观察

严格 UTF-8 JSON 对象，保留模板 schema、runId、sourceDigest 和 planDigest（两个原文件字节 SHA-256），不要填机器计数、批准、人工决定、已修复等字段。以下是完整其余字段：

- mode：machine 不读图无卡；partial 部分已读；agent 全部证据实际看过。seenEvidenceIds 与 unreadEvidenceIds 互斥、无重复且并集正好等于 proofs 的 ID。每份含双侧及有差图时的差图。limitations 为 1–50 条非空短句，说明未知项、未读原因及范围。无可靠解读时保留 machine。
- cards 数组最多 100。unassignedTaskIds 显式收齐所有未做主要展示的任务，包括所有缺口、阻塞、未看及证据不足项。每个 taskId 在全部卡和未归类中恰出现一次。不要按编号推断成员；按 tasks 查 memberIds、evidenceIds，按 members 查 checks、region 和 relatedTaskIds。仅组织查阅，不能跨项处置。
- 每卡完整字段：id 为 obs- 加 1–4 位不以零起始的唯一数字；kind 为 linked 或 independent；region、component、observation、impact、question、basis、remaining 分别是区域、对象、可见变化、可能影响、需谁确认什么、关联依据、剩余独立项。每个文本字段 1–700 字符，纯文本，不放标记、代码、链接、路径或控制字符。
- context 为亲阅的同坐标双侧等大 overview ID。有共同区域才给卡。design、actual 为共同区和该上下文内的原图整数 [左,上,宽,高]，图像 px，框应与关联证据相交。显示两框并集外扩 30 px 后限于总览边界，差图保持原坐标；原框和局部对齐证据查原报告。measure 仅可 null 或 x、y、width、height；模板以两框对应分量做实现减设计，不能把补测当内核测量。无法可靠量化用 null 和方向描述。
- linked 的 taskIds 非空，memberIds 等于所选任务成员去重并集，evidenceIds 为其证据与 context 去重并集，都必须读过。独立观察 independent 只引用 context，taskIds、memberIds 为空，不计机器命中。没有可见变化用空 cards。不可比禁止观察卡和跨图测量。

## 安全降级和交付

present 0 为完整渲染；机器、部分、阻塞、不可比为 3；2 不可交付该页。观察错误按脱敏 step 纠正一次再写新目录，仍错单列失败并交机器包，不能计完整成功。无授权给宿主看图时只能在获准的本机环境做机器模式，不读取敏感正文。资源限制见 [安全边界](../SECURITY.md)。

打开本次 index.html 与 report.html，逐项核 tasks.html、plan.json、snapshot.json、report.json、observations.json、所有图片与本地锚点，核未决、缺口、任务去向和来源摘要。只在当前授权范围内返回可打开的两个本地入口；跨目录移交保留整个包含 evidence。不要只贴终端、JSON 或内部路径，不公开上传。原件、计划、父档不变。复验按 [复验说明](review.md) 查 resolved、persisting、new、inconclusive，失配、例外或点击不代表修好。
