import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {isDeepStrictEqual as equal} from 'node:util'
import {pathToFileURL} from 'node:url'
import {source,copyProofs} from '../review/read.mjs'
import {plan} from '../review/plan.mjs'
import {blank,replay} from '../review/replay.mjs'
import {html} from '../review/output.mjs'
import {html as raw} from '../report/html.mjs'
import {page} from '../present/html.mjs'
import {validate,safeRaw} from '../present/validate.mjs'
import {unit,cap,check,bound,hash,bytes,save,get,root,mkdir,space,usage,snapshot} from './limits.mjs'
import {component} from './limits.mjs'
import {inventory} from './input.mjs'

export const exists=f=>fs.lstatSync(f,{throwIfNoEntry:false})!==undefined
const same=(a,b)=>check(equal(a,b),'BINDING')
const digest=v=>hash(JSON.stringify(v))
function record(f,value,binding){
 const tmp=path.dirname(f)+'/.part-'+randomUUID()
 save(tmp,{value,seal:digest([value,binding])})
 check(!exists(f),'EXISTS')
 fs.renameSync(tmp,f)
}
function read(f,binding){
 const {value,seal}=get(f,4e6)
 same(seal,digest([value,binding]))
 return value
}
export async function fresh(out,build){
 const dest=path.resolve(out),parent=root(path.dirname(dest),true)
 check(!dest.startsWith(unit+'/')&&!exists(dest),'EXISTS')
 const lock=parent+'/.batch-'+hash(dest)
 mkdir(lock)
 let temp
 try{
  temp=fs.mkdtempSync(parent+'/.batch-new-')
  const result=await build(temp,dest)
  check(!exists(dest),'EXISTS')
  fs.renameSync(temp,dest);temp=null
  return result
 }finally{
  if(temp)fs.rmSync(temp,{recursive:true})
  fs.rmdirSync(lock)
 }
}
export function load(file){
 const work=root(path.dirname(path.resolve(file)))
 check(path.basename(file)==='state.json'&&!(fs.statSync(work).mode&0o077),'STATE')
 const s=read(work+'/state.json',work)
 check(s.schema==='ux-check/private-batch@1'&&/^[a-f0-9-]{36}$/.test(s.batchId),'STATE')
 bound(s.inputs.length,cap.entries);bound(s.rows.length,cap.entries)
 const ids=new Set()
 check(['zip','png-list'].includes(s.source.kind)&&/^[a-f0-9-]{36}$/.test(s.source.sourceId),'STATE')
 for(const [i,x] of s.inputs.entries()){
  check(['directory','ignored','unassigned','failed','unpaired','ready'].includes(x.status)&&[null,'design','actual'].includes(x.role),'STATE')
  same(x.inputId,s.source.sourceId+'-'+(i+1))
  if(x.blobRef)same(x.blobRef,'b'+(i+1))
 }
 for(const [i,row] of s.rows.entries()){
  same(row.jobId,String(i+1).padStart(4,'0'))
  component(row.pageKey)
  check(['failed','unpaired','ready'].includes(row.pair)&&['group','explicit','filename'].includes(row.basis),'STATE')
  check(row.inputIds.every(id=>s.inputs.some(x=>x.inputId===id)),'STATE')
  if(row.pair!=='ready')continue
  for(const side of ['design','actual']){
   const id=row[side+'Id'],x=s.inputs.find(x=>x.inputId===id)
   check(!ids.has(id)&&x?.role===side&&x.pageKey===row.pageKey&&row.task[side].file===side+'.png','STATE')
   ids.add(id)
  }
 }
 return {...s,work,token:digest(s)}
}
function job(s,row){
 const d=s.work+'/jobs/'+row.jobId
 return {s,row,d,binding:[s.token,row.jobId],input:d+'/input',index:d+'/review/plan.json'}
}
function inputs(j,create=false){
 const {s,row,input}=j
 for(const side of ['design','actual']){
  const x=s.inputs.find(x=>x.inputId===row[side+'Id'])
  const b=snapshot(s.work+'/blobs/'+x.blobRef,cap.member),file=input+'/'+side+'.png'
  same(hash(b),x.sha256)
  if(create)save(file,b)
  same(hash(snapshot(file,cap.member)),x.sha256)
 }
 if(create)save(input+'/task.json',row.task)
 same(get(input+'/task.json'),row.task)
}
function budget(s,extra){
 check(usage(s.work)+extra+cap.reserve<=cap.work,'DISK')
 space(s.work,extra)
 const remaining=cap.batchMs-(Date.now()-s.start)
 check(remaining>0,'BUDGET')
 return Math.min(cap.childMs,remaining)
}
function call(j,receipt,step,script,args){
 receipt.stage=step
 const timeout=budget(j.s,script==='run'?460e6:400e6)
 const start=Date.now()
 const child=spawnSync(process.execPath,['--import',pathToFileURL(unit+'/tests/guard.mjs').href,unit+'/scripts/'+script+'.mjs',...args],{
  cwd:j.d,env:{},shell:false,encoding:'utf8',timeout,maxBuffer:cap.output,killSignal:'SIGKILL'})
 const {status,signal,stdout,stderr,error}=child
 receipt.stages[step]={exit:status,signal,ms:Date.now()-start,bytes:usage(j.d),stderr:!!stderr}
 check(!error&&[0,3].includes(status)&&!stderr,error?.code==='ETIMEDOUT'?'TIMEOUT':'CHILD')
 const result=JSON.parse(stdout)
 same(result.schema,'ux-check/'+({run:'summary',review:'review-export',present:'presentation'})[script]+'@1')
 return result
}
function report(j,v){
 const q=v.run
 check(/^[a-f0-9-]{36}$/.test(q.runId),'RUN')
 same(q.report,q.runId+'/report.json');same(q.html,q.runId+'/report.html')
 const file=j.d+'/raw/'+q.report,src=source(file),{r}=src
 safeRaw(r)
 for(const field of ['runId','comparison','outcome','counts'])same(r[field],q[field])
 same(v.stages.run.exit,r.comparison==='comparable'?0:3)
 for(const side of ['design','actual'])same(r.inputs[side].sha256,j.s.inputs.find(x=>x.inputId===j.row[side+'Id']).sha256)
 same(hash(bytes(src.root+'/report.html',128e6)),hash(raw(r)))
 if(v.sourceDigest)same(src.digest,v.sourceDigest)
 return {file,src}
}
function review(j,v){
 inputs(j)
 const {file,src}=report(j,v),b=bytes(j.index,64e6),p=get(j.index,64e6)
 same(hash(b),v.planDigest);same(src.digest,v.sourceDigest)
 check(!p.missing.length,'MISSING')
 const proofs=copyProofs(src.root,src.r,(f,data)=>same(hash(bytes(j.d+'/review/'+f,25e6)),hash(data)))
 same(p,JSON.parse(JSON.stringify(plan(src,proofs))))
 const blocked=p.tasks.filter(t=>t.blockers.length).length
 same(v.review,{schema:'ux-check/review-export@1',comparison:p.comparison,outcome:p.outcome,
  taskCount:p.tasks.length,missingCount:p.missing.length,blocked,html:'index.html'})
 same(v.stages.review.exit,p.comparison==='comparable'&&!blocked&&!p.missing.length?0:3)
 same(get(j.d+'/review/template.json'),blank(p))
 same(hash(bytes(j.d+'/review/snapshot.json',64e6)),hash(JSON.stringify(replay(p,blank(p)),null,2)))
 return {file,src,p}
}
// Regenerate markup from the bound plan, not from links or commands in state.
export function bundle(j,v,ctx,receipt,copy){
 const {src,p}=ctx,{r}=src,agent=receipt!==v,base=j.d+'/'+(agent?'agent'+receipt.attempt:'machine')
 const o=validate(get(base+'/observations.json'),p,v.planDigest)
 same(o.mode==='machine',!agent)
 if(agent)same(digest(o),receipt.observation)
 const t=blank(p),s=replay(p,t),blocked=p.tasks.filter(t=>t.blockers.length).length
 const summary=agent?receipt.agent:v.machine
 same(summary,{schema:'ux-check/presentation@1',mode:o.mode,comparison:r.comparison,taskCount:p.tasks.length,
  observations:o.cards.length,unassigned:o.unassignedTaskIds.length,blocked,html:'index.html',raw:'report.html'})
 same(receipt.stages[agent?'agent':'machine'].exit,o.mode==='agent'&&r.comparison==='comparable'&&!blocked?0:3)
 const files=new Map()
 function verify(f,h,max){
  const b=snapshot(base+'/'+f,max)
  same(hash(b),h);files.set(f,[h,max])
 }
 verify('report.json',src.digest,32e6);verify('report.html',hash(raw(r)),128e6)
 verify('plan.json',v.planDigest,64e6)
 verify('observations.json',digest(o),1e6)
 for(const [k,x] of Object.entries({template:t,snapshot:s,fixes:s.fixes,pending:s.pending,coverage:s.coverage}))
  verify(k+'.json',hash(JSON.stringify(x,null,2)),64e6)
 verify('tasks.html',hash(html(p,s)),128e6)
 verify('index.html',hash(page(r,p,s,o)),128e6)
 for(const proof of r.evidence)for(const [k,f] of Object.entries(proof.files))verify(f,proof.sha256[k],25e6)
 const size=usage(base)
 bound(size,400e6,'DISK')
 if(copy)copy(size,write=>{
  for(const [f,[h,max]] of files){
   const b=snapshot(base+'/'+f,max)
   same(hash(b),h);write(f,b)
  }
 })
 return {mode:o.mode,cards:o.cards.length,unread:o.unreadEvidenceIds.length,seen:o.seenEvidenceIds.length,blocked,taskCount:p.tasks.length,
  unassigned:o.unassignedTaskIds.length,bytes:size}
}
function run(j){
 const {d,input,index,binding}=j,v={stages:{},stage:'input',reason:null}
 try{
  budget(j.s,50e6)
  mkdir(input);mkdir(d+'/observations');inputs(j,true)
  v.run=call(j,v,'run','run',['--task',input+'/task.json','--out',d+'/raw'])
  const {file,src}=report(j,v)
  v.sourceDigest=src.digest
  v.review=call(j,v,'review','review',['--report',file,'--out',d+'/review'])
  v.planDigest=hash(bytes(index,64e6))
  const ctx=review(j,v)
  v.machine=call(j,v,'machine','present',['--report',file,'--plan',index,'--machine','--out',d+'/machine'])
  bundle(j,v,ctx,v)
  check(usage(j.s.work)+cap.reserve<=cap.work,'DISK')
  v.stage=null
 }catch(e){v.reason=e.reason||'INVALID'}
 record(d+'/prepared.json',v,binding)
 return v
}
export async function prepare(opt){
 const start=Date.now(),batchId=randomUUID()
 await fresh(opt.out,async(tmp,dest)=>{
  space(tmp,cap.total)
  mkdir(tmp+'/blobs');mkdir(tmp+'/jobs')
  const data=await inventory(opt,tmp+'/blobs')
  for(const r of data.rows)if(r.pair==='ready')mkdir(tmp+'/jobs/'+r.jobId)
  record(tmp+'/state.json',{schema:'ux-check/private-batch@1',batchId,start,...data},dest)
 })
 const s=load(opt.out+'/state.json'),jobs=[]
 let limited=s.source.status!=='checked'||!s.rows.length
 for(const row of s.rows){
  const v=row.pair==='ready'?run(job(s,row)):null
  const ready=!!v&&!v.reason&&!row.outerBlock&&v.run.comparison!=='not_comparable'
  if(!ready||v.review.blocked||v.run.comparison!=='comparable')limited=true
  jobs.push({jobId:row.jobId,runId:v?.run?.runId??null,ready,reason:row.reason??v?.reason??(row.outerBlock?'CONTEXT':v?.stages.review?.exit===3?'RANGE':null)})
 }
 return [limited?3:0,{schema:'ux-check/batch-prepare@1',batchId,state:'state.json',jobs}]
}
export function inspect(s,row){
 const j=job(s,row)
 root(j.d)
 if(!exists(j.d+'/prepared.json'))return null
 const v=read(j.d+'/prepared.json',j.binding)
 const attempts=[]
 for(const n of [1,2]){
  const f=j.d+'/attach'+n+'.json'
  if(exists(f)){
   const a=read(f,[...j.binding,n])
   same(a.attempt,n);attempts.push(a)
  }
 }
 return {j,v,attempts,ctx:v.reason?null:review(j,v)}
}
export function attach(opt){
 const s=load(opt.state),row=s.rows.find(r=>r.jobId===opt.job)
 check(row?.pair==='ready'&&!row.outerBlock,'JOB')
 const {j,v,attempts,ctx}=inspect(s,row)
 check(ctx&&ctx.p.comparison!=='not_comparable','JOB')
 const {d,index,binding}=j,attempt=attempts.length+1
 check(attempt===1||attempt===2&&attempts[0].reason==='FORMAT','LOCKED')
 const lock=s.work+'/.writing'
 root(d,true);mkdir(lock)
 const a={attempt,stage:'observations',stages:{}}
 try{
  bundle(j,v,ctx,v)
  const f=path.resolve(opt.observations)
  check(path.dirname(f)===d+'/observations'&&/^[\w-]+\.json$/.test(path.basename(f)),'PATH')
  const data=snapshot(f,1e6)
  let o
  try{o=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(data))}catch{check(false,'FORMAT')}
  for(const k of ['runId','sourceDigest','planDigest'])same(o[k],k==='runId'?v.run.runId:v[k])
  try{validate(o,ctx.p,v.planDigest);check(o.mode!=='machine')}catch{check(false,'FORMAT')}
  let images=0,pixels=0
  function add(r,seen){
   for(const side of ['design','actual']){
    const x=s.inputs.find(x=>x.inputId===r[side+'Id'])
    images++;pixels+=x.widthPx*x.heightPx
   }
   for(const proof of seen){
    for(const box of [proof.design,proof.actual,proof.compared].filter(Boolean)){
     images++;pixels+=box.at(-2)*box.at(-1)
    }
   }
  }
  for(const other of s.rows){
   if(other===row||other.pair!=='ready')continue
   const prior=job(s,other)
   for(const n of [1,2]){
    const f=prior.d+'/attach'+n+'.json'
    if(exists(f)){
     const old=read(f,[...prior.binding,n])
     images+=old.images??0;pixels+=old.pixels??0
    }
   }
  }
  const before=[images,pixels]
  add(row,ctx.src.r.evidence.filter(e=>o.seenEvidenceIds.includes(e.id)))
  bound(images,cap.readImages,'BUDGET');bound(pixels,cap.readPixels,'BUDGET')
  a.images=images-before[0];a.pixels=pixels-before[1]
  a.observation=digest(o)
  const frozen=d+'/observation'+attempt+'.json'
  save(frozen,data)
  a.agent=call(j,a,'agent','present',['--report',ctx.file,'--plan',index,'--observations',frozen,'--out',d+'/agent'+attempt])
  const result=bundle(j,v,ctx,a)
  check(usage(s.work)+cap.reserve<=cap.work,'DISK')
  a.stage=null
  return [a.stages.agent.exit,{schema:'ux-check/batch-attach@1',batchId:s.batchId,jobId:row.jobId,runId:v.run.runId,...result}]
 }catch(e){a.reason=e.reason||'INVALID';throw e}
 finally{
  try{record(d+'/attach'+attempt+'.json',a,[...binding,attempt])}finally{fs.rmdirSync(lock)}
 }
}
