import test from 'node:test'
import assert from 'node:assert/strict'
import {schedule} from '../src/batch/schedule.mjs'
function page(jobId,n=32){
 const costs={original:[{pixels:100},{pixels:100}]}
 const ids=Array.from({length:n},(_,i)=>'proof-'+i)
 for(const k of ids)costs[k]=Array.from({length:3},()=>({pixels:50}))
 return {jobId,costs,groups:ids.map(k=>[k]),overview:[ids[0]]}
}
test('E1 four balanced pages, full tasks, no read claims',()=>{
 for(const order of [[1,2,3,4],[3,1,4,2]]){
  const a=order.map(i=>page(i)),v=schedule(a)
  assert.deepEqual(v.pages.map(p=>p.allocated.length-1),[15,14,14,14])
  assert.equal(v.left.images,1)
  assert.equal(v.pages.flatMap(p=>p.deferred).length,71)
  assert.deepEqual(v,schedule(a))
  assert(!JSON.stringify(v).includes('seenEvidenceIds'))
 }
})
test('E1 pixels, missing, single-side and multi-proof units',()=>{
 const a=page(1,4)
 a.groups=[['proof-1','proof-2'],['proof-3']]
 a.costs['proof-3'].length=1
 const v=schedule([a],180,420)
 assert.deepEqual(v.pages[0].deferred,['proof-1','proof-2'])
 assert.equal(v.left.pixels,20)
 delete a.costs['proof-1']
 assert.equal(schedule([a]).pages[0].reasons[0].reason,'缺失或成本未知')
 assert.throws(()=>schedule([a],181))
 assert.throws(()=>schedule([a],180,120000001))
})
