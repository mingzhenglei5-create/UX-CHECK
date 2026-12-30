import '../tests/guard.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {PNG} from 'pngjs'
import {check,hash,snapshot,get,root,save,mkdir,space,cap} from '../src/batch/limits.mjs'
import {fresh} from '../src/batch/runner.mjs'
import {documentFor,binding} from '../src/batch/workbench.mjs'
import {replayJournal} from '../src/review/journal.mjs'
import {source as original,copyProofs} from '../src/review/read.mjs'
import {plan} from '../src/review/plan.mjs'
import {replay} from '../src/review/replay.mjs'
import {validate,safeRaw} from '../src/present/validate.mjs'
import {project} from '../src/issues/project.mjs'
import {html as machine} from '../src/report/html.mjs'
import {html as tasks} from '../src/review/output.mjs'
import {isDeepStrictEqual as same} from 'node:util'
process.umask(0o077)
const escape=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
try{
 const [cmd,report,input,out,...extra]=process.argv.slice(2)
 check(['reopen','handoff'].includes(cmd)&&!extra.length)
 const base=root(report),file=base+'/index.html'
 const markup=snapshot(file,128e6).toString()
 const rows=JSON.parse(markup.match(/id="data">(.+?)<\/script>/s)[1])
 check(rows.length<=128)
 const source=binding(rows),request=get(input)
 const digest=request.digest;delete request.digest
 check(digest===hash(JSON.stringify(request)))
 const journal=cmd==='reopen'?request:request.journal
 const targets=replayJournal(rows,source,journal)
 const pages=new Map()
 for(const row of rows)if(row.dual){
  check(!row.prefix||/^pages\/\d{4}\/$/.test(row.prefix))
  const d=base+'/'+row.prefix
  check(typeof row.name==='string'&&row.name.length<=200)
  const raw=snapshot(d+'report.json',32e6)
  check(hash(raw)===row.source&&hash(snapshot(d+'plan.json',64e6))===row.plan)
  const r=JSON.parse(raw)
  check(r.runId===row.run&&row.links.raw===row.prefix+'report.html'&&row.links.tasks===row.prefix+'tasks.html'&&row.links.review===(row.prefix?row.prefix+'index.html':null))
  for(const e of row.proofs){
   check(/^proof-\d+$/.test(e.id))
   for(const [k,f] of Object.entries(e.files))check(['design','actual','diff'].includes(k)&&f==='evidence/'+e.id+'-'+k+'.png')
  }
  const src=original(d+'report.json')
  safeRaw(r)
  const p=plan(src,copyProofs(src.root,r,()=>{}))
  check(!p.missing.length&&same(JSON.parse(JSON.stringify(p)),get(d+'plan.json',64e6)))
  const obs=validate(get(d+'observations.json'),p,row.plan)
  const {schema,sourceDigest,planVersion,events}=get(d+'snapshot.json',64e6)
  const s=replay(p,{schema,sourceDigest,planVersion,events})
  const real=JSON.parse(JSON.stringify(project(r,p,s,obs,row.name,row.prefix,!row.registered)))
  for(const k of Object.keys(real))check(same(real[k],row[k]))
  check(machine(r)===snapshot(d+'report.html',128e6).toString()&&tasks(p,s)===snapshot(d+'tasks.html',128e6).toString())
  pages.set(row,r)
 }
 check(markup.includes('id="data"'))
 check(!path.resolve(out).startsWith(base+'/'))
 await fresh(out,tmp=>{
  if(cmd==='reopen'){
   let size=0
   const copy=(f,b)=>{
    size+=b.length;check(size<=cap.deliver)
    space(tmp,b.length);fs.mkdirSync(path.dirname(tmp+'/'+f),{recursive:true,mode:0o700});save(tmp+'/'+f,b)
   }
   for(const [row,r] of pages){
    const d=base+'/'+row.prefix
    for(const e of row.proofs)for(const [k,f] of Object.entries(e.files)){
     const bytes=snapshot(d+f,25e6)
     check(hash(bytes)===r.evidence.find(a=>a.id===e.id).sha256[k])
     copy(row.prefix+f,bytes)
    }
    for(const f of ['plan.json','report.json','observations.json','snapshot.json','tasks.html','report.html','coverage.json','pending.json','fixes.json','template.json']){
     const b=snapshot(d+f,128e6)
     if(f==='report.html')check(machine(r)===b.toString())
     if(f.endsWith('html'))check(!/<script\b/i.test(b.toString()))
     copy(row.prefix+f,b)
    }
    if(row.prefix){
     const single={...row,prefix:'',links:{raw:'report.html',tasks:'tasks.html',review:null}}
     const local={...journal,source:binding([single]),events:journal.events.filter(e=>targets.get(e.instance).row===row)}
     copy(row.prefix+'index.html',Buffer.from(documentFor([single],'','',local)))
    }
   }
   copy('index.html',Buffer.from(documentFor(rows,'','',journal)))
   copy('review.json',Buffer.from(JSON.stringify({...journal,digest:hash(JSON.stringify(journal))})))
   return
  }
  const {selected}=request
  check(request.schema==='ux-check/handoff@1'&&Array.isArray(selected)&&selected.length&&selected.length<=100&&new Set(selected).size===selected.length)
  let html='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src '+ "'none'; img-src data:"+'"><title>已确认问题</title><h1>已确认问题</h1>'
  let total=0
  for(const key of selected){
   const {row,x,state,last}=targets.get(key)
   check(last&&state==='已确认问题'&&row.registered&&x.state==='待核')
   const r=pages.get(row),proof=r.evidence.find(a=>a.id===x.context)
   const fields=[row.name,x.component,x.property,x.summary,x.action]
   check(fields.every(t=>typeof t==='string'&&!/[:/\\@]|token|password|bearer|secret/i.test(t)))
   html+='<article><h2>'+key.slice(0,10)+' · '+fields.slice(0,3).map(escape).join(' · ')+'</h2><p>'+escape(x.source)+' · '+escape(x.summary)+'</p><p>'+escape(x.action)+'</p>'
   for(const k of ['design','actual']){
    const f=proof.files[k]
    check(f==='evidence/'+proof.id+'-'+k+'.png'&&/^proof-\d+$/.test(proof.id))
    const data=snapshot(base+'/'+row.prefix+f,25e6)
    check(hash(data)===proof.sha256[k]&&data.readUInt32BE(16)*data.readUInt32BE(20)<=40e6)
    const img=PNG.sync.read(data),[a,b,w,h]=x[k]
    const l=a-proof[k][0],t=b-proof[k][1]
    check([l,t,w,h].every(Number.isSafeInteger)&&l>=0&&t>=0&&w>0&&h>0&&l+w<=img.width&&t+h<=img.height)
    check(w*h<Math.min(2e6,img.width*img.height/2))
    for(const other of row.issues){
     if(selected.includes(other.instanceId)||!other[k])continue
     const [u,v,m,n]=other[k]
     check(a+w<=u||u+m<=a||b+h<=v||v+n<=b)
    }
    total+=w*h;check(total<=12e6)
    const cut=new PNG({width:w,height:h})
    PNG.bitblt(img,cut,l,t,w,h,0,0)
    html+='<figure><figcaption>'+(k==='design'?'设计':'开发')+' · 原图 '+img.width+' × '+img.height+' · 位置 '+a+', '+b+'</figcaption><img src="data:image/png;base64,'+PNG.sync.write(cut).toString('base64')+'"></figure>'
   }
   html+='</article>'
  }
  check(Buffer.byteLength(html)<=32e6)
  save(tmp+'/index.html',html)
  save(tmp+'/private.json',{source,version:hash(JSON.stringify(journal)),selected,output:hash(html)})
 })
 console.log(JSON.stringify({cmd,events:journal.events.length}))
}catch{console.error('交付或恢复受阻：核对来源、事件、证据、重叠区域及输出目录。禁止分享私有请求。');process.exitCode=2}
