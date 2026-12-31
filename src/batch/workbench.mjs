import {replayJournal} from '../review/journal.mjs'
export function binding(rows){
 return createHash('sha256').update(JSON.stringify(rows.map(r=>[r.name,r.run,r.source,r.plan,r.issues,r.proofs,r.registered]))).digest('hex')
}
import {createHash} from 'node:crypto'
import {get} from './limits.mjs'

export const statuses={complete:'助手双报告完整',limited:'双报告受限',unpaired:'未配对',failed:'执行失败',notRun:'未运行'}
const actions={NEED_ACTUAL:'补开发截图目录或同名实现图',NEED_DESIGN:'补设计稿目录或同名设计图',CONFLICT:'核对重名、别名与重复引用',PNG:'图片损坏或不受支持，请重新导出静态 PNG',FILE:'补齐可读原文件',META:'核对上下文声明',STRUCTURE:'统一包装目录并移除多余层级',NAME:'提供明确页名与角色',FORMAT:'检查格式',DISK:'释放空间并分批运行',BUDGET:'拆分为较小批次',CONTEXT:'先统一视口或版本，勿据此强判',BINDING:'核对本组来源并重新检视',RANGE:'核实范围与未覆盖部分',MACHINE:'尚未读图，请人工复核',PARTIAL:'补读未查看证据',INTERRUPTED:'在新目录重新运行',INVALID:'重查本页证据和原件',TIMEOUT:'本页超时，请单独复测'}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

import {viewer} from '../report/viewer.mjs'
import {project} from '../issues/project.mjs'
import {version} from '../version.mjs'
const css=`*{box-sizing:border-box}body{margin:0;color:#19273b;font:15px/1.55 system-ui,sans-serif;overflow-wrap:anywhere;background:#fff}
header,main,footer,#tabs{padding:0 24px}header,.bar,#tabs,.strip{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
header{border-bottom:1px solid #dde2eb;padding-block:14px;gap:18px}
header b{font-size:21px}#tabs{flex-wrap:nowrap;overflow:auto;border-bottom:1px solid #d6deea}
#tabs button{flex:none;max-width:280px;border:0;border-radius:0;border-bottom:3px solid transparent;padding:14px}
#tabs [aria-selected=true]{color:#124cb8;border-color:#164bd6}
main{padding-top:16px}footer{padding-block:24px;color:#475671}
.grid{display:grid;grid-template-columns:312px minmax(0,1fr);gap:24px}
aside{border-right:1px solid #dce4ef;padding-right:16px}
section,aside{min-width:0}.list{overflow:auto;height:calc(100dvh - 255px);min-height:320px;padding-right:5px}
.issue{display:block;width:100%;text-align:left;padding:12px;border-color:transparent;border-bottom-color:#dfe5ec}
.short{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#475671;margin:4px 0}
.issue small{color:#8a4706}.issue[aria-pressed=true]{background:#eef4ff;border-color:#6790d9}
button,select,summary{cursor:pointer;font:inherit;min-height:40px;color:#1a4075}
input{max-width:100%;padding:9px}button,select{background:white;border:1px solid #c7d1df;border-radius:5px;padding:6px 10px;max-width:100%;font-size:14px}
button:hover{background:#f1f5fb}button:disabled{color:#65738a;cursor:default}
:focus-visible{outline:3px solid #164cb5;outline-offset:-3px}
h2{font-size:20px;margin:12px 0 4px}h3,small{color:#475671;font-size:14px}p,h3{margin:8px 0}
.lead{font-weight:550;font-size:16px}.grow{flex:1}
.strip{flex-wrap:nowrap;align-items:start;touch-action:none}.strip>div{flex:1;min-width:0}
.pane{height:clamp(245px,46dvh,720px);position:relative;overflow:hidden;background:#eef1f5;cursor:grab}
.pane img,.mark{position:absolute;pointer-events:none}.ref{display:block;width:100%}
.mark{outline:2px solid #ad3609;box-shadow:0 0 0 3px white}
.mark span{position:absolute;bottom:calc(100% + 3px);background:#a63109;color:white;font:bold 13px/20px system-ui;min-width:20px;text-align:center}
details{margin:12px 0}header details{margin:0}header details[open]{flex-basis:100%}summary{padding-top:7px}a{display:inline-block;color:#1649ad;margin:6px 12px 6px 0}
.notice{background:#fff5df;color:#743b04;padding:9px 12px;margin-bottom:12px}
.back{display:none}
@media(max-width:1099px){.grid{grid-template-columns:238px minmax(0,1fr);gap:14px}.list{height:62dvh}}
@media(max-width:767px){header,main,footer,#tabs{padding-inline:12px}header{gap:8px;font-size:14px}.grid{display:block}.back{display:block}.grid:not(.browse) aside,.browse section{display:none}aside{border:none;padding:0}.pane{height:36dvh}.grow{flex-basis:100%}}
`

