import {dist} from './compare.mjs';
const key=t=>t.text?.normalize('NFKC').trim().replace(/\s+/g,' ');
const center=(r,i)=>r[i]+r[i+2]/2;
function neighbors(a,list){
  return [0,1].flatMap(axis=>[-1,1].map(sign=>{
    const near=list.filter(t=>t!==a&&t.parent===a.parent&&t.type===a.type&&
      sign*(center(t.local,axis)-center(a.local,axis))>0&&
      Math.abs(center(t.local,1-axis)-center(a.local,1-axis))<=Math.max(8,a.local[3-axis]/2))
      .sort((u,v)=>sign*(u.local[axis]-v.local[axis]))[0];
    return near?.local.slice(2).join(':')??null;
  }));
}
function edge(a,b){
  const u=a.local,v=b.local;
  const [dx,dy]=(a.side==='design'?a:b).searchHint?.offset??[0,0];
  const sign=a.side==='design'?1:-1;
  const position=Math.hypot(u[0]-v[0]+sign*dx,u[1]-v[1]+sign*dy)/Math.max(48,u[2],v[2],u[3],v[3]);
  const shape=Math.abs(Math.log(u[2]/v[2]))+Math.abs(Math.log(u[3]/v[3]));
  const color=a.fill?dist(a.fill,b.fill)/255:0;
  const neighborhood=a.near.filter((k,i)=>k!==b.near[i]).length;
  return {position,shape,color,neighborhood,cost:position+.8*shape+.2*color+.04*neighborhood};
}
export function match(left,right,p,coverage,tr){
  const all=left.concat(right),matches=[];
  for(const list of [left,right])for(const t of list)t.near=neighbors(t,list);
  const {maxCost,minMargin}=p.matching;
  for(const t of all){
    if(t.reason)continue;
    const peers=t.side==='design'?right:left;
    const pool=peers.filter(q=>!q.reason&&t.parent===q.parent&&t.type===q.type&&key(t)===key(q));
    tr?.search(t,pool,peers);
    t.best=pool.map(q=>({id:q.id,...edge(t,q)})).sort((a,b)=>a.cost-b.cost).slice(0,2);
    if(t.best.length>1)t.margin=t.best[1].cost-t.best[0].cost;
  }
  const ambiguous=t=>t.margin!==null&&t.margin<minMargin;
  for(const t of left){
    if(t.reason||!t.best.length)continue;
    const best=t.best[0],q=right.find(v=>v.id===best.id);
    if(ambiguous(t)||ambiguous(q)||q.best[0]?.id!==t.id)continue;
    if(best.cost>maxCost||best.shape>.85||best.position>1&&best.neighborhood>=2)continue;
    const id='match-'+matches.length;
    t.matchId=q.matchId=id;
    t.reason=q.reason=t.text!==q.text?'content_unknown':'mutual';
    matches.push({id,design:t.id,actual:q.id,parent:t.parent,method:'mutual',cost:best.cost});
  }
  for(const t of all){
    const b=coverage[t.side][t.type];
    if(t.matchId)b.matched++;
    else if(t.reason==='outside_overlap'||t.reason==='duplicate')b.unprocessed++;
    else{
      b.unmatched++;
      t.reason??=!t.best.length?(t.type==='text'?'content_unknown':'no_candidate'):
        t.best[0].cost>maxCost?'weak_edge':'ambiguous';
    }
    b.rate=b.afterFilter?b.matched/b.afterFilter:null;
  }
  for(const side of ['design','actual'])for(const b of Object.values(coverage[side]))b.rate??=null;
  return matches;
}
