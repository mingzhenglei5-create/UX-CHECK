import test from 'node:test'
import assert from 'node:assert/strict'
import {compare} from '../src/retest/history.mjs'
test('T1 explicit selection and environment gates',()=>{
 const old={inputs:{actual:{scale:1},design:{scale:1}},findings:[{id:'a',status:'deviation',measurementIds:['m']}]}
 const e={origin:'top',locale:'zh',project:'app',content:'fixed',viewport:'800x600'}
 const map={original:e,updated:e,components:{x:'title.width'}}
 const x={instanceId:'x',source:'机器',targets:['a'],memberIds:['a']}
 const t={compatible:true,resolved:[{previous:'a'}],persisting:[],new:[{current:'b'}]}
 const run=(r=t,m=map,i=x)=>compare([i],old,{retest:r,findings:[{id:'b',status:'review'}]},m).map(v=>v.status)
 assert.deepEqual(run(),['实测已回到范围 · 待确认','新发现'])
 assert.equal(run({...t,replay:true})[0],'无法复验')
 assert.equal(run(t,{...map,updated:{...e,locale:'en'}})[0],'无法复验')
 assert.equal(run(t,{...map,components:{x:'same',y:'same'}})[0],'无法复验')
 assert.equal(run(t,map,{...x,source:'助手观察'})[0],'仍待核')
 assert.equal(run({...t,persisting:t.resolved,resolved:[]})[0],'仍存在')
 assert.equal(run({...t,compatible:false,reasons:['design']})[0],'无法复验')
 assert.equal(compare([x],old)[0].status,'无法复验')
})
