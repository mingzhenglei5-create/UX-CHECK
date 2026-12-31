import './guard.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluate} from '../src/rules/evaluate.mjs'
import {plan} from '../src/rules/report.mjs'
import {get,unit} from '../src/batch/limits.mjs'
const spec=get(unit+'/examples/catalog.json')
const rule=spec.rules[3]
const t={key:'title',stable:true,box:[0,0,200,50],values:{width:200}}
const frame={id:'a',width:768,executed:true,authorized:true,ready:true,state:'ready',page:'catalog',theme:'light',targets:[t],image:'sample'}
const run=(r={},f={})=>evaluate({...spec,rules:[{...rule,...r}]},{...frame,...f})[0]
test('measurement uses full precision and explicit bounds',()=>{
 assert.equal(plan.length,12)
 for(const [expected,status] of [[200,'符合'],[200.5,'符合'],[201,'符合'],[201.001,'违反']])
  assert.equal(run({expected,tolerance:1}).status,status)
 assert.equal(run({max:768}).status,'不适用')
 assert.equal(run({min:768}).status,'符合')
 assert.equal(run({},{authorized:false}).status,'未执行')
})
test('no evidence, unsafe grammar or ambiguous identity never decides',()=>{
 for(const r of [{approved:false},{unit:'em'},{expected:null},{component:'body *'},{tolerance:null},{script:'x'}])assert.equal(run(r).status,'未知')
 for(const f of [{targets:[]},{targets:[t,t]},{targets:[{...t,values:{}}]},{targets:[{...t,stable:false}]},{ready:false},{image:null}]){
  assert.equal(run({},f).status,'未知')
  assert.equal(run({},f).actual,null)
 }
 assert(evaluate({...spec,rules:[rule,rule]},frame).every(x=>x.status==='未知'))
 assert.throws(()=>evaluate({...spec,rules:Array(201).fill(rule)},frame))
})
