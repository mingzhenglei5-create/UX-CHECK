import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assess} from './assess.mjs'
test('independent judge rejects swaps, abstention, duplicates, missing attributes and outside boxes',()=>{
 const a=[0,0,40,30],b=[20,0,40,30]
 const items=[a,[120,0,40,30]].map((design,i)=>({id:String(i),type:'block',relation:'pair',design,actual:i?design:b}))
 const roots=[{ids:['0'],property:'x',delta:20,critical:true}]
 const r={candidates:items.flatMap(t=>['design','actual'].map(side=>({id:side+t.id,side,box:t[side],type:'block'}))),
  matches:[0,1].map(i=>({id:String(i),design:'design'+i,actual:'actual'+i})),coverage:{gaps:[]},
  measurements:[{id:'m',property:'x',delta:20,matchId:'0'}],findings:[{id:'f',measurementIds:['m']}],groups:[{status:'deviation',memberIds:['f']}]}
 const score=()=>assess(r,{items,roots}).counts
 assert.equal(score().T,1)
 r.groups.push(r.groups[0]);assert.equal(score().D,1);r.groups.pop()
 roots.push({...roots[0],property:'width'});assert.equal(score().critical,1)
 r.matches.reverse();r.matches[0].actual='actual0';r.matches[1].actual='actual1'
 assert.equal(score().wrong,2);assert.equal(score().T,0)
 r.matches=[];assert.equal(score().C,0)
 items[0].parent='1';assert.equal(score().B,1)
})
