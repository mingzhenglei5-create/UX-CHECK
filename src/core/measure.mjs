import {dist} from './compare.mjs';
export const median=values=>{
  const a=values.slice().sort((x,y)=>x-y);
  return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
};
function aligned(a,b,i){
  const j=1-i;
  return Math.abs(a[j]-b[j])<=Math.max(6,Math.min(a[j+2],b[j+2])*.35);
}
export function measure(r,objects){
  const p=r.policy,s=r.inputs.design.scale??1;
  const unit=r.inputs.design.scale?'逻辑单位':'图像 px';
  const rows=r.matches.map(m=>({m,a:objects.get(m.design),b:objects.get(m.actual)}))
    .filter(t=>t.a.type!=='text');
  function add(t,property,expected,actual,delta,tolerance,extra={}){
    const {m,a,b}=t;
    const f={id:'value-'+r.measurements.length,matchId:m.id,property,design:a.box,actualBox:b.box,
      expected,actual,unit,delta,tolerance,residual:delta,shifts:[],reliable:true,
      method:'双侧连续外边界',evidenceIds:m.evidenceIds,...extra};
    r.measurements.push(f);
    return f;
  }
  for(const t of rows){
    const {a,b}=t;
    t.fields=['x','y','width','height'].map((k,i)=>add(t,k,a.box[i]/s,b.box[i]/s,
      (b.box[i]-a.box[i])/s,p[k]));
    const reliable=r.coverage.colorReliable&&[a,b].every(({sample})=>
      sample.share>=p.fillSample.minimumShare&&sample.spread<=p.fillSample.maximumSpread);
    add(t,'fill',a.fill,b.fill,dist(a.fill,b.fill),p.fill,{unit:'RGB',method:'内部主色最大通道差',
      reliable,samples:[a.sample,b.sample],reason:reliable?null:'混色、色域或透明度不确定'});
  }
  // Independent controls vote once per axis. A row may explain a secondary
  // displacement, never size, colour, or neighbour spacing.
  function cluster(list,i,scope){
    if(list.length<p.shift.minimum)return;
    const value=t=>t.fields[i].residual;
    const ranked=list.map(t=>list.filter(q=>Math.abs(value(q)-value(t))<=p.shift.spread))
      .sort((a,b)=>b.length-a.length);
    const delta=median(ranked[0].map(value));
    const voters=list.filter(t=>Math.abs(value(t)-delta)<=p.shift.spread);
    if(Math.abs(delta)<=list[0].fields[i].tolerance||voters.length<p.shift.minimum||
      voters.length<=list.length*p.shift.majority)return;
    const move={id:'shift-'+r.shifts.length,scope,axis:i,delta,support:voters.map(t=>t.m.id),
      counter:list.filter(t=>!voters.includes(t)).map(t=>t.m.id),total:list.length};
    r.shifts.push(move);
    for(const t of list){
      const f=t.fields[i];
      if((scope==='row'||t.a.searchHint)&&!voters.includes(t))continue;
      if(!voters.includes(t)&&Math.abs(f.residual)<=f.tolerance)continue;
      f.shifts.push({id:move.id,value:delta,support:voters.includes(t)});
      f.residual-=delta;
    }
  }
  for(const parent of new Set(rows.map(t=>t.a.parent))){
    const voters=rows.filter(t=>t.a.parent===parent&&t.a.type==='block'&&Math.min(t.a.quality,t.b.quality)>=.95);
    for(const i of [0,1]){
      cluster(voters,i,'parent');
      const pending=new Set(voters.filter(t=>Math.abs(t.fields[i].residual)>5));
      for(const t of pending){
        const row=[...pending].filter(v=>aligned(t.a.box,v.a.box,0));
        cluster(row,i,'row');
        row.forEach(v=>pending.delete(v));
      }
    }
  }
  for(const t of rows)for(const axis of [0,1]){
    const gap=(u,v)=>v.box[axis]-u.box[axis]-u.box[axis+2];
    function nearest(v){
      return r.candidates.filter(u=>u.side===v.side&&u.type===v.type&&u.parent===v.parent&&
        aligned(u.box,v.box,axis)&&gap(u,v)>=0).sort((a,b)=>gap(a,v)-gap(b,v))[0];
    }
    const u=nearest(t.a),v=nearest(t.b);
    if(!u&&!v)continue;
    if(!u?.matchId||u.matchId!==v?.matchId){
      add(t,'gap'+axis,null,null,null,p.gap,{reliable:false,reason:'相邻对象或顺序变化，无法计算间距'});
      continue;
    }
    const a=gap(u,t.a),b=gap(v,t.b),size=(v.box[axis+2]-u.box[axis+2])/s;
    const neighbor=rows.find(q=>q.a===u);
    const explained=Math.abs(size)>p.width&&Math.abs((b-a)/s+size)<=p.x;
    const displacement=[t,neighbor].some(o=>Math.abs(o.fields[axis].residual)>p.x)&&
      Math.abs((b-a)/s+size)>p.gap;
    const shared=o=>o.fields[axis].shifts.reduce((sum,v)=>sum+v.value,0);
    const attributed=shared(t)-shared(neighbor);
    const linked=attributed!==0&&Math.abs((b-a)/s-attributed)<1e-8&&size===0&&
      [t,neighbor].every(o=>o.fields[axis].residual===0);
    add(t,'gap'+axis,a/s,b/s,(b-a)/s,p.gap,{method:'同一相邻对象的可见边距',neighbor:u.box,
      neighborId:u.matchId,sizeContribution:-size,shiftContribution:attributed,explained:linked?'两端共同位移之差，原始间距保留':explained?'前项尺寸变化':displacement?'相邻起点位置变化已单列':null,
      evidenceIds:[...t.m.evidenceIds,...neighbor.m.evidenceIds]});
  }
}
