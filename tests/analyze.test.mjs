import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './samples.mjs';
import {analyze} from '../src/core/analyze.mjs';
import {decode} from '../src/io/png.mjs';
import policy from '../profiles/default-v1.json' with {type:'json'};
export function run(n,opts={},providers={},p=policy){
  const s=sample(n,2101,opts);
  return analyze({design:decode(s.design),actual:decode(s.actual),context:s.task,policy:p},providers);
}
for(const [i,n] of [0,0,1,1,1,1,2,0,1,0,0,0,0,0,0,1].entries()){
  test('A '+(i+1),async()=>{
    const r=await run(i+1);
    assert.equal(r.counts.deviationGroups,n);
    if(![8,11,13,15].includes(i+1))assert.equal(r.counts.reviewMembers,0);
    else assert(r.counts.reviewGroups>0);
  });
}
test('art and width',async()=>{
  const r=await run(10,{expand:true});
  assert.equal(r.counts.deviationGroups,1);
  assert(r.exceptions[0].hits>0);
});
