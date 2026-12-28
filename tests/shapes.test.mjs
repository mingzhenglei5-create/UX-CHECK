import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './samples.mjs';
import {regions} from '../src/core/regions.mjs';
import {match} from '../src/core/match.mjs';
import {decode} from '../src/io/png.mjs';
import p from '../profiles/default-v1.json' with {type:'json'};
for(const n of [3,4,5,8,13,15,16])test('objects '+n,()=>{
  const s=sample(n),coverage={common:[0,0,800,600],gaps:[]};
  const [a,b]=['design','actual'].map(k=>regions(decode(s[k]),k,s.task,p,coverage,{items:[]}));
  const m=match(a,b,p,coverage);
  assert.equal(m.length,n===13?1:n===8?3:4);
  if(n===13)assert.equal(b.find(t=>!t.matchId).reason,'ambiguous');
  if(n===15)assert.equal(a.find(t=>!t.matchId).box[3],1);
});
