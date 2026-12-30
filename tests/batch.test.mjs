import './guard.mjs'
import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {spawnSync} from 'node:child_process'
import {crc32} from 'node:zlib'
import {cap,unit,hash,bound} from '../src/batch/limits.mjs'
import {inventory} from '../src/batch/input.mjs'
import {enumerate,ratio} from '../src/batch/zip.mjs'
import {archive,fixture} from './batch-fixtures.mjs'
const root=fs.mkdtempSync(fs.realpathSync(process.env.UX_SCRATCH||os.tmpdir())+'/批量 回归-')
after(()=>fs.rmSync(root,{recursive:true}))
const read=f=>JSON.parse(fs.readFileSync(f))
const write=(f,b)=>fs.writeFileSync(f,Buffer.isBuffer(b)?b:JSON.stringify(b),{flag:'wx',mode:0o600})
const go=(args,status=0)=>{
 const r=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',timeout:30000,env:{}})
 assert.equal(r.status,status,r.stderr)
 return r.stdout
}
const cli=(status,...args)=>go([unit+'/scripts/batch.mjs',...args],status)
for(const k of ['demo','board'])go([unit+'/examples/make-'+k+'.mjs','--out',k])
const rows=fixture(root),good=rows.slice(0,2),image=rows[0][1]
async function list(entries){
 const dir=fs.mkdtempSync(root+'/scan-')
 write(dir+'/x',archive(entries))
 return inventory({zip:dir+'/x',acquisition:'fixture'},dir)
}
function* perm(xs){
 if(!xs.length)yield []
 for(const x of xs)for(const rest of perm(xs.filter(y=>y!==x)))yield [x,...rest]
}
test('Z01 48 orders, both exact side hashes, UTF8, metadata, descriptor and store',async()=>{
 let count=0
 for(const prefix of ['','本周 验收/'])for(const order of perm(rows)){
  const v=await list([...order.map(([n,...r])=>[prefix+n,...r]),['__MACOSX/._x'],['.DS_Store']])
  assert.equal(v.rows.length,2)
  assert.deepEqual(v.rows.flatMap(r=>[r.designId,r.actualId].map(id=>v.inputs.find(x=>x.inputId===id).sha256)),rows.map(x=>hash(x[1])))
  count++
 }
 assert.equal(count,48)
 const raw=Buffer.from('设计稿/01.png'),extra=Buffer.alloc(9+raw.length)
 extra.writeUInt16LE(0x7075);extra.writeUInt16LE(extra.length-4,2);extra[4]=1;extra.writeUInt32LE(crc32(raw),5);raw.copy(extra,9)
 assert.equal((await list([[raw,image,{extra,flag:0}],good[1]])).rows[0].pair,'ready')
 extra[5]^=1
 await assert.rejects(list([[raw,image,{extra}]]))
})
test('Z02 isolated ambiguity, unsupported, missing and identical pairs',async()=>{
 for(const [l,r] of [['A','a'],['1','001'],['01_首页','01_个人'],['x/b','b'],['B',null],[null,'C'],['a','a','a'],['é','é','e\u0301']]){
  const items=[...rows.slice(2)]
  if(l)items.push(['设计稿/'+l+'.png',image])
  if(r)items.push(['开发截图/'+r+'.png',image])
  if(l===r)items.push(['设计稿/'+l.normalize('NFD')+'.PNG',image])
  const v=await list(items)
  assert.equal(v.inputs.length,items.length)
  assert.deepEqual(v.rows.filter(x=>x.pair==='ready').map(x=>x.pageKey),['设置 页面'])
  assert(v.inputs.slice(2).every(x=>x.reason))
 }
 assert.equal((await list([good[0]])).rows[0].reason,'NEED_ACTUAL')
 assert.equal((await list([...rows,['外/设计稿/x.png',image]])).rows.length,0)
 assert.equal((await list([...good,good[0]])).rows[0].reason,'CONFLICT')
 assert.equal((await list([good[0],[good[1][0],image]])).rows[0].pair,'ready')
})
test('Z03 late unsafe records refused before work, no public log',()=>{
 const f=root+'/sentinel';write(f,Buffer.from('safe'))
 const cases=['../sentinel','/x','C:/x','a\\b','//x','x//z','./z','x\u0000','\u202ey','__MACOSX/../x','x.zip',Buffer.from([255])]
 .map(n=>[n,image])
 for(const cfg of [{attr:0xa0000000},{attr:0x10000000},{flag:1},{flag:64},{mismatch:true},{offset:1},{size:99999},{crc:1}])cases.push(['x',image,cfg])
 cases.push(['x.png',archive([])],['x.png',Buffer.from([31,139,8])],['设计稿',image])
 const a=archive(rows)
 for(const [i,b] of [...cases.map(x=>archive([...good,x])),a.subarray(0,-1),Buffer.from('not zip')].entries()){
  write(root+'/x'+i,b)
  const r=spawnSync(process.execPath,[unit+'/scripts/batch.mjs','prepare','--zip','x'+i,'--out','unsafe'],{cwd:root,env:{},encoding:'utf8'})
  assert.equal(r.status,2,String(i));assert.equal(r.stdout,'')
  assert.equal(JSON.parse(r.stderr).schema,'ux-check/batch-error@1')
  assert(!r.stderr.includes(root)&&!fs.existsSync(root+'/unsafe'))
 }
 assert.equal(fs.readFileSync(f,'utf8'),'safe')
})
test('Z04 boundaries by counters, real excess and stream mismatch',async()=>{
 for(const limit of Object.values(cap)){
  for(const n of [limit-1,limit])assert.equal(bound(n,limit),n)
  assert.throws(()=>bound(limit+1,limit))
 }
 ratio(0,0);ratio(200,1);assert.throws(()=>ratio(201,1));assert.throws(()=>ratio(1,0))
 for(const entries of [Array(129).fill(['x']),[['a'.repeat(1025)]],[['x',image,{size:1799}]],Array(41).fill(rows[0])])
  await assert.rejects(list(entries))
 await enumerate(archive(Array(128).fill(['a'.repeat(1024)])),()=>{})
 const b=Buffer.from(image);b.writeUInt32BE(100001,16)
 assert.equal((await list([[good[0][0],b],good[1]])).rows[0].reason,'PNG')
})
test('Z05 valid ZIP CRC bad PNG, missing side, conflict, wrong observation, interruption',()=>{
 const bad=Buffer.from(image);bad[31]^=1
 write(root+'/batch',archive([...good,['设计稿/02.png',bad],['开发截图/02.png',image],...rows.slice(2),['设计稿/缺.png',image],['设计稿/B.png',image],['设计稿/B.png',image]]))
 const v=JSON.parse(cli(3,'prepare','--zip','batch','--out','work'))
 assert.equal(v.jobs.filter(r=>r.ready).length,2)
 const [x,y]=v.jobs.filter(r=>r.ready).map(r=>'work/jobs/'+r.jobId+'/')
 const state=['--state','work/state.json']
 fs.copyFileSync(root+'/'+x+'machine/observations.json',root+'/'+y+'observations/wrong.json')
 cli(2,'attach',...state,'--job',v.jobs.filter(r=>r.ready)[1].jobId,'--observations',y+'observations/wrong.json')
 const out=JSON.parse(cli(3,'finalize',...state,'--out','out'))
 assert.deepEqual(out.counts,{complete:0,limited:2,unpaired:2,failed:1,notRun:0})
 cli(2,'finalize',...state,'--out','out')
 fs.renameSync(root+'/'+x+'prepared.json',root+'/interrupted')
 assert.equal(JSON.parse(cli(3,'finalize',...state,'--out','more')).counts.notRun,1)
})
test('B04 partial coverage and incompatible scale keep verified machine packages',()=>{
 const inputs=['design','tail','variant','actual'].map((name,i)=>({id:'i'+i,file:'board/'+name+'.png'}))
 write(root+'/range',{schema:'ux-check/batch@1',inputs,jobs:[
  {id:'p1',label:'a',basis:'explicit',design:'i0',actual:'i1',scope:'fullPage'},
  {id:'p2',label:'b',basis:'explicit',design:'i2',actual:'i3',designMeta:{scale:1},actualMeta:{scale:2}}
 ]})
 cli(3,'prepare','--manifest','range','--out','ranges')
 cli(3,'finalize','--state','ranges/state.json','--out','range-result')
 const v=read(root+'/range-result/batch.json')
 assert.equal(v.totals.dual,2)
 assert.deepEqual(v.rows.map(x=>x.comparison),['partial','not_comparable'])
 assert(v.rows[0].counts.coverageGaps>0&&v.rows[1].cards===0)
})
test('B05 exchange data, ordinary events and markup rejected',()=>{
 write(root+'/ok',archive(rows))
 cli(0,'prepare','--zip','ok','--out','pair')
 const d=root+'/pair/jobs/'
 const files=['review/plan.json','machine/observations.json','machine/report.json','machine/evidence/proof-0-design.png','input/design.png','machine/template.json','machine/index.html','prepared.json']
 for(const [i,f] of files.entries()){
  const target=d+'0001/'+f,old=fs.readFileSync(target)
  try{
   fs.copyFileSync(d+'0002/'+f,target)
   const r=JSON.parse(cli(3,'finalize','--state','pair/state.json','--out','swap'+i))
   assert.equal(r.counts.failed,1,f);assert.equal(r.counts.limited,1)
  }finally{fs.writeFileSync(target,old)}
 }
})
test('B02 strict manifest, alias conflict, explicit identity reuse, unsafe path',()=>{
 const inputs=['design','actual','tail','variant','reverse'].map((n,i)=>({id:'i'+i,file:'board/'+n+'.png'}))
 const job=(n,d,a)=>({id:n,label:n,design:'i'+d,actual:'i'+a,basis:'explicit'})
 const m={schema:'ux-check/batch@1',inputs,jobs:[job('a',0,1),job('b',1,2),job('c',3,4)]}
 write(root+'/manifest',m)
 const v=JSON.parse(cli(3,'prepare','--manifest','manifest','--out','multi'))
 assert.equal(v.jobs.filter(x=>x.ready).length,1)
 for(const [i,x] of [{cmd:true},{inputs:[...inputs,inputs[0]]},{inputs:[{id:'i',file:'../demo/design.png'}]}].entries()){
  write(root+'/bad'+i,{...m,...x})
  cli(2,'prepare','--manifest','bad'+i,'--out','rejected')
 }
})

