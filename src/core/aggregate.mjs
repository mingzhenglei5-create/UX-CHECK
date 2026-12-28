import {point,inside,dist} from './compare.mjs';
import {rgb} from './regions.mjs';

export function aggregate(r,objects,crop,images){
  const record=(kind,status,key,reason,refs,data={})=>{
    const f={id:'item-'+r.findings.length,stableKey:key,kind,status,reason,measurementIds:[],
      evidenceIds:refs,nextAction:status==='review'?'核对同状态局部，必要时补充配对框':
      status==='deviation'?'对照设计边界检查布局或填色，再提交修复图':'保留证据',...data};
    r.findings.push(f);
    return f;
  };
  for(const m of r.matches){
    const a=objects.get(m.design),b=objects.get(m.actual);
    m.evidenceIds=crop(a.box,b.box,'局部原点');
    if(a.type==='text'&&a.text!==b.text)record('text','review','text:'+a.box,'原文有差异，核对标点与文字',m.evidenceIds,{targetIds:[a.id,b.id]});
  }
  for(const t of r.candidates){
    if(t.matchId||t.reason==='duplicate')continue;
    const uncertain=t.reason==='ambiguous';
    const [x,y,w,h]=t.box;
    const img=t.type==='text'||t.reason==='outside_overlap'?null:images[t.side==='design'?'actual':'design'];
    const center=img&&rgb(img,x+(w>>1),y+(h>>1));
    const cleared=center&&dist(center,t.fill)>=24&&[[x,y],[x+w-1,y+h-1],[x,y+h-1],[x+w-1,y]]
      .every(([i,j])=>dist(center,rgb(img,i,j))<12);
    const anchored=r.matches.filter(m=>m.parent===t.parent&&objects.get(m.design).type!=='text'&&
      objects.get(m.design).box.every((v,i)=>Math.abs(v-objects.get(m.actual).box[i])<=5));
    const noDestination=t.reason==='no_candidate'||t.reason==='weak_edge'&&
      t.best.every(edge=>edge.cost>r.policy.matching.maxCost);
    const suspected=cleared&&noDestination&&t.type!=='text'&&anchored.length>=2;
    const reason=uncertain?'外观或位置有多个解，请框选对应对象':suspected?
      (t.side==='design'?'疑似缺失，请核实原位和其他去向':'疑似新增，请核实来源'):'对应不明：'+t.reason;
    const refs=crop(t.box,t.box,'同位置');
    record(t.type,t.reason==='outside_overlap'?'unassessed':'review',t.side+':'+t.parent+':'+t.box,
      reason,refs,{targetIds:[t.id],batch:uncertain?'identity:'+t.parent+':'+t.type+':'+t.box[1]:null});
  }
  return record;
}
export function group(r,record,objects){
  for(const m of r.measurements){
    const pair=r.matches.find(x=>x.id===m.matchId),a=objects.get(pair.design);
    const k=m.property,shift=m.shifts.at(-1);
    const key=[a.parent,a.type,a.box,k,m.neighbor].join(':');
    const targetIds=[pair.design,pair.actual];
    const make=(status,why,batch,extra)=>record(k,status,key,why,m.evidenceIds,
      {measurementIds:[m.id],targetIds,batch,...extra});
    if(shift?.support)make('deviation','共同位移 '+shift.value+' '+m.unit,shift.id,{stableKey:key+':shared',shared:true});
    const over=m.delta!==null&&Math.abs(m.residual)>m.tolerance;
    if(!m.reliable){
      if(m.delta===null||!over)continue;
      make('review',m.reason,null);continue;
    }
    if(!over)continue;
    if(m.explained){make('explained',m.explained,null);continue}
    const vector=k==='fill'?m.actual.map((v,i)=>v-m.expected[i]):m.residual;
    const batch=k==='fill'?[k,a.parent,a.type,m.design[1],m.design[3],m.actualBox[1],vector].join(':'):null;
    make('deviation',k+' 超出容差 '+m.tolerance,batch);
  }
  const bins=new Map();
  for(const f of r.findings){
    const id=f.batch??f.id;
    if(!bins.has(id))bins.set(id,[]);
    bins.get(id).push(f);
  }
  for(const members of bins.values()){
    const first=members[0],id='group-'+r.groups.length;
    for(const f of members)f.groupId=id;
    r.groups.push({id,status:first.status,memberIds:members.map(f=>f.id),basis:first.batch||first.reason,
      evidenceIds:first.evidenceIds,exceptions:[],outliers:members.flatMap(f=>f.measurementIds)
        .filter(id=>{const v=r.measurements.find(x=>x.id===id);return v.shifts.length&&Math.abs(v.residual)>v.tolerance})});
  }
}
// Classify only pixels supported by the observed fills and their changed
// boundaries. Interior changes are not excused by box membership.
export function residuals(r,a,b,objects,crop,record){
  const c=r.coverage,[,,w,h]=c.common;
  const flags=new Uint8Array(w*h);
  const A=new Uint32Array(a.data.buffer,a.data.byteOffset,w*h),B=new Uint32Array(b.data.buffer,b.data.byteOffset,w*h);
  const counts=c.pixelReasons={measured:0,identity:0,exception:0,edge:0,residual:0};
  const boxes=r.exceptions;
  for(const e of boxes){
    const p=r.inputs.pairs.find(q=>q.id===e.pairId);
    const inset=v=>[v[0]+e.insetBox[0],v[1]+e.insetBox[1],...e.insetBox.slice(2)];
    e.design=inset(p.design);e.actual=inset(p.actual);e.hits=0;
    e.applicable=e.design.every((v,i)=>v===e.actual[i])&&inside(e.design,c.common);
    // Do not approve a change crossing the declared content boundary.
    if(e.applicable){
      const [x,y,l,k]=e.design;
      const changed=(i,j)=>A[j*w+i]!==B[j*w+i];
      for(let i=x;i<x+l;i++)if(changed(i,y)||changed(i,y+k-1))e.applicable=false;
      for(let j=y;j<y+k;j++)if(changed(x,j)||changed(x+l-1,j))e.applicable=false;
    }
    if(!e.applicable)record('content','review','exception:'+e.id,'父区错位、触边或超出共同区，例外未适用',crop(e.design,e.actual,'内容'));
  }
  for(const p of r.inputs.pairs){
    if(!p.design||!p.actual){
      const box=p.design||p.actual;
      record('pair','review','pair:'+p.id,'单侧区域，核对是否增缺',crop(box,box,'同位置'));
    }
  }
  let visits=0;
  for(const t of r.candidates){
    if(t.type==='text'||t.reason==='outside_overlap'||t.related)continue;
    const q=t.matchId&&r.matches.find(m=>m.id===t.matchId);
    const other=q&&objects.get(t.side==='design'?q.actual:q.design);
    const own=t.side==='design'?a:b,opposite=own===a?b:a;
    const [x,y,l,k]=t.box;
    if((visits+=l*k)>w*h*6){c.gaps.push({reason:'budget',box:c.common,next:'减少重叠区域后复检'});break}
    const stable=other&&t.box.every((v,i)=>v===other.box[i]);
    for(let j=Math.max(0,y-1);j<Math.min(h,y+k+1);j++)for(let i=Math.max(0,x-1);i<Math.min(w,x+l+1);i++){
      const n=j*w+i;
      if(A[n]===B[n]||flags[n])continue;
      if(!point(i,j,t.box)){
        if(stable&&t.type==='block'&&dist(rgb(a,i,j),rgb(b,i,j))<=12&&
          dist(rgb(own,i,j),t.fill)>24)flags[n]=3;
        continue;
      }
      if(dist(rgb(own,i,j),t.fill)!==0)continue;
      if(!other)flags[n]=2;
      else if(point(i,j,other.box)?dist(rgb(opposite,i,j),other.fill)===0:
        dist(rgb(opposite,i,j),rgb(own,x-1,y))<=12)flags[n]=1;
    }
  }
  const tiles=new Map();
  const tile=Math.max(128,Math.ceil(Math.sqrt(w*h/r.policy.budget.regions)*1.25));
  let overflow=0;
  for(let n=0;n<w*h;n++){
    if(A[n]===B[n])continue;
    const x=n%w,y=Math.floor(n/w);
    if(flags[n]){counts[['','measured','identity','edge'][flags[n]]]++;continue}
    const e=boxes.find(e=>e.applicable&&inside([x-1,y-1,3,3],e.design));
    if(e){e.hits++;counts.exception++;continue}
    counts.residual++;
    const key=Math.floor(x/tile)+':'+Math.floor(y/tile);
    if(!tiles.has(key)){
      if(tiles.size>=r.policy.budget.regions){overflow++;continue}
      tiles.set(key,[x,y,x,y,0]);
    }
    const v=tiles.get(key);
    v[0]=Math.min(v[0],x);v[2]=Math.max(v[2],x);v[3]=y;v[4]++;
  }
  if(overflow)c.gaps.push({reason:'budget',box:c.common,pixels:overflow,next:'按区域分段重新检查'});
  c.sparse=[];
  for(const [x,y,u,v,count] of tiles.values()){
    const box=[x,y,u-x+1,v-y+1];
    c.sparse.push({box,count});
    record('pixels','review','residual:'+box,'未解释局部变化 '+count+' 图像 px，核对素材、文字和结构',crop(box,box,'同位置'));
  }
  for(const e of boxes)if(e.hits)record('content','explained','exception:'+e.id,'已获准的内部变化：'+e.reason,crop(e.design,e.actual,'内容'));
  if(counts.edge)record('edge','explained','edge','边界稳定，紧邻轮廓的微变 ≤12',r.overview);
}
