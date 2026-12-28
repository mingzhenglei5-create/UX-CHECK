import pixelmatch from 'pixelmatch';
export const dist=(a,b)=>Math.max(...[0,1,2].map(i=>Math.abs(a[i]-b[i])));
export const inside=([x,y,w,h],[a,b,u,v])=>x>=a&&y>=b&&x+w<=a+u&&y+h<=b+v;
export const point=(x,y,[a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h;
export function compare(a,b,c,p){
  const {design:d,actual:t}=c,reasons=[],notes=[],gaps=[];
  const w=a.width,h=Math.min(a.height,b.height);
  for(const k of ['state','theme','scale']){
    if(d[k]!==t[k]&&(k==='scale'||d[k]&&t[k]))reasons.push(k);
    if(!d[k]||!t[k])notes.push(k+' 未核实');
  }
  if(w!==b.width)reasons.push('width');
  if(a.height!==b.height&&c.scope==='viewport')reasons.push('height');
  if(c.scope==='fullPage')notes.push('假设上沿一致，滚动及局部错位需核实');
  const bytesEqual=d.sha256===t.sha256;
  const exactEqual=w===b.width&&a.height===b.height&&a.data.equals(b.data);
  if(exactEqual)notes.push('像素相同，可能重复来源，不能证明独立实现');
  const colorReliable=a.profile===b.profile&&!a.alpha&&!b.alpha;
  notes.push('8 位 RGBA，未转换色域；透明差分按白底诊断');
  if(!colorReliable)notes.push('透明或色彩配置不一致，填色仅待核');
  const info={notes,reasons,gaps,colorReliable,bytesEqual,exactEqual,common:null,raw:null,filtered:null};
  if(reasons.length){
    gaps.push({reason:'不同状态或栅格，请补同条件双图',design:[0,0,w,a.height],actual:[0,0,b.width,b.height]});
    return info;
  }
  for(const [side,img] of [['design',a],['actual',b]])if(img.height>h)
    gaps.push({side,box:[0,h,w,img.height-h],reason:'outside_overlap',next:'单独补齐尾部同范围截图'});
  const n=w*h*4,A=a.data.subarray(0,n),B=b.data.subarray(0,n);
  return {...info,common:[0,0,w,h],denominator:w*h,raw:pixelmatch(A,B,null,w,h,p.raw),
    filtered:pixelmatch(A,B,null,w,h,p.aux)};
}
