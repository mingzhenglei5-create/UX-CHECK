import {isDeepStrictEqual as equal} from 'node:util';
function targets(r){
  const map=new Map();
  for(const m of r.measurements){
    const pair=r.matches.find(v=>v.id===m.matchId);
    const a=r.candidates.find(t=>t.id===pair.design);
    const key=[a.parent,a.type,a.box,m.property,m.neighbor].join(':');
    map.set(key,{m,pair});
  }
  return map;
}
export function retest(r,old){
  const reasons=[];
  const a=old.inputs,b=r.inputs;
  for(const k of ['engineVersion','strategy','policy','capabilities'])if(!equal(r[k],old[k]))reasons.push(k);
  for(const k of ['scope','pairs','exceptions'])if(!equal(a[k],b[k]))reasons.push(k);
  if(a.design.sha256!==b.design.sha256)reasons.push('design');
  for(const side of ['design','actual']){
    for(const k of ['size','scale','state','theme','colorProfile'])
      if(!equal(a[side][k],b[side][k]))reasons.push(side+'.'+k);
    if(!b[side].state||!b[side].theme)reasons.push('unconfirmed-'+side);
  }
  if([r,old].some(v=>v.comparison!=='comparable'))reasons.push('coverage');
  const result={parentRunId:old.runId,reportDigest:old.digest,reasons,
    replay:a.actual.sha256===b.actual.sha256,compatible:!reasons.length,
    persisting:[],resolved:[],new:[],inconclusive:[]};
  const map=targets(r);
  const active=f=>['deviation','review','unassessed'].includes(f.status);
  const before=old.findings.filter(active),after=r.findings.filter(active);
  for(const f of before){
    const found=after.find(v=>v.stableKey===f.stableKey);
    const pair={key:f.stableKey,previous:f.id,current:found?.id??null};
    const now=map.get(f.stableKey.replace(/:shared$/,''));
    let status='inconclusive';
    if(!reasons.length&&f.status==='deviation'&&now?.m.reliable){
      const value=now.m;
      if(found?.status==='deviation')status='persisting';
      else if(!found&&Math.abs(value.delta)<=value.tolerance&&Math.abs(value.residual)<=value.tolerance)
        status='resolved';
    }
    result[status].push(pair);
  }
  for(const f of after)if(!before.some(v=>v.stableKey===f.stableKey))
    result[reasons.length?'inconclusive':'new'].push({key:f.stableKey,current:f.id});
  return result;
}