test('W01 inert input and pinned offline script',async()=>{
 const {render}=await import('../src/batch/workbench.mjs')
 const {createHash}=await import('node:crypto')
 const pageKey='</script><img src=x onerror=alert(1)>'
 const html=render({rows:[{jobId:'0001',pageKey,status:'unpaired',reason:'NEED_ACTUAL'}],inputs:[],counts:{},totals:{}},root)
 assert(!html.includes(pageKey))
 const rows=JSON.parse(html.match(/id="data">(.+?)<\/script>/s)[1])
 assert.equal(rows[0].name,pageKey)
 assert.equal(rows[0].pending,'待核数未知')
 const code=html.match(/<script>(.+?)<\/script>/s)[1]
 assert(html.includes("script-src 'sha256-"+createHash('sha256').update(code).digest('base64')+"'"))
 assert(!/innerHTML|fetch\(|eval\(|<img src=/.test(html))
})

test('W02 offline archive exposes real machine tasks, missing side and damaged PNG',()=>{
 const bad=Buffer.from(image);bad[31]^=1
 write(root+'/viewer',archive([['设计稿/00.png',image],...good,['设计稿/03.png',bad],['开发截图/03.png',image]]))
 cli(3,'prepare','--zip','viewer','--out','pages')
 cli(3,'finalize','--state','pages/state.json','--out','report')
 const html=fs.readFileSync(root+'/report/index.html','utf8')
 const view=JSON.parse(html.match(/id="data">(.+?)<\/script>/s)[1])
 assert.equal(view.length,3)
 assert(view.some(x=>x.note.includes('PNG')&&!x.dual))
 assert(view.some(x=>x.note.includes('NEED_ACTUAL')&&!x.dual))
 const page=view.find(x=>x.dual),dir=root+'/report/pages/'+page.id
 const o=read(dir+'/observations.json')
 assert.deepEqual(page.unread,o.unreadEvidenceIds)
 assert.deepEqual(page.tasks.map(t=>t.taskId).sort(),o.unassignedTaskIds.sort())
 assert.deepEqual(page.cards,[])
 for(const link of Object.values(page.links))assert(fs.existsSync(root+'/report/'+link))
 for(const p of page.proofs)for(const f of Object.values(p.files))assert(fs.existsSync(dir+'/'+f))
})
