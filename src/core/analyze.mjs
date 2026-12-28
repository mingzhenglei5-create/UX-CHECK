import {questions} from './questions.mjs';
import {contextual} from './context.mjs';
import {compare} from './compare.mjs';
import {regions} from './regions.mjs';
import {match} from './match.mjs';
import {measure} from './measure.mjs';
import {aggregate,group,residuals} from './aggregate.mjs';

async function recognize(provider,image,side,limits){
  if(!provider)return {provider:'off',version:'1',status:'off',items:[],truncated:false,reason:'未执行'};
  let timer;
  const fail=status=>({status,provider:'injected',version:null,items:[],truncated:false,reason:status});
  try{
    const value=await Promise.race([provider({image,side,language:'und',limits}),
      new Promise(done=>{timer=setTimeout(()=>done(fail('timeout')),limits.timeout)})]);
    if(value.status!=='ok')return {...value,items:[]};
    const items=value.items.slice(0,limits.ocr);
    if(!items.every(t=>typeof t.text==='string'&&t.box.length===4&&t.box.every(Number.isInteger)
      &&t.box[0]>=0&&t.box[1]>=0&&t.box[2]>0&&t.box[3]>0&&t.box[0]+t.box[2]<=image.width
      &&t.box[1]+t.box[3]<=image.height&&Number.isFinite(t.confidence)))return fail('failed');
    return {...value,items,truncated:value.truncated||value.items.length>items.length};
  }catch{return fail('failed')}finally{clearTimeout(timer)}
}
export async function analyze({design,actual,context,policy},providers={}){
  const c={pairs:[],exceptions:[],scope:'viewport',...context};
  const tr=providers.trace;
  tr?.mark('input');
  const coverage=compare(design,actual,c,policy);
  tr?.mark('compare');
  const r={schema:'ux-check/report@1',engineVersion:'0.1.0-local.2',strategy:'context-v2',inputs:c,policy,
    capabilities:{geometry:'solid-rectangles',color:coverage.colorReliable?'RGB':'uncertain',
      typography:'off',radius:'off',dom:'off',ocr:{}},coverage,candidates:[],matches:[],measurements:[],
    shifts:[],findings:[],groups:[],exceptions:structuredClone(c.exceptions),evidence:[],retest:null};
  let budget=policy.budget.pixels;
  const comparable=!!coverage.common;
  function crop(a,b,mode){
    const pair=[a,b].map(([x,y,w,h],i)=>{
      const img=i?actual:design;
      const l=Math.max(0,x),t=Math.max(0,y);
      return [l,t,Math.min(img.width-l,w),Math.min(img.height-t,h)];
    });
    const size=pair.reduce((n,v)=>n+v[2]*v[3],0);
    if(size>budget||pair.some(v=>v[2]<=0||v[3]<=0)){
      coverage.gaps.push({reason:size>budget?'evidence_budget':'outside_overlap',design:a,actual:b,next:'裁切局部并补检'});
      return [];
    }
    budget-=size;
    const id='proof-'+r.evidence.length;
    const compared=comparable?[Math.min(pair[0][2],pair[1][2]),Math.min(pair[0][3],pair[1][3])]:null;
    r.evidence.push({id,mode,design:pair[0],actual:pair[1],compared,
      extra:pair.map(v=>compared?v[2]*v[3]-compared[0]*compared[1]:null)});
    return [id];
  }
  r.overview=crop([0,0,design.width,design.height],[0,0,actual.width,actual.height],'原图');
  coverage.ocr={design:null,actual:null};
  if(comparable){
    const sides=[];
    for(const [side,image] of [['design',design],['actual',actual]]){
      const o=await recognize(providers.recognize,image,side,policy.budget);
      const {items,...info}=o;
      r.capabilities.ocr[side]=info;
      if(o.status==='ok'&&!o.truncated)coverage.ocr[side]=items.length;
      if(o.truncated||!['ok','off'].includes(o.status))
        coverage.gaps.push({side,reason:o.truncated?'ocr_budget':o.status,box:coverage.common,next:'核对文字来源'});
      sides.push(regions(image,side,c,policy,coverage,o,tr));tr?.mark(side);
    }
    r.candidates=sides.flat();
    contextual(...sides,design,actual,tr);
    r.matches=match(...sides,policy,coverage,tr);tr?.mark('match');
    const objects=new Map(r.candidates.map(t=>[t.id,t]));
    const record=aggregate(r,objects,crop,{design,actual});
    measure(r,objects);tr?.mark('measure');
    residuals(r,design,actual,objects,crop,record);
    group(r,record,objects);tr?.mark('residual');
    for(const m of r.measurements){
      m.status=!m.reliable?'unassessed':m.explained?'explained':
        Math.abs(m.residual)>m.tolerance?'deviation':m.shifts.length?'explained':'within_tolerance';
    }
  }else{
    for(const e of r.exceptions)Object.assign(e,{applicable:false,reason:'not_comparable'});
    for(const side of ['design','actual'])r.capabilities.ocr[side]={status:'off',reason:'not_comparable'};
  }
  const unmatched=side=>comparable?Object.values(coverage[side]).reduce((v,t)=>v+t.unmatched,0):null;
  const count=(xs,s)=>xs.filter(t=>t.status===s).length;
  r.counts={deviationGroups:count(r.groups,'deviation'),reviewGroups:count(r.groups,'review'),
    reviewMembers:count(r.findings,'review'),unmatchedDesign:unmatched('design'),unmatchedActual:unmatched('actual'),
    explained:count(r.findings,'explained'),coverageGaps:coverage.gaps.length};
  r.comparison=!comparable?'not_comparable':coverage.gaps.length?'partial':'comparable';
  r.outcome=!comparable?'unknown':r.counts.deviationGroups?'differences':
    r.counts.reviewMembers||coverage.gaps.length?'review':'no_findings_in_scope';
  r.questions=questions(r);
  return r;
}
