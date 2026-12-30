import {version} from '../version.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {fresh,inspect,bundle,load} from './runner.mjs'
import {cap,check,save,mkdir,space,usage} from './limits.mjs'

import {statuses,render} from './workbench.mjs'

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
  const b={schema:'ux-check/batch-result@1',version,batchId,kind:s.source.kind,inputs,rows,counts,totals}
  save(tmp+'/batch.json',b)
  const html=render(b,tmp)
  check(usage(tmp)+Buffer.byteLength(html)<=cap.deliver,'DISK')
  save(tmp+'/index.html',html)
  const ok=rows.length&&counts.complete===rows.length&&!totals.unassigned
  return [ok?0:3,{schema:'ux-check/batch-summary@1',batchId,html:'index.html',result:'batch.json',counts,totals}]
 })
}