export function page(r,p,s,o){
 return documentFor([project(r,p,s,o)])
}
function data(r,tmp){
 const {jobId:id,pageKey:name,dual}=r
 const note=r.reason?(actions[r.reason]||'核对输入后重试'):''
 if(!dual)return {id,name,dual,note:note+' · '+r.reason,label:statuses[r.status],pending:'待核数未知'}
 const prefix='pages/'+id+'/',dir=tmp+'/'+prefix
 const row=project(get(dir+'report.json',32e6),get(dir+'plan.json',64e6),get(dir+'snapshot.json',64e6),get(dir+'observations.json'),name,prefix,r.reason==='CONTEXT')
 return {...row,id,note,limited:r.status==='limited'}
}
export function render(b,tmp){
 const info=b.inputs.filter(x=>x.status==='unassigned').map(x=>esc(x.entryId)+'：'+esc(actions[x.reason]||'请核实输入')).join('；')
 return documentFor(b.rows.map(r=>data(r,tmp)),info,JSON.stringify([b.batchId,b.counts,b.totals,b.rows.map(r=>[r.jobId,r.stage,r.reason,r.stages,r.attempts])]))
}
function fallback(r){
 const a=(url,label)=>'<a href="'+esc(url)+'">'+esc(label)+'</a>'
 return '<h2>'+esc(r.name+' · '+r.label)+'</h2>'+esc(r.note)+(r.dual?
  a(r.links.raw,'原始报告')+(r.links.tasks?a(r.links.tasks,'任务页'):'')+(r.image?a(r.image,'查看截图'):'')+(r.prefix?a(r.links.review,'单页复核'):'')+
  r.issues.map(x=>'<p>'+esc([x.region,x.component,x.property,x.state,x.summary,x.action].join(' · '))+' '+x.evidenceIds.map(id=>a(r.links.raw+'#'+id,id)).join('')+'</p>').join('')+
  r.proofs.map(p=>'<p>'+esc(p.id)+' '+Object.entries(p.files).map(([k,f])=>a(r.prefix+f,{design:'设计稿',actual:'开发截图',diff:'差异图'}[k])).join('')+'</p>').join(''):'')
}
export function documentFor(rows,info='',trace='',initial=null){
 let pending=0,need=0,incomplete=0
 for(const r of rows){
  if(!r.dual){incomplete++;continue}
  const n=r.issues.filter(x=>x.state==='待核').length,b=r.issues.filter(x=>x.state==='需补信息').length
  pending+=n;need+=b
  const u=r.unread.length
  if(u||b||!r.registered||r.limited)incomplete++
  r.label=(n?n+' 待核':b?'需补信息':u?'未完成':r.issues.length?'查看记录':'已检范围无待核')+(u?' · 未读 '+u:'')
  r.note=r.note||(!r.registered?'两侧范围或状态不一致，仅并排参考':u?'助手未读 '+u+' 组证据，需逐项复核':'')
 }
 const source=binding(rows)
 const record=initial||{schema:'ux-check/decisions@1',source,events:[]}
 replayJournal(rows,source,record)
 const script='('+viewer.toString()+')('+replayJournal.toString()+',"'+source+'",'+JSON.stringify(record).replaceAll('<','\\u003c')+')'
 const digest=createHash('sha256').update(script).digest('base64')
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; script-src 'sha256-`+digest+`'">
 <title>UX Check · 复核</title><style>`+css+`</style></head><body>
 <header><b>UX Check</b><strong id="待核">待核 `+pending+'</strong><span id="需补信息">需补信息 '+need+'</span><span id="incomplete">未完或异常 '+incomplete+' 页</span><details><summary>报告详情</summary>'+
 '<p>'+version+' · 实验预览 · ' + (rows[0]?.local?'本地规范与截图。':rows[0]?.runtime?'受控运行样本。':'仅静态图像。') + '助手观察与机器记录不等于人工验收。导出倍率未知时按原图像素参考。</p>'+esc(trace)+'</details><div class="bar" id="review"></div></header>'+
 '<nav role="tablist" aria-label="页面" id="tabs"></nav><main role="tabpanel" id="body"></main><footer>'+info+
 '<noscript>脚本已禁用。可用原任务页和本地 review 命令复核。'+rows.map(fallback).join('')+'</noscript></footer>'+
 '<script type="application/json" id="data">'+JSON.stringify(rows).replaceAll('<','\\u003c')+'</script><script>'+script+'</script></body></html>'
}
