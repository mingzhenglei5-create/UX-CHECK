import {capsules} from './capsule.mjs';
import {inside,dist} from './compare.mjs';

export function rgb(img,x,y){
  const i=(img.width*y+x)*4;
  return [img.data[i],img.data[i+1],img.data[i+2]];
}
export function parentOf(box,pairs=[],side){
  return pairs.find(p=>p[side]&&inside(box,p[side]))?.id??null;
}
// Equal-colour scanline runs propose boxes. Verify their four exterior edges
// and sample the interior independently before treating them as measurements.
export function regions(img,side,c,p,coverage,ocr,tr){
  const {width:w,height:h,data}=img;
  const pixels=new Uint32Array(data.buffer,data.byteOffset,w*h);
  const counter=coverage[side]={};
  const items=[];
  let work=0,cut=null;
  bucket('line').shortRunSeeds=0;
  function bucket(type){
    return counter[type]??={proposed:0,excluded:{},matched:0,unmatched:0,unprocessed:0};
  }
  let sampleBox;
  function exclude(b,why){tr?.event(side,sampleBox[1],why,sampleBox);b.excluded[why]=(b.excluded[why]||0)+1}
  const outer=rgb(img,0,0);
  function finish(r){
    const {x,y,width,height}=r,thin=Math.min(width,height)<=2;
    const box=[x,y,width,height],type=thin?'line':'block',b=bucket(type);
    sampleBox=box;
    b.proposed++;
    if(thin?Math.max(width,height)<24:Math.min(width,height)<10)return exclude(b,'small');
    const fill=rgb(img,x,y);
    if(dist(fill,outer)<16)return exclude(b,'backgroundLike');
    if(!x||!y||x+width>=w||y+height>=h)return exclude(b,'clipped');
    const edge=(a,d,dx,dy,len)=>{
      let hits=0,total=0;
      for(let i=0;i<len;i+=Math.ceil(len/48)){
        if(dist(rgb(img,a+dx*i,d+dy*i),fill)>=24)hits++;
        total++;
      }
      return hits/total;
    };
    const support=[edge(x-1,y,0,1,height),edge(x+width,y,0,1,height),
      edge(x,y-1,1,0,width),edge(x,y+height,1,0,width)];
    if(Math.min(...support)<.75)return exclude(b,'weak_edge');
    let same=0,n=0,spread=0;
    for(let j=y;j<y+height;j+=Math.ceil(height/24))
      for(let i=x;i<x+width;i+=Math.ceil(width/24)){
        const delta=dist(rgb(img,i,j),fill);
        n++;same+=Number(!delta);spread=Math.max(spread,delta);
      }
    if(same/n<.72)return exclude(b,'content_unknown');
    const parent=parentOf(box,c.pairs,side);
    const sample={box,method:'等距网格，最多 24×24',n,spread,share:same/n};
    tr?.event(side,y,'accepted',box,{support,share:same/n});
    items.push({type,box,parent,source:'runs',quality:Math.min(...support,same/n),support,sample,fill});
  }
  bucket('block');bucket('line');
  let active=new Map();
  scan:for(let y=0;y<h;y++){
    const next=new Map();
    for(let x=0;x<w;){
      const start=x,idx=y*w+x,color=pixels[idx];
      while(x<w&&pixels[y*w+x]===color)x++;
      const width=x-start;
      if(width<10&&width>2||data[idx*4+3]!==255){tr?.event(side,y,'shortOrAlpha');continue}
      // Vertical line seeds must persist; rejected texture stays in the pixel ledger.
      if(width<=2&&!active.has(start+':'+width+':'+color)&&
        (y+23>=h||[1,2,5,11,23].some(d=>pixels[idx+d*w]!==color))){
        tr?.event(side,y,'unstableSeed');bucket('line').shortRunSeeds++;
        continue;
      }
      if(++work>p.budget.lines||items.length>=p.budget.objects){cut=y;break scan}
      tr?.event(side,y,'seed',[start,y,width,1]);
      const key=start+':'+width+':'+color;
      let r=active.get(key);
      if(!r)r={x:start,y,width,height:0};
      active.delete(key);
      r.height++;
      next.set(key,r);
    }
    // Continue a container through an interrupted interior only while both
    // outside boundaries stay in place. Its interior is verified again above.
    for(const [key,r] of active){
      const start=y*w+r.x,end=start+r.width-1;
      if(r.width>12&&r.x>0&&end+1<(y+1)*w&&pixels[start]===pixels[start-w]&&
        pixels[end]===pixels[start]&&pixels[start-1]!==pixels[start]&&pixels[end+1]!==pixels[start]){
        tr?.event(side,y,'bridged');
        r.height++;
        next.set(key,r);
        continue;
      }
      if(items.length>=p.budget.objects){cut=y;break scan}
      finish(r);
    }
    active=next;
  }
  if(cut===null)for(const r of active.values()){
    if(items.length>=p.budget.objects){cut=h-1;break}
    finish(r);
  }
  if(cut!==null){
    coverage.gaps.push({reason:'budget',side,box:[0,0,w,h],stoppedAt:cut,total:null,lowerBound:items.length,next:'分段补图，包含跨越扫描线的对象'});
  }
  if(cut===null)capsules(img,side,c,p,coverage,items,tr);
  if(ocr.items.length||ocr.status==='ok')bucket('text');
  for(const t of ocr.items.slice(0,p.budget.ocr)){
    bucket('text').proposed++;
    items.push({type:'text',source:'ocr',quality:t.confidence,box:t.box,text:t.text,
      parent:parentOf(t.box,c.pairs,side)});
  }
  for(const [kind,b] of Object.entries(counter)){
    b.afterFilter=b.proposed-Object.values(b.excluded).reduce((a,v)=>a+v,0);
    const truncated=kind==='text'?ocr.truncated:cut!==null;
    b.beforeFilter=truncated?null:b.proposed;
    b.truncated=truncated?null:0;
  }
  items.forEach((t,i)=>{
    const origin=c.pairs?.find(q=>q.id===t.parent)?.[side]??[0,0];
    const [x,y,l,k]=t.box;
    const related=items.find((v,j)=>j<i&&v.type===t.type&&v.box.every((u,n)=>u===t.box[n]));
    Object.assign(t,{id:side+'-'+i,side,local:[x-origin[0],y-origin[1],l,k],best:[],margin:null,
      matchId:null,reason:null,related:related?.id??null});
    if(related)t.reason='duplicate';
    else if(!inside(t.box,coverage.common))t.reason='outside_overlap';
    else if(t.type==='text'&&t.quality<.75)t.reason='weak_ocr';
    else if(t.quality<.86)t.reason='weak_edge';
  });
  return items;
}
