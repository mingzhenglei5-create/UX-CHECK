import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../src/core/analyze.mjs';
import {sample} from './samples.mjs';
import {decode} from '../src/io/png.mjs';
import profile from '../profiles/default-v1.json' with {type:'json'};
import {PNG} from 'pngjs';
function input(n,opts={}){
  const s=sample(n,2101,opts);
  return {design:decode(s.design),actual:decode(s.actual),context:s.task,policy:structuredClone(profile)};
}
for(const mode of ['repeat','missing','weak','timeout','punctuation','failed'])test('injected OCR '+mode,async()=>{
  const value=input(3);
  value.policy.budget.timeout=20;
  value.context.pairs=[{id:'a',design:[1,1,90,80],actual:[1,1,90,80]},
    {id:'b',design:[110,1,90,80],actual:[110,1,90,80]}];
  const r=await analyze(value,{recognize:async({side})=>{
    if(mode==='timeout')return new Promise(()=>{});
    if(mode==='failed')throw Error('test');
    const actual=side==='actual';
    const items=[10,120].map(x=>({text:mode==='punctuation'&&actual?'X!':'X',box:[x,20,40,20],confidence:mode==='weak'?.2:.95,source:'test'}));
    return {status:'ok',version:'1',provider:'mock',truncated:false,items:mode==='missing'&&actual?[]:items};
  }});
  assert.equal(r.counts.deviationGroups,1);
  const text=r.candidates.filter(t=>t.type==='text');
  if(mode==='repeat')assert(text.length===4&&text.every(t=>t.matchId));
  else if(['timeout','failed'].includes(mode))assert.equal(r.capabilities.ocr.actual.status,mode);
  else assert(text.length&&text.every(t=>!t.matchId));
});
test('threshold equality, DPR and insufficient anchors',async()=>{
  for(const d of [10,11]){
    const v=input(1,{extra:r=>r[1][0]+=d});
    v.context.design.scale=v.context.actual.scale=2;
    const r=await analyze(v);
    assert.equal(r.counts.deviationGroups,d===11?1:0);
    assert(r.measurements.some(m=>m.property==='x'&&m.delta===d/2));
    assert.equal(r.shifts.length,0);
  }
});
test('50 shift + 18 independent residual; group follows members',async()=>{
  const v=input(1,{extra:row=>row.forEach((q,i)=>q[1]+=i===1?68:50)});
  const r=await analyze(v);
  assert(r.shifts.some(s=>s.delta===50&&s.support.length===2)===false);
  const x=input(1,{extra:row=>row.forEach(q=>q[1]+=50)});
  for(const [j,a] of [x.design,x.actual].entries())for(let y=20+j*68;y<58+j*68;y++)
    for(let i=30;i<95;i++)a.data.writeUInt32BE(0x7a198aff,4*(y*a.width+i));
  const result=await analyze(x);
  assert(result.shifts.some(s=>s.delta===50));
  assert(result.measurements.some(m=>m.residual===18));
});
test('35 height, stable neighbour order and evidence budget',async()=>{
  const v=input(1,{extra:row=>{row[0][3]+=35;row[2][1]+=35}});
  const r=await analyze(v);
  assert(r.measurements.some(m=>m.property==='height'&&m.delta===35));
  const last=r.measurements.find(m=>m.property==='y'&&m.delta===35);
  const [x,y,w,h]=last.design;
  for(let j=y;j<y+h;j++){
    const off=(j*800+x)*4;
    assert(v.design.data.subarray(off,off+w*4).equals(v.actual.data.subarray(off+35*3200,off+35*3200+w*4)));
  }
  v.policy.budget.pixels=1;
  assert.equal((await analyze(v)).comparison,'partial');
});
test('long page budget, both tail directions, mixed background',async()=>{
  const v=input(1);
  v.context.scope='fullPage';
  for(const [k,h] of [['design',12000],['actual',11900]]){
    v[k]=new PNG({width:60,height:h});v[k].data.fill(255);
    for(let y=0;y<h;y++)if(y%24<12)for(let x=10;x<38;x++)v[k].data.writeUInt32BE(0x333333ff,(60*y+x)*4);
  }
  const r=await analyze(v);assert.equal(r.comparison,'partial');
  assert(r.coverage.gaps.some(g=>g.reason==='budget')&&r.coverage.gaps.some(g=>g.side==='design'&&g.box[3]===100));
  const artwork=await analyze(input(11));
  assert(artwork.measurements.some(v=>v.property==='fill'&&v.samples[0].spread>22&&!v.reliable));
  const mixed=input(5);mixed.actual.profile='different';
  const q=await analyze(mixed);
  assert.equal(q.counts.deviationGroups,0);assert(q.counts.reviewMembers>0);
});
