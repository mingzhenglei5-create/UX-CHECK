import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {replayJournal} from '../src/review/journal.mjs'
const rows=[{registered:true,issues:[{instanceId:'i',state:'待核',targets:['a'],evidenceIds:['b']}]}]
const input={schema:'ux-check/decisions@1',source:'s',events:[]}
function add(action,note='',undo=null){
 const e={id:randomUUID(),instance:'i',actor:'local',at:new Date().toISOString(),action,note,undo,previous:input.events.at(-1)?.id??null,members:['a'],evidence:['b']}
 input.events.push(e)
 return e.id
}
test('D1 replay, notes, revert, stale and tampered chains',()=>{
 const run=()=>replayJournal(rows,'s',input).get('i')
 add('confirm','理由')
 const note=add('note','新备注')
 assert.equal(run().note,'新备注')
 add('undo','',note)
 assert.equal(run().note,'理由')
 const ignored=add('ignore')
 assert.equal(run().state,'忽略')
 add('undo','',ignored)
 assert.equal(run().state,'已确认问题')
 add('request')
 assert.equal(run().state,'需补信息')
 for(const patch of [{members:[]},{evidence:[]},{previous:null},{id:input.events[0].id},{action:'bad'},{note:'https://invalid'},{instance:'other'}]){
  const v=structuredClone(input)
  Object.assign(v.events.at(-1),patch)
  assert.throws(()=>replayJournal(rows,'s',v))
 }
 assert.throws(()=>replayJournal(rows,'other',input))
})
