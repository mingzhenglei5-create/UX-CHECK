import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {validate} from '../src/present/validate.mjs'
const cwd=fileURLToPath(new URL('../',import.meta.url))
const dir=fs.mkdtempSync(fs.realpathSync(process.env.UX_SCRATCH||os.tmpdir())+'/presentation-')
const get=f=>JSON.parse(fs.readFileSync(f))
function call(status,script,...args){
  const r=spawnSync(process.execPath,['--import','./tests/guard.mjs',script+'.mjs',...args],{cwd,encoding:'utf8'})
  assert.equal(r.status,status,r.stderr)
  return r.stdout&&JSON.parse(r.stdout)
}
call(0,'examples/make-board','--out',dir+'/input')
function create(name,code){
  const file=dir+'/'+call(code,'scripts/run','--task',dir+'/input/'+name+'.json','--out',dir).report
  call(code,'scripts/review','--report',file,'--out',dir+'/'+name)
  return ['--report',file,'--plan',dir+'/'+name+'/plan.json']
}
const args=create('task',0)
const show=(status,out,...options)=>call(status,'scripts/present',...args,'--out',dir+'/'+out,...options)
show(3,'machine','--machine')
const base=get(dir+'/machine/observations.json'),p=get(args[3]),t=p.tasks[0],e=p.proofs.find(e=>e.id===t.evidenceIds[0])
// Synthetic schema fixture only; no actual model reading is claimed.
const c={kind:'linked',id:'obs-1',region:'示例',component:'色块',design:e.design,actual:e.actual,
 context:p.overview[0],taskIds:[t.taskId],memberIds:t.memberIds,evidenceIds:[p.overview[0],e.id],
 observation:'模拟观察',impact:'待核',question:'是否符合预期？',basis:'框选',remaining:'另查',measure:'x'}
const o={...base,mode:'agent',cards:[c],unassignedTaskIds:base.unassignedTaskIds.slice(1),seenEvidenceIds:base.unreadEvidenceIds,unreadEvidenceIds:[],limitations:['模拟测试']}
const check=a=>validate(a,p,base.planDigest)
const save=(n,v)=>{const f=dir+'/'+n;fs.writeFileSync(f,v,{flag:'wx'});return f}
const file=save('sim.json',JSON.stringify(o))
test('synthetic presentation keeps full machine record, separate pending and immutable HTML',()=>{
  const v=show(0,'view','--observations',file)
  assert.equal(v.taskCount,p.tasks.length)
  assert.deepEqual(get(dir+'/view/pending.json'),get(dir+'/task/pending.json'))
  for(const f of ['report.html','report.json'])assert.deepEqual(fs.readFileSync(dir+'/view/'+f),fs.readFileSync(path.dirname(args[1])+'/'+f))
  assert.equal(get(dir+'/view/snapshot.json').events.length,0)
  show(2,'view','--machine')
})
test('schema, binding, membership, assignment, seen partitions fail closed',()=>{
  for(const b of [{schema:'unknown'},{runId:'other'},{sourceDigest:'x'},{planDigest:'x'},{mode:'machine'},{mode:'bad'},
    {unassignedTaskIds:[]},{unassignedTaskIds:base.unassignedTaskIds},{cards:[c,c]},{seenEvidenceIds:[]},{unreadEvidenceIds:[e.id]},
    {confirmed:true},{limitations:[]},{cards:[{...c,id:'obs-2',taskIds:['unknown']}]}])assert.throws(()=>check({...o,...b}))
  for(const patch of [{actual:[-1,0,1,1]},{design:[0,0,9999,1]},{memberIds:['unknown']},{evidenceIds:[c.context]},
    {evidenceIds:['fake',c.context]},{context:'fake'},{id:'?'},{measure:1},{decision:'fix'},{observation:'<img>'},{impact:'file:///secret'},{basis:'../data'}])
    assert.throws(()=>check({...o,cards:[{...c,...patch}]}))
  check({...o,mode:'partial',seenEvidenceIds:c.evidenceIds,unreadEvidenceIds:o.seenEvidenceIds.filter(id=>!c.evidenceIds.includes(id))})
  check({...o,unassignedTaskIds:base.unassignedTaskIds,cards:[{...c,kind:'independent',memberIds:[],taskIds:[],evidenceIds:[c.context]}]})
})
test('bad file, size, symlink, foreign plan and output boundaries',()=>{
  const link=dir+'/symlink'
  fs.symlinkSync(file,link)
  for(const f of [link,dir+'/missing',save('bad','{'),save('too-big','x'.repeat(1000001))])show(2,'bad-out','--observations',f)
  show(2,'bad-out')
  show(2,'task/inside','--machine')
  const other=create('same',0)
  call(2,'scripts/present','--report',args[1],'--plan',other[3],'--out',dir+'/bad-out','--machine')
  call(2,'scripts/present',...other,'--observations',file,'--out',dir+'/bad-out')
  assert(!fs.existsSync(dir+'/bad-out'))
})
test('incomparable and missing scope retained, never measured',()=>{
  for(const k of ['tail','scale']){
    const a=create(k,3)
    const v=call(3,'scripts/present',...a,'--out',dir+'/'+k+'-view','--machine')
    assert.equal(v.comparison,'not_comparable')
    assert.equal(v.unassigned,1)
    assert.equal(get(dir+'/'+k+'-view/coverage.json').length,1)
  }
})
test('tampered raw HTML, missing proof and altered JSON never exported',()=>{
  const a=create('variant',0),root=path.dirname(a[1])
  const reject=()=>call(2,'scripts/present',...a,'--machine','--out',dir+'/reject')
  const h=root+'/report.html',original=fs.readFileSync(h)
  fs.appendFileSync(h,'<script>')
  reject()
  fs.writeFileSync(h,original)
  const f=root+'/'+get(a[1]).evidence[0].files.design
  fs.renameSync(f,f+'.held')
  reject()
  fs.renameSync(f+'.held',f)
  fs.appendFileSync(a[1],' ')
  reject()
  assert(!fs.existsSync(dir+'/reject'))
})
