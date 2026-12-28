# 显式独立复核

在独占本地目录中，用本次明确指定的 report.json。输出必须是报告目录外新路径，父目录已存在、真实且可写。原报告和证据保持不变。打开 index.html，移动时带上整个导出目录。无服务器或网络，禁止将目录提交或上传。

```sh
node scripts/review.mjs --report "$REPORT" --out "$FRESH_REVIEW"
node scripts/review.mjs --report "$REPORT" --decisions "$DECISIONS" --out "$FRESH_REPLAY"
```

第二条即校验并完整重放。0 表示可比且导出无阻断，3 表示已导出但范围或证据受限；二者 stdout 均为 ux-check/review-export@1 单个 JSON，不表示放行。2 仅 stderr 错误，无有效新结果。无隐式继承，无默认确认。

- plan.json（ux-check/review-plan@1）：原始字节摘要、比较与输入/策略指纹、候选、匹配、测量、组、问题、成员和缺口。每个成员或缺口恰一个主任务，必要时拆为 value 子项。原 questionId 与关联仅供查阅。无法唯一恢复 ID 时拒绝。所有派生键仅本次有效。位置框为图像 px，数值及单位、原差、已解释位移和剩余以测量记录为准；无可靠数值不作推断。
- 将 template.json 另存为私有决定文件（ux-check/review-events@1）。保留 schema、sourceDigest、planVersion，按时间向 events 追加对象。旧 review.json、advice@1 不作为决定。eventId 唯一，actorAlias 用匿名代号，两者只用 1–80 位 ASCII 字母数字、下划线或短横线。taskId 取计划，decision 限 answerEffects 或撤销。affectedIds 逐一明确选择；remainingIds 必须为该任务完整可选集除去本次所选（之前决定不变）。reason 非空 ≤1024 字符，evidenceIds 仅该任务引用，实质决定须引用全部；at 用 UTC ISO 毫秒，supersedes 初次 null，之后精确引用所选子项各自的同一个上次事件。不同前序拆事件。只导入完整链，重复 ID、冲突、失效来源整批拒绝。
- fix 确认需改，identity_yes / identity_no 确认或否定所述身份（理由注明对象），exception 仅已有获批内部变化；split 拆分、unsure 未定、request 补证、revoke 撤回到待核。身份、补证、撤销都不是修复。未选候选仍未决；补图后重新检查。snapshot.json 保存全链及当前记录，fixes、pending、coverage 三个 JSON 分列修改、未决（含缺口）、覆盖缺口。以 taskId 回看依据，按 evidenceIds 查 plan.proofs。已说明不要求另答，主动提出疑问仍保留。修改后用原 run --previous 显式复验；不可跨报告沿用事件。
- 输入报告 ≤32 MB，决定 ≤1 MB / 4000 事件，各表 ≤10000 行，成员加缺口 ≤3000，引用总预算 50000，组与问题关系展开 ≤100000，单项直接测量、目标及取证各 ≤128，合计证据 ≤256，理由/动作/类别各 ≤2048 字符。只读证据白名单（单 PNG ≤25 MB/4000 万像素，总计 ≤300 MB/1.2 亿像素），输出 ≤400 MB。缺图标记，篡改或链接拒绝。不得将非可信来源伪造的报告视作真实测量，摘要不证明签发者身份。回退只需停用 review，原命令仍独立可用。
