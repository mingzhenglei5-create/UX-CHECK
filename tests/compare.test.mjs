import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './samples.mjs';
import {decode} from '../src/io/png.mjs';
import {compare} from '../src/core/compare.mjs';
import policy from '../profiles/default-v1.json' with {type:'json'};
for(const n of [1,2,12,14])test('raster '+n,()=>{
  const s=sample(n),a=decode(s.design),b=decode(s.actual);
  const v=compare(a,b,s.task,policy);
  if(n===1)assert(v.exactEqual&&!s.design.equals(s.actual));
  if(n===2)assert(v.raw>0&&v.filtered===0);
  if(n===12)assert(v.reasons.includes('scale')&&!v.common);
  if(n===14)assert.equal(v.gaps[0].box[3],90);
});
test('bad png',()=>assert.throws(()=>decode(Buffer.alloc(10))));
