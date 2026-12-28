# 本机任务 v1

任务不接受 trace、脚本或输出路径。诊断仅由 CLI 参数 --trace local 开启。

JSON Schema 2020-12 见 task.schema.json，运行时还校验真实路径、图像、状态、相交关系与边界。UTF-8，限 1,000,000 字节。最小任务见 README。仅接受任务目录内普通相对 PNG，无协议、上级回退或软链。单图 ≤25,000,000 字节，≤40,000,000 像素，每边 ≤100000。非交错、8 位，拒绝动画。文件名不进入结果。

```json
{"schema":"ux-check/task@1","design":{"file":"a.png","scale":1,"state":"ready","theme":"light"},"actual":{"file":"b.png","scale":1,"state":"ready","theme":"light","build":"two"},"scope":"viewport","profile":"default-v1","ocr":"off","pairs":[{"id":"panel","design":[10,10,200,150],"actual":[10,10,200,150]}],"exceptions":[{"id":"art","pairId":"panel","state":"ready","field":"content","insetBox":[15,15,70,70],"reason":"仅允许装饰图替换","approved":true}]}
```

默认 viewport/default-v1/off。scale 表示每逻辑单位图像 px，0.01–100；缺双端仅计图像 px。状态/主题未核实必须说明，build 只跟踪。异宽、viewport 异高、单边或不同倍率、明确冲突主题或状态只并排；fullPage 在同宽同尺度、上沿一致假设下列出两侧余量。

pairs 最多 32，双方各自不重叠，单侧可 null；原图左上整数 [x,y,w,h]，右下开。父框只限定对应，不替代测量。exceptions 最多 32，ID 与配对全局唯一；需显式 approved、双方同状态、非空原因和双框内严格嵌套的局部相对框。只解释装饰纹理。触边、错位、结构变化须复核，错误配置拒绝。例外不是脱敏或对后续版本的永久授权。
