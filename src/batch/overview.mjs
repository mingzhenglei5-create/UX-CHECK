import fs from 'node:fs'
import path from 'node:path'
import {fresh,inspect,bundle,load} from './runner.mjs'
import {cap,check,save,mkdir,space,usage} from './limits.mjs'

const statuses={complete:'助手双报告完整',limited:'双报告受限',unpaired:'未配对',failed:'执行失败',notRun:'未运行'}
const actions={NEED_ACTUAL:'补开发截图目录或同名实现图',NEED_DESIGN:'补设计稿目录或同名设计图',CONFLICT:'核对重名、别名与重复引用',PNG:'重新导出静态 PNG',FILE:'补齐可读原文件',META:'核对上下文声明',STRUCTURE:'统一包装目录并移除多余层级',NAME:'提供明确页名与角色',FORMAT:'检查格式',DISK:'释放空间并分批运行',BUDGET:'拆分为较小批次',CONTEXT:'先统一视口或版本，勿据此强判',BINDING:'核对本组来源并重新检视',RANGE:'核实范围与未覆盖部分',MACHINE:'尚未读图，请人工复核',PARTIAL:'补读未查看证据',INTERRUPTED:'在新目录重新运行',INVALID:'重查本页证据和原件',TIMEOUT:'本页超时，请单独复测'}
const labels={agent:'助手',machine:'机器',partial:'部分解读'}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function result(s,row,tmp){
 const {jobId,pageKey,pair,basis,inputIds,reason,comparabilityNotes}=row
 const out={jobId,pageKey,pair,basis,inputIds,comparabilityNotes,status:pair==='ready'?'notRun':pair,reason,stage:reason?'input':null,
  runId:null,comparison:null,outcome:null,counts:null,mode:null,cards:null,unread:null,links:null,dual:false,stages:{},attempts:[]}
 if(pair!=='ready')return out
 try{
  const loaded=inspect(s,row)
  if(!loaded)return {...out,reason:'INTERRUPTED',stage:'prepare'}
  const {j,v,ctx,attempts}=loaded
  out.stages=v.stages
  if(v.run&&ctx){const {runId,comparison,outcome,counts}=ctx.src.r;Object.assign(out,{runId,comparison,outcome,counts})}
  out.attempts=attempts.map(({stage,reason,stages})=>({stage,reason,stages}))
  if(v.reason)return {...out,reason:v.reason,stage:v.stage,status:v.stages.run?'failed':'notRun'}
  let a=attempts.at(-1)
  if(a?.reason){out.reason=a.reason;out.stage=a.stage;a=null}
  if(a)try{bundle(j,v,ctx,a)}catch{a=null;out.reason='BINDING';out.stage='agent'}
  const rel='pages/'+jobId+'/'
  const info=bundle(j,v,ctx,a||v,(size,copy)=>{
   check(usage(tmp)+size+cap.reserve<=cap.deliver,'DISK')
   space(tmp,size)
   const dest=tmp+'/'+rel.slice(0,-1),part=fs.mkdtempSync(tmp+'/.page-')
   try{
    mkdir(part+'/evidence');copy((f,b)=>save(part+'/'+f,b))
    fs.renameSync(part,dest)
   }catch(e){fs.rmSync(part,{recursive:true});throw e}
  })
  const {comparison,outcome,counts,runId}=ctx.src.r
  out.reason??=row.outerBlock?'CONTEXT':comparison!=='comparable'||info.blocked?'RANGE':!a?'MACHINE':info.mode==='partial'?'PARTIAL':null
  return {...out,...info,runId,comparison,outcome,counts,status:out.reason?'limited':'complete',dual:true,links:{review:rel+'index.html',raw:rel+'report.html'}}
 }catch(e){return {...out,status:'failed',stage:'verify',reason:e.reason||'INVALID'}}
}
function render(b){
 const {counts:c,totals:t}=b
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
 <title>批量检视 · UX Check</title><style>
 *{box-sizing:border-box}body{margin:0;font:15px/1.65 system-ui,sans-serif;color:#16283a;background:#f6f8fa}
 header{background:white;border-bottom:1px solid #dfe5eb;font-size:19px;font-weight:750;padding:17px 6%}
 main{width:min(1080px,90%);margin:46px auto}h1{margin:0;font-size:30px}p,small{color:#516276}small{font-size:13px}
 section,article,nav{display:flex;align-items:center;flex-wrap:wrap;gap:16px}section{margin:24px 0 38px}
 section div{flex:1;min-width:125px;border-left:3px solid #b8c5d2;padding-left:15px;color:#485872}
 strong{display:block;font-size:28px;color:#112536}article{padding:22px;background:white;border-bottom:1px solid #dce4ea}
 article div{flex:1;min-width:185px;overflow-wrap:anywhere}h2{font-size:18px;margin:4px 0}b{color:#985007}.complete b{color:#08725b}
 a{color:#154cca;text-decoration:none;font-weight:600;padding:8px}a:first-child{background:#174cc3;color:white;padding:8px 15px;border-radius:5px}
 a:hover{text-decoration:underline}details{margin-top:18px;overflow-wrap:anywhere}summary{cursor:pointer}
 </style><header>UX Check　<small>本地复核 / 实验预览</small></header><main><h1>批量检视</h1>`+
 '<p>共 '+b.rows.length+' 个页面记录 · 双报告 '+t.dual+' 组 · 交付完整不代表验收通过</p><section>'+
 Object.entries(statuses).map(([k,v])=>'<div>'+v+'<strong>'+c[k]+'</strong></div>').join('')+'</section>'+
 b.rows.map(r=>'<article class="'+r.status+'"><div><small>'+r.jobId+'　</small><b>'+statuses[r.status]+'</b><h2>'+esc(r.pageKey)+'</h2>'+
 (r.dual?'<small>'+esc(r.comparison)+' · 偏差组 '+r.counts.deviationGroups+' · 待核成员 '+r.counts.reviewMembers+' · 观察 '+r.cards+' · 未读 '+r.unread+' · 缺口 '+r.counts.coverageGaps+'</small><br>':'')+
 esc(r.reason?actions[r.reason]||'检查本页后单独重试':'请设计与开发核实观察和原始证据')+
 '<details><summary>定位与阶段记录</summary>'+esc(JSON.stringify([r.runId,r.stage,r.reason,r.stages,r.attempts]))+'</details></div>'+
 (r.dual?'<nav><a href="'+r.links.review+'">'+labels[r.mode]+'复核</a><a href="'+r.links.raw+'">原始报告</a></nav>':'')+'</article>').join('')+
 '<p>输入 '+b.inputs.length+' 项 · 目录 '+t.directories+' · 忽略 '+t.ignored+' · 未分配 '+t.unassigned+' · 执行 '+t.executed+' 组 · 冲突 '+t.conflicts+' · 缺侧 '+t.missingSides+' · 人工决定 0</p>'+
 b.inputs.filter(x=>x.status==='unassigned').map(x=>'<p>条目 '+esc(x.entryId)+'：'+(actions[x.reason]||'请核实输入')+'</p>').join('')+
 '<small>'+esc(b.batchId)+' · 私有结果</small></main></html>'
}
export async function finalize(opt){
 const s=load(opt.state)
 check(!path.resolve(opt.out).startsWith(s.work+'/'),'PATH')
 return fresh(opt.out,tmp=>{
  mkdir(tmp+'/pages')
  const rows=s.rows.map(r=>result(s,r,tmp)),valid=rows.filter(r=>r.dual)
  const inputs=s.inputs.map(({inputId,entryId,status,reason,role,folder,candidate})=>({inputId,entryId,status,reason,role,folder,candidate}))
  const counts=Object.fromEntries(Object.keys(statuses).map(k=>[k,rows.filter(r=>r.status===k).length]))
  const totals={inputs:inputs.length,rows:rows.length,ready:rows.filter(r=>r.pair==='ready').length,executed:rows.filter(r=>r.stages.run).length,
   dual:valid.length,agent:valid.filter(r=>r.mode==='agent').length,images:inputs.filter(x=>x.candidate).length,
   directories:inputs.filter(x=>x.folder).length,ignored:inputs.filter(x=>x.status==='ignored').length,
   unassigned:inputs.filter(x=>x.status==='unassigned').length,duplicates:inputs.filter(x=>x.reason==='CONFLICT').length,decisions:0}
  for(const k of ['deviationGroups','reviewGroups','reviewMembers','coverageGaps','cards','unread'])
   totals[k]=valid.length?valid.reduce((n,r)=>n+(r.counts[k]??r[k]),0):null
  check(Object.values(counts).reduce((x,y)=>x+y,0)===rows.length)
  check(inputs.every(x=>['unassigned','ignored','directory'].includes(x.status)||rows.some(r=>r.inputIds.includes(x.inputId))))
  const {batchId}=s
  totals.conflicts=rows.filter(r=>r.reason==='CONFLICT').length
  totals.missingSides=rows.filter(r=>['NEED_ACTUAL','NEED_DESIGN'].includes(r.reason)).length
  totals.stageErrors=rows.reduce((n,r)=>n+r.attempts.filter(a=>a.reason).length+Number(r.status==='failed'),0)
  const b={schema:'ux-check/batch-result@1',version:'0.1.0-alpha.2',batchId,kind:s.source.kind,inputs,rows,counts,totals}
  save(tmp+'/batch.json',b);save(tmp+'/index.html',render(b))
  const ok=rows.length&&counts.complete===rows.length&&!totals.unassigned
  return [ok?0:3,{schema:'ux-check/batch-summary@1',batchId,html:'index.html',result:'batch.json',counts,totals}]
 })
}
