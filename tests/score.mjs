import assert from 'node:assert/strict';
export function score(r,{n,layouts:[design,actual]}){
  const c=r.counts;
  assert.equal(c.deviationGroups,[0,0,1,1,1,1,2,0,1,0,0,0,0,0,0,1][n-1]);
  assert.equal(r.comparison,n===12?'not_comparable':n===14?'partial':'comparable');
  if(![8,11,13,15].includes(n))assert.equal(c.reviewMembers,0);
  const strong=r.findings.filter(f=>f.status==='deviation');
  const field=(property,delta,i=1)=>{
    const v=r.measurements.find(m=>m.property===property&&String(m.design)===String(design[i]));
    assert(v&&Math.abs(v.delta-delta)<=1&&String(v.actualBox)===String(actual[i]));
    assert(strong.some(f=>f.measurementIds.includes(v.id)));
    return v;
  };
  if(n===1)assert(r.coverage.exactEqual&&!r.coverage.bytesEqual);
  if(n===2)assert(r.coverage.raw&&r.coverage.pixelReasons.edge);
  if(n===3)field('x',20);
  if(n===4)field('width',28);
  if(n===5)assert.equal(field('fill',64).actual[1]-field('fill',64).expected[1],64);
  if(n===6||n===7){
    assert.equal(r.shifts[0].delta,32);
    assert.equal(r.shifts[0].support.length,3);
    assert(r.groups.some(g=>g.memberIds.length===3));
    for(let i=0;i<3;i++)field('y',32,i);
    if(n===7)field('width',18);
  }
  if(n===8||n===15){
    const box=design[n===8?1:3];
    assert(r.findings.some(f=>f.status==='review'&&f.reason.includes('疑似缺失')&&
      f.evidenceIds.some(id=>r.evidence.some(e=>e.id===id&&String(e.design)===String(box)&&String(e.actual)===String(box)))));
  }
  if(n===9){
    assert.equal(strong.length,3);
    for(let i=0;i<3;i++)field('fill',64,i);
  }
  if(n===10)assert(r.exceptions[0].hits&&c.explained);
  if(n===11)assert(c.reviewMembers>0&&r.coverage.pixelReasons.residual);
  if(n===12)assert.equal(r.outcome,'unknown');
  if(n===13){
    assert.deepEqual([c.unmatchedDesign,c.unmatchedActual,c.reviewGroups,c.reviewMembers],[2,1,1,3]);
    assert(r.candidates.filter(t=>!t.matchId).every(t=>t.reason==='ambiguous'));
  }
  if(n===14)assert.equal(r.coverage.gaps[0].box[3],90);
  if(n===16)assert.deepEqual(field('gap0',10).neighbor,design[0]);
  return true;
}
// Only use independently adjudicated root labels. Ambiguous assignments
// must be resolved before calling, not by taking the first candidate.
export function metrics({G,T,F,D,U,R,decisions,covered,members,negativeErrors,negativePages}){
  const A=T+F+D+U;
  const ratio=(a,b)=>b?a/b:null;
  return {A,T,F,D,U,R,G,precision:ratio(T,A),wrong:ratio(F,A),repeated:ratio(D,A),
    effective:ratio(T+R,A+decisions),miss:G-T,recall:ratio(T,G),remaining:G-T-R,
    memberCoverage:ratio(covered,members),negativePageRate:ratio(negativeErrors,negativePages)};
}
