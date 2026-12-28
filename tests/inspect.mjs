import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {hash} from '../src/io/task.mjs';
export function verifyReport(file){
  const r=JSON.parse(fs.readFileSync(file));
  const root=path.dirname(file),html=fs.readFileSync(path.join(root,'report.html'),'utf8');
  for(const k of 'schema engineVersion runId parentRunId inputs policy capabilities comparison outcome counts coverage candidates matches measurements findings groups exceptions evidence retest'.split(' '))assert(Object.hasOwn(r,k),k);
  assert.equal(r.schema,'ux-check/report@1');
  assert(!/<script|(?:href|src)="(?:https?:|\/|data:|\.\.)/i.test(html));
  const index=new Set();
  for(const xs of [r.candidates,r.matches,r.measurements,r.findings,r.groups,r.evidence,r.shifts])
    for(const item of xs){assert(!index.has(item.id));index.add(item.id)}
  const proofs=new Set(r.evidence.map(t=>t.id)),paths=new Set();
  for(const v of r.evidence){
    assert(html.includes('id="'+v.id+'"'));
    for(const [name,rel] of Object.entries(v.files)){
      assert(/^evidence\/proof-\d+-(actual|design|diff)\.png$/.test(rel));
      const b=fs.readFileSync(path.join(root,rel));
      assert.equal(hash(b),v.sha256[name]);
      assert(html.includes('src="'+rel+'"'));paths.add(rel);
    }
    assert.equal(Object.keys(v.files).length,r.comparison==='not_comparable'?2:3);
  }
  for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g))
    assert(url.startsWith('#')?proofs.has(url.slice(1)):paths.has(url));
  for(const f of [...r.measurements,...r.findings,...r.groups]){
    assert(f.evidenceIds.every(id=>proofs.has(id)));
    if(!r.counts.coverageGaps)assert(f.evidenceIds.length);
    for(const id of [...f.measurementIds||[],...f.targetIds||[]])assert(index.has(id));
  }
  assert.deepEqual(r.groups.flatMap(g=>g.memberIds).sort(),r.findings.map(f=>f.id).sort());
  for(const g of r.groups)for(const id of g.memberIds)assert(r.findings.some(f=>f.id===id&&f.groupId===g.id));
  for(const s of ['design','actual']){
    const ids=new Set();
    for(const m of r.matches){
      assert(!ids.has(m[s])&&r.candidates.some(t=>t.id===m[s]&&t.matchId===m.id&&t.side===s));
      ids.add(m[s]);
    }
    for(const [k,v] of Object.entries(r.coverage[s]||{})){
      const xs=r.candidates.filter(t=>t.side===s&&t.type===k);
      assert.equal(xs.length,v.matched+v.unmatched+v.unprocessed);
      assert.equal(xs.length,v.afterFilter);
      assert.equal(xs.length+Object.values(v.excluded).reduce((a,b)=>a+b,0),v.proposed);
      assert(xs.every(t=>t.reason&&t.best.length<=2));
    }
  }
  return r;
}
if(process.argv[1]&&import.meta.filename===path.resolve(process.argv[1])){
  for(const p of process.argv.slice(2))console.log(verifyReport(p).counts);
}
