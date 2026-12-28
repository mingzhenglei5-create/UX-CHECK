import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PNG} from 'pngjs'
import {analyze} from '../src/core/analyze.mjs'
import policy from '../profiles/default-v1.json' with {type:'json'}
import {diagnostic} from '../src/io/trace.mjs'
import {fixture} from './complex.mjs'
import {decode} from '../src/io/png.mjs'
import {retest} from '../src/core/retest.mjs'

export function longControls(variant,delta,repeat=false){
  const a=new PNG({width:820,height:1160});a.data.fill(0)
  for(let i=3;i<a.data.length;i+=4)a.data[i]=255
  const dot=(x,y,v)=>a.data.writeUInt32BE((v*0x1010100+255)>>>0,4*(y*a.width+x))
  const x=variant?577:76,y=(variant?285:160)+delta
  for(let i=0;i<110;i++)for(let j=0;j<44;j++)
    if(Math.hypot(Math.max(0,21.5-i,i-87.5),j-21.5)<22)dot(x+i,y+j,176)
  for(let i=0;i<148;i++)for(let j=0;j<126;j++){
    const v=(i*17+j*37+i*j+variant)%239
    dot((variant?38:555)+i,y-30+j,v)
    if(repeat)dot((variant?38:555)+i,y+270+j,v)
  }
  return a
}
for(const v of [0,1])test('independent context '+v,async()=>{
  const go=async repeat=>analyze({design:longControls(v,0,repeat),actual:longControls(v,201,repeat),policy,context:{design:{},actual:{}}})
  const r=await go(false)
  assert(r.matches.length===1&&r.measurements.some(m=>m.property==='y'&&m.delta===201))
  assert.equal((await go(true)).matches.length,0)
})
test('trace is passive, retest checks provenance and input',async()=>{
  const f=fixture(1),input={design:decode(f.design),actual:decode(f.actual),context:f.task,policy}
  const trace=diagnostic(),a=await analyze(input),b=await analyze(input,{trace})
  assert.deepEqual(a,b)
  assert.equal(JSON.parse(trace.finish(b)).decisions.length,b.candidates.length)
  assert(a.measurements.some(m=>m.property==='width'&&m.delta===26))
  const old=structuredClone(b)
  old.groups[0].id='another'
  assert(retest(a,old).persisting.length)
  old.engineVersion='earlier'
  assert.equal(retest(a,old).resolved.length,0)
})
test('changed repeated panels cannot establish identity',async()=>{
  const draw=changed=>{
    const p=new PNG({width:1180,height:870})
    for(let z=0;z<p.data.length;z+=4)p.data.writeUInt32BE(0x101010ff,z)
    for(let i=0;i<3;i++){
      const w=228+37*changed,x=53+i*(w+22),y=64+204*changed,h=w+18
      const fill=44+45*i+23*changed
      for(let u=0;u<w;u++)for(let v=0;v<h;v++){
        const j=u-w+117,k=v-h+54
        const inButton=Math.hypot(Math.max(0,16.5-j,j-72.5),k-16.5)<17
        p.data.writeUInt32BE(inButton?0xffffffff:fill*0x1010100+255,4*((y+v)*p.width+x+u))
      }
    }
    return p
  }
  const r=await analyze({design:draw(0),actual:draw(1),context:{design:{},actual:{}},policy})
  assert(!r.candidates.some(c=>c.source==='capsule'&&c.matchId))
})
test('ambiguous identity is not an automatic deletion',async()=>{
  const f=fixture(4)
  const r=await analyze({design:decode(f.design),actual:decode(f.actual),context:f.task,policy})
  assert.equal(r.counts.reviewMembers,12)
  assert.equal(r.questions.length,4)
  assert.equal(new Set(r.questions.flatMap(q=>q.memberIds)).size,12)
})
