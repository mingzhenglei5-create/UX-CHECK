import {check,hash,snapshot,save,root,json,bound} from '../batch/limits.mjs'
import {documentFor} from '../batch/workbench.mjs'
import {decode} from '../io/png.mjs'
import {evaluate} from './evaluate.mjs'

export const plan=[390,767,768,769,1024,1199,1200,1201,1440,390,768,1440].map((width,i)=>({id:'case-'+i,width,dpr:i<9?1:2}))
export const digest=v=>hash(JSON.stringify(v))
export function project(run){
 check(run.frames.length===plan.length)
 const source=digest(run)
 return run.frames.map((frame,i)=>{
  const {id,width,dpr}=plan[i]
  check(frame.id===id&&frame.width===width&&frame.dpr===dpr)
  const issues=evaluate(run.spec,frame).map(r=>{
   const instanceId=id+'-'+r.index,known=['符合','违反'].includes(r.status)
   return {id:instanceId,instanceId,component:r.component||'规则 '+(r.index+1),property:r.property||'需明确属性',
    state:r.status==='违反'?'待核':known||r.status==='不适用'?'机器说明':'需补信息',
    region:r.status,source:r.source,basis:r.section,summary:r.status+' · '+(known?'预期 '+r.expected+' / 实际 '+r.actual+' '+r.unit+' · '+r.reason:r.reason),
    action:known?'核对规范与实景':r.status==='不适用'?'':'请核对授权、断点、唯一映射和稳定截图后重采',
    targets:[instanceId],taskIds:[],memberIds:[],actual:r.box,tolerance:r.tolerance,evidenceIds:known?[id]:[],result:r}
  })
  const gaps=issues.filter(x=>x.state==='需补信息').length
  return {run:id,runtime:true,size:[width*dpr,900*dpr],name:width+' × 900 @'+dpr,source,plan:digest(run.spec),dual:true,registered:true,
   links:{raw:'results.json'},coverage:{seen:0,unread:0,unassigned:0,gaps},unread:[],limits:['原创离线样本，CSS 规则不等于光学效果'],previous:0,
   issues,proofs:[],image:frame.image?id+'.png':null,dpr,note:gaps?gaps+' 项待补证，未完成全部检视':''}
 })
}
export function render(dir,run,record=null,history=null){
 const rows=project(run)
 if(history)for(const row of rows)for(const x of row.issues){
  const old=history.items.find(v=>v.id===x.id)
  if(old){row.comparisons??={};row.comparisons[x.id]=old}
 }
 const results=rows.flatMap(row=>row.issues.map(x=>x.result))
 const html=documentFor(rows,'','受控样本 · 无业务页面授权',record)
 const raw=JSON.stringify(run)
 bound(Buffer.byteLength(raw),32e6);bound(Buffer.byteLength(html),128e6)
 save(dir+'/run.json',raw);save(dir+'/results.json',results);save(dir+'/index.html',html)
 const receipt={digest:hash(raw),results:digest(results),html:hash(html)}
 save(dir+'/receipt.json',receipt)
 return receipt
}
export function load(folder){
 const dir=root(folder),raw=snapshot(dir+'/run.json',32e6),receipt=json(snapshot(dir+'/receipt.json',1e6))
 check(hash(raw)===receipt.digest)
 const run=json(raw),rows=project(run),images=new Map()
 check(digest(rows.flatMap(r=>r.issues.map(x=>x.result)))===receipt.results&&hash(snapshot(dir+'/results.json',32e6))===receipt.results)
 for(const row of rows)if(row.image){
  const frame=run.frames.find(f=>f.id===row.run),b=snapshot(dir+'/'+row.image,25e6)
  check(hash(b)===frame.image&&b.readUInt32BE(16)===frame.width*row.dpr&&b.readUInt32BE(20)===900*row.dpr)
  decode(b);images.set(row.run,b)
 }
 return {rows,images,run}
}
