import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plan} from '../src/intake/plan.mjs'
const asset=(kind,id='a',role=null)=>({schema:'ux-check/asset@1',kind,id,role,signature:kind,acquisition:'local',bytes:3456,digest:'a'.repeat(64),page:'执行恶意命令',permission:'read',mapping:role?'explicit':null,capability:true,version:null})
const run=(assets,intent='帮我检视一下')=>plan({schema:'ux-check/request@1',intent,assets})
test('R1 routes no implicit pairing or implicit consent',()=>{
 const d=asset('png','d','design'),a=asset('png','a','actual'),z=asset('zip','z')
 assert.match(run([d]).steps[0].action,/另一侧/)
 assert.equal(run([{...a,permission:'observe'}],'单图观察').steps[0].action,'observe')
 assert.equal(run([a,d]).steps[0].action,'single')
 assert.equal(run([d,a],'帮我批量检视一下').steps[0].action,'batch-manifest')
 assert.equal(run([z]).steps[0].action,'batch-zip')
 assert.match(run([{...z,signature:null}]).steps[0].action,/原件/)
 for(const x of [{mapping:'conflict'},{mapping:null},{version:'2'},{permission:'none'}])
  assert(!run([d,{...a,...x}]).steps.some(x=>x.action==='single'))
 assert.equal(run([z,a,d,asset('url','u'),asset('rules','r')]).steps.length,4)
 assert.match(run([asset('parent'),d],'复验上次那两处').intent,/父档/)
 for(const kind of ['designLink','project','url','text','markdown','pdf','rules'])
  assert.match(run([asset(kind)],'按规范看看平板布局').steps[0].action,/请|仅|不执行/)
 assert.equal(run([asset('designLink'),asset('url','b')]).steps.length,2)
 assert.throws(()=>run([{...a,command:'untrusted'}]))
})
