import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
export const hash = data => createHash('sha256').update(data).digest('hex');
export function check(ok,code='TASK'){
  if(!ok) throw Object.assign(new Error(code),{safe:code});
}
function read(file,max){
  const s=fs.lstatSync(file);
  check(s.isFile() && s.size>0 && s.size<=max,'FILE');
  const fd=fs.openSync(file,fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try{
    const t=fs.fstatSync(fd);
    check(t.isFile() && t.ino===s.ino && t.size===s.size,'FILE');
    const b=Buffer.alloc(s.size);
    check(fs.readSync(fd,b)===s.size,'FILE');
    return b;
  }finally{fs.closeSync(fd)}
}
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const keys=(o,list)=>check(o && Object.getPrototypeOf(o)===Object.prototype &&
  Object.keys(o).every(k=>list.split(' ').includes(k)));
const label=v=>typeof v==='string'&&v.trim()&&v.length<=200;
export function task(file,decode){
  const c=parse(read(file,1e6));
  keys(c,'schema design actual scope profile ocr pairs exceptions');
  check(c.schema==='ux-check/task@1');
  for(const [k,values] of Object.entries({scope:['viewport','fullPage'],profile:['default-v1'],ocr:['off']})){
    if(c[k]===undefined)c[k]=values[0];
    check(values.includes(c[k]));
  }
  const root=fs.realpathSync(path.dirname(file)),input={};
  for(const side of ['design','actual']){
    const info=c[side];
    keys(info,'file state theme build scale');
    const f=info.file;
    check(typeof f==='string' && /\.png$/i.test(f) && !/[:\\\x00]/.test(f) && !path.isAbsolute(f)
      && f.split('/').every(v=>v&&v!=='..'),'PATH');
    const src=path.resolve(root,f);
    check(fs.realpathSync(src)===src&&path.relative(root,src).split(path.sep).every(k=>k!=='..'),'PATH');
    const b=read(src,25e6);
    input[side]=decode(b);
    delete info.file;
    for(const [k,v] of Object.entries(info))check(k==='scale'?Number.isFinite(v)&&v>=.01&&v<=100:label(v));
    Object.assign(info,{sha256:hash(b),size:[input[side].width,input[side].height],
      colorProfile:input[side].profile,alpha:input[side].alpha,scaleSource:info.scale?'declared':'unknown'});
  }
  const ids=new Set(),unique=id=>{
    check(typeof id==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(id)&&!ids.has(id));
    ids.add(id);
  };
  const rect=(r,[w,h],pad=0)=>check(Array.isArray(r)&&r.length===4&&r.every(Number.isSafeInteger)
    &&r[0]>=pad&&r[1]>=pad&&r[2]>0&&r[3]>0&&r[0]+r[2]<=w-pad&&r[1]+r[3]<=h-pad);
  const disjoint=(a,b)=>[0,1].some(i=>a[i]+a[i+2]<=b[i]||b[i]+b[i+2]<=a[i]);
  for(const k of ['pairs','exceptions']){
    if(c[k]===undefined)c[k]=[];
    check(Array.isArray(c[k])&&c[k].length<=32);
  }
  c.pairs.forEach((p,i)=>{
    keys(p,'id design actual');unique(p.id);check(p.design||p.actual);
    for(const s of ['design','actual'])if(p[s]!==null){
      rect(p[s],c[s].size);
      for(const q of c.pairs.slice(0,i))if(q[s])check(disjoint(q[s],p[s]));
    }
  });
  c.exceptions.forEach((e,i)=>{
    keys(e,'id pairId state field insetBox reason approved');unique(e.id);
    const p=c.pairs.find(v=>v.id===e.pairId);
    check(p?.design&&p.actual&&e.approved===true&&e.field==='content'&&label(e.reason)
      &&label(e.state)&&e.state===c.design.state&&e.state===c.actual.state);
    for(const s of ['design','actual'])rect(e.insetBox,p[s].slice(2),1);
    for(const q of c.exceptions.slice(0,i))if(q.pairId===e.pairId)check(disjoint(e.insetBox,q.insetBox));
  });
  return {...input,context:c};
}
export function parent(file){
  if(!file)return null;
  const bytes=read(file,32e6),r=parse(bytes);
  check(r.schema==='ux-check/report@1'&&/^[a-f0-9-]{36}$/.test(r.runId)&&r.engineVersion&&
    r.inputs?.design?.sha256&&r.inputs?.actual?.sha256&&r.policy?.version&&r.capabilities&&
    ['partial','comparable','not_comparable'].includes(r.comparison)&&
    ['findings','measurements','candidates','matches','groups','evidence'].every(k=>Array.isArray(r[k]))&&
    r.findings.every(f=>typeof f.stableKey==='string'&&typeof f.id==='string'&&Array.isArray(f.measurementIds)
      && f.measurementIds.every(id=>r.measurements.some(m=>m.id===id))),'PARENT');
  return {...r,digest:hash(bytes)};
}
