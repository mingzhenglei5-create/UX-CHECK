import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {spawnSync,spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {source,copyProofs} from '../src/review/read.mjs'
import {plan} from '../src/review/plan.mjs'
import {blank,replay} from '../src/review/replay.mjs'
const cwd=fileURLToPath(new URL('../',import.meta.url))
const dir=fs.mkdtempSync(fs.realpathSync(process.env.UX_SCRATCH||os.tmpdir())+'/review-')
const call=(script,...args)=>spawnSync(process.execPath,['--import','./tests/guard.mjs',script,...args],{cwd,encoding:'utf8'})
const get=f=>JSON.parse(fs.readFileSync(f))
assert.equal(call('examples/make-demo.mjs','--out',dir+'/demo').status,0)
const result=call('scripts/run.mjs','--task',dir+'/demo/task.json','--out',dir)
const file=dir+'/'+JSON.parse(result.stdout).report,src=source(file),proofs=copyProofs(src.root,src.r,()=>{})
const p=plan(src,proofs),cmd='scripts/review.mjs'
const invoke=(out,...rest)=>call(cmd,'--report',file,'--out',dir+'/'+out,...rest)
function event(t,decision='fix'){
 return {eventId:'e',taskId:t.taskId,actorAlias:'a',at:new Date().toISOString(),decision,reason:'<script>bad()</script>',
  affectedIds:t.remainingIds.slice(0,1),remainingIds:t.remainingIds.slice(1),evidenceIds:t.evidenceIds,supersedes:null}
}
const run=(p,...events)=>replay(p,{...blank(p),events})
test('explicit replay: shared displacement leaves separate width, partial revoke',()=>{
 assert.equal(invoke('first').status,0)
 assert.equal(invoke('first').status,2)
 assert.equal(call('examples/make-decisions.mjs',dir+'/first/plan.json',dir+'/example.json').status,0)
 for(const name of ['again','repeat'])assert.equal(invoke(name,'--decisions',dir+'/example.json').status,0)
 const s=get(dir+'/again/snapshot.json')
 assert.deepEqual(s,get(dir+'/repeat/snapshot.json'))
 assert.equal(s.fixes.length,1)
 assert(s.pending.some(t=>t.decision==='revoke'))
 assert(s.pending.some(t=>t.values.some(c=>c.value.delta===18)))
 assert.equal(source(file).digest,src.digest)
})
test('unknown, stale, unreferenced, duplicate, conflict and circular decisions fail closed',()=>{
 const e=event(p.tasks[0])
 for(const delta of [{supersedes:'e'},{remainingIds:e.affectedIds},{taskId:'unknown'},{affectedIds:['x']},{decision:'all'},{evidenceIds:[]},{evidenceIds:['fake']},{decision:'revoke'}])
   assert.throws(()=>run(p,{...e,...delta}))
 assert.throws(()=>run(p,e,e))
 assert.throws(()=>run(p,e,{...e,eventId:'f'}))
 for(const delta of [{planVersion:'old'},{sourceDigest:'old'}])assert.throws(()=>replay(p,{...blank(p),...delta}))
 const log=dir+'/events.json'
 fs.writeFileSync(log,JSON.stringify({...blank(p),events:[e]}))
 assert.equal(invoke('escaped','--decisions',log).status,0)
 assert(fs.readFileSync(dir+'/escaped/index.html','utf8').includes('&lt;script&gt;'))
})
test('multi-value selection partitions, revoke just one, missing identity not guessed',()=>{
 const r=structuredClone(src.r)
 r.findings[0].measurementIds.push(r.measurements[0].id)
 const a=plan({...src,r},proofs),t=a.tasks[0],e=event(t,'unsure')
 assert.equal(e.remainingIds.length,1)
 assert.throws(()=>run(a,{...e,remainingIds:[]}))
 const both={...e,affectedIds:t.remainingIds,remainingIds:[]}
 const s=run(a,both,{...e,eventId:'r',decision:'revoke',supersedes:'e'})
 assert.equal(s.records.filter(v=>v.decision==='unsure').length,1)
 r.findings[0].id=null
 assert.throws(()=>plan({...src,r},proofs))
})
test('one missing frame, multiple gaps: later checks remain independent',()=>{
 const r=structuredClone(src.r)
 r.coverage.gaps=[{reason:'outside_overlap'},{reason:'evidence_budget'}];r.counts.coverageGaps=2;r.comparison='partial'
 const a=plan({...src,r},proofs),g=a.tasks.filter(t=>t.kind==='coverage')
 const s=run(a,event(g[0],'request'))
 assert.equal(s.coverage.length,2)
 assert.equal(s.coverage[1].decision,'unanswered')
 assert.throws(()=>run(a,event(g[0])))
})
test('relative escape, URL, evidence tampering, missing proof and links',()=>{
 const r=structuredClone(src.r),bad=()=>copyProofs(src.root,r,()=>{})
 for(const url of ['../x','https://invalid.test','file:///bad']){r.evidence[0].files.design=url;assert.throws(bad)}
 const folder=dir+'/broken'
 fs.cpSync(src.root,folder,{recursive:true})
 const target=folder+'/'+src.r.evidence[1].files.design
 const check=()=>call(cmd,'--report',folder+'/report.json','--out',dir+'/missing')
 fs.appendFileSync(target,'x');assert.equal(check().status,2)
 fs.unlinkSync(target);fs.symlinkSync(file,target);assert.equal(check().status,2)
 fs.unlinkSync(target);assert.equal(check().status,3)
 assert.throws(()=>run(get(dir+'/missing/plan.json'),event(p.tasks[0])))
 assert.equal(call(cmd,'--report',file,'--out',src.root+'/nested').status,2)
 fs.mkdirSync(dir+'/ro',{mode:0o500})
 try{assert.equal(invoke('ro/new').status,2)}finally{fs.chmodSync(dir+'/ro',0o700)}
 assert.equal(invoke('bad','--hints','unknown').status,2)
})
test('missing local decoder cannot fall back to a parent package',()=>{
 const nested=dir+'/standalone'
 fs.mkdirSync(nested)
 for(const name of ['scripts','src'])fs.cpSync(cwd+name,nested+'/'+name,{recursive:true})
 fs.mkdirSync(dir+'/node_modules/pngjs',{recursive:true})
 fs.writeFileSync(dir+'/node_modules/pngjs/index.js',"throw Error('parent executed')")
 const r=call(nested+'/scripts/review.mjs','--report',file,'--out',dir+'/fallback')
 assert.equal(r.status,2)
 assert.equal(JSON.parse(r.stderr).error,'REVIEW_INVALID')
 assert.equal(r.stdout,'')
})
test('concurrent exports never overwrite',async()=>{
 const once=()=>new Promise(resolve=>spawn(process.execPath,['--import','./tests/guard.mjs',cmd,'--report',file,'--out',dir+'/race'],{cwd,stdio:'ignore'}).on('exit',resolve))
 assert.deepEqual((await Promise.all([once(),once()])).sort(),[0,2])
 assert.equal(get(dir+'/race/plan.json').sourceDigest,p.sourceDigest)
})
