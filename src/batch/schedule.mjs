import {cap,check,hash,save,usage,space} from './limits.mjs'
import {load,inspect,bundle,fresh} from './runner.mjs'

// Allocation is not proof of reading. Each unit includes every file for a task.
export function schedule(pages,images=cap.readImages,pixels=cap.readPixels){
 check(Number.isSafeInteger(images)&&images>=0&&images<=cap.readImages)
 check(Number.isSafeInteger(pixels)&&pixels>=0&&pixels<=cap.readPixels)
 const order=[],left={images,pixels}
 const states=pages.map(p=>({...p,selected:new Set(),queue:p.groups.slice(),reasons:[]}))
 function take(p,ids){
  const delta=[...new Set(ids)].filter(k=>!p.selected.has(k))
  const files=delta.flatMap(id=>p.costs[id])
  if(files.some(f=>!f||!Number.isSafeInteger(f.pixels)||f.pixels<=0)||delta.some(id=>!p.costs[id].length)){
   p.reasons.push({ids,reason:'缺失或成本未知'});return false
  }
  const cost=files.reduce((n,f)=>n+f.pixels,0)
  if(files.length>left.images||cost>left.pixels){
   p.reasons.push({ids,reason:files.length>left.images?'张数不足':'像素不足'});return false
  }
  if(delta.length){
   left.images-=files.length;left.pixels-=cost
   order.push({jobId:p.jobId,ids:delta,images:files.length,pixels:cost})
   for(const id of delta)p.selected.add(id)
  }
  return true
 }
 for(const p of states)p.ready=take(p,['original',...p.overview])
 while(states.some(p=>p.ready&&p.queue.length)){
  for(const p of states)if(p.ready)while(p.queue.length){
   const ids=p.queue.shift()
   if(ids.some(k=>!p.selected.has(k))&&take(p,ids))break
  }
 }
 return {order,left,pages:states.map(({jobId,selected,costs,reasons})=>({jobId,allocated:[...selected],
  deferred:Object.keys(costs).filter(k=>!selected.has(k)),reasons}))}
}

export async function budgetPlan(opt){
 const state=load(opt.state),pages=[],excluded=[]
 for(const row of state.rows){
  const {jobId}=row
  if(row.pair!=='ready'||row.outerBlock){excluded.push({jobId,reason:row.reason||'CONTEXT'});continue}
  const job=inspect(state,row)
  check(!job?.attempts.length,'LOCKED')
  if(!job?.ctx||job.ctx.p.comparison==='not_comparable'){
   excluded.push({jobId,reason:job?.v.reason||'RANGE'});continue
  }
  const {j,v,ctx}=job
  bundle(j,v,ctx,v)
  const {p,src:{r}}=ctx
  const costs={original:['design','actual'].map(side=>{
   const {sha256,size:[w,h]}=r.inputs[side]
   return {side,sha256,pixels:w*h}
  })}
  for(const e of r.evidence)costs[e.id]=Object.keys(e.files).map(side=>{
   const [w,h]=(side==='diff'?e.compared:e[side]).slice(-2)
   return {side,pixels:w*h,sha256:e.sha256[side]}
  })
  const assigned=new Set(),groups=[],zones=new Set(),later=[]
  for(const task of p.tasks){
   const ids=task.evidenceIds
   if(!ids.length)continue
   ids.forEach(id=>assigned.add(id))
   const box=p.proofs.find(e=>e.id===ids[0]).design
   const zone=Math.floor(4*box[1]/r.inputs.design.size[1])
   if(task.kind==='strong'||!zones.has(zone))groups.push(ids)
   else later.push(ids)
   zones.add(zone)
  }
  groups.push(...later,...p.proofs.filter(e=>!assigned.has(e.id)).map(e=>[e.id]))
  pages.push({jobId,runId:r.runId,planDigest:v.planDigest,sourceDigest:v.sourceDigest,overview:p.overview,costs,groups})
 }
 const scheduled=schedule(pages)
 const body={schema:'ux-check/budget@1',batchId:state.batchId,stateDigest:state.token,
  policy:{images:cap.readImages,pixels:cap.readPixels},pages,excluded,scheduled}
 const digest=hash(JSON.stringify(body))
 const size=Buffer.byteLength(JSON.stringify(body))
 check(size<=32e6&&usage(state.work)+size+cap.reserve<=cap.work,'DISK')
 await fresh(opt.out,tmp=>{space(tmp,size);save(tmp+'/budget.json',body)})
 const summary=scheduled.pages.map(p=>({jobId:p.jobId,allocated:p.allocated.length-Number(p.allocated.includes('original')),
  deferred:p.deferred.filter(k=>k!=='original').length,reason:p.reasons[0]?.reason||null}))
 return [excluded.length||summary.some(p=>p.deferred)||!pages.length?3:0,
  {schema:'ux-check/budget-summary@1',digest,summary,excluded,left:scheduled.left}]
}
