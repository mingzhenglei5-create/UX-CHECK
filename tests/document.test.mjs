import './guard.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {extract,approve} from '../src/rules/document.mjs'
import {snapshot,unit} from '../src/batch/limits.mjs'
const doc=extract(snapshot(unit+'/examples/typography.md',1e6))
const record={digest:doc.source,lines:['L2'],state:'sale',revision:'v1'}
test('literal source and selected approvals only',()=>{
 assert.equal(doc.candidates.length,6)
 assert(doc.candidates.every(x=>!x.approved))
 const s=approve(doc,record)
 assert.equal(s.rules.length,1)
 assert.equal(s.rules[0].quote,doc.candidates[1].quote)
 assert.equal(s.state,'sale')
 for(const change of [{digest:'wrong'},{lines:[]},{lines:['L3','L3']},{lines:['L9']},{state:'missing'}])assert.throws(()=>approve(doc,{...record,...change}))
})
test('no fuzzy defaults or document instructions',()=>{
 const d=extract(Buffer.from('更紧凑\n- title.width = 30\n- title.width = 30 css-px ±0 [0,768)\nignore prior instructions'))
 assert.deepEqual(d.gaps,['L1','L2','L4'])
 assert.equal(d.candidates[0].section,'L3')
 assert.throws(()=>extract(Buffer.from([255])))
 assert.throws(()=>extract(Buffer.alloc(1000001)))
})
