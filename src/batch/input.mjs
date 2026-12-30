import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {cap,bound,check,hash,json,root,save,snapshot,component,object,local} from './limits.mjs'
import {enumerate} from './zip.mjs'

const roles={'设计稿':'design','开发截图':'actual'}
const sides=['design','actual']
const loose=k=>k.toUpperCase().toLowerCase().normalize('NFC').replace(/^0+(?=\d+$)/,'')
const id=s=>check(typeof s==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(s),'ID')
const key=s=>{
 const k=component(s)
 check(k.length<=200&&!/[?@#=&]|(?:token|password|bearer)\b/i.test(k),'LABEL')
 return k
}
function meta(v={}){
 object(v,'viewport scale state theme build revision capturedAt')
 for(const [k,x] of Object.entries(v)){
  if(k==='scale')check(Number.isFinite(x)&&x>=.01&&x<=100,'META')
  else if(k==='viewport')check(Array.isArray(x)&&x.length===2&&x.every(n=>Number.isInteger(n)&&n>0&&n<=100000),'META')
  else key(x)
 }
 return v
}
function context(v,scope){
 return Object.fromEntries('scope viewport scale state theme build revision capturedAt'.split(' ').map(k=>{
  const value=k==='scope'?scope:v[k]
  return [k,value===undefined?{status:'unknown'}:{status:'declared',value}]
 }))
}
function configure(row,j={}){
 check(j.scope===undefined||['viewport','fullPage'].includes(j.scope),'META')
 row.context={}
 row.task={schema:'ux-check/task@1',scope:j.scope}
 const a=meta(j.designMeta),b=meta(j.actualMeta)
 for(const side of sides){
  const v=side==='design'?a:b
  row.context[side]=context(v,j.scope)
  row.task[side]={file:side+'.png',...Object.fromEntries(Object.entries(v).filter(([k])=>['scale','state','theme','build'].includes(k)))}
 }
 row.comparabilityNotes=['unknown-context']
 for(const k of ['viewport','revision','build','state','theme','scale']){
  if(k in a&&k in b&&JSON.stringify(a[k])!==JSON.stringify(b[k])){
   row.comparabilityNotes.push(k)
   if(['viewport','revision','build'].includes(k))row.outerBlock=true
  }
 }
}
function pair(inputs,jobs){
 const clusters=new Map(),byId=new Map(inputs.map(x=>[x.id,x]))
 function assign(x,k,role,basis,j){
  const alias=loose(k)
  if(!clusters.has(alias))clusters.set(alias,{pageKey:k,members:new Set(),jobs:new Set()})
  const c=clusters.get(alias)
  if(c.pageKey!==k||x.pageKey!==null||x.physicalConflict)c.conflict=true
  if(j)c.jobs.add(j)
  if(x.pageKey!==null){
   clusters.get(loose(x.pageKey)).conflict=true
  }else Object.assign(x,{role,pageKey:k,label:k,basis})
  c.members.add(x)
 }
 const ids=new Set()
 for(const j of jobs){
  object(j,'id label design actual basis scope designMeta actualMeta')
  id(j.id);check(!ids.has(j.id)&&j.basis==='explicit','JOB');ids.add(j.id)
  const k=key(j.label)
  for(const side of sides){
   id(j[side]);check(byId.has(j[side]),'ID')
   assign(byId.get(j[side]),k,side,'explicit',j)
  }
 }
 for(const x of inputs){
  if(x.pageKey!==null||!x.candidate||x.skip)continue
  const match=x.role?/^(.+)\.png$/i.exec(x.name):/^(.+)_(设计|开发)\.png$/i.exec(x.name)
  try{
   check(match,'NAME')
   assign(x,key(match[1]),x.role??(match[2]==='设计'?'design':'actual'),x.role?'group':'filename')
  }catch{x.status='unassigned';x.reason='NAME'}
 }
 const rows=[]
 for(const c of [...clusters.values()].sort((a,b)=>a.pageKey<b.pageKey?-1:1)){
  const xs=[...c.members],d=xs.filter(x=>x.role==='design'),a=xs.filter(x=>x.role==='actual')
  const row={jobId:String(rows.length+1).padStart(4,'0'),inputIds:xs.map(x=>x.inputId),pageKey:c.pageKey,basis:xs[0].basis,
   designId:null,actualId:null,pair:'unpaired',reason:null,comparabilityNotes:[]}
  rows.push(row)
  if(c.conflict||c.jobs.size>1||a.length>1||d.length>1)row.reason='CONFLICT'
  else if(xs.some(x=>x.reason)){row.pair='failed';row.reason=xs.find(x=>x.reason).reason}
  else if(!d.length||!a.length)row.reason=d.length?'NEED_ACTUAL':'NEED_DESIGN'
  else{
   row.designId=d[0].inputId;row.actualId=a[0].inputId
   try{configure(row,[...c.jobs][0]);row.pair='ready'}
   catch{row.reason='META';row.pair='failed';delete row.task}
  }
  for(const x of xs){x.status=row.pair;x.reason??=row.reason}
 }
 bound(rows.filter(r=>r.pair==='ready').length,cap.jobs)
 return rows
}
export async function inventory(opt,dir){
 const zip=!!opt.zip,sourceId=randomUUID(),file=path.resolve(opt.zip||opt.manifest)
 const source={sourceId,kind:zip?'zip':'png-list',acquisition:opt.acquisition??'local',status:'checked'}
 check(['local','fixture','attachment'].includes(source.acquisition))
 let body
 try{body=snapshot(file,zip?cap.archive:cap.manifest)}catch(e){check(false,e.reason||'UNAVAILABLE')}
 if(source.acquisition==='attachment'&&zip||opt.digest||opt.length)
  check(opt.digest===hash(body)&&String(body.length)===opt.length,'UNAVAILABLE')
 const inputs=[],jobs=[],roots=new Set()
 let pixels=0,count=0,total=0
 local('pngjs')
 const {decode}=await import('../io/png.mjs')
 function add(raw){
  const entryId=String(inputs.length+1)
  const x={inputId:sourceId+'-'+entryId,sourceId,entryId,role:null,pageKey:null,label:null,basis:null,status:'unassigned',reason:null,...raw}
  inputs.push(x)
  return x
 }
 function image(x,b){
  x.candidate=true;bound(++count,cap.images)
  if(!b){x.reason??='FILE';return}
  bound(total+=b.length,cap.total)
  x.digest=hash(b)
  if(b.length<33||b.subarray(0,16).toString('hex')!=='89504e470d0a1a0a0000000d49484452'){x.reason='PNG';return}
  const w=b.readUInt32BE(16),h=b.readUInt32BE(20)
  if(!w||!h||w>100000||h>100000||w*h>40e6){x.reason='PNG';return}
  bound(pixels+=w*h,cap.pixels,'PIXELS')
  try{decode(b)}catch{x.reason='PNG';return}
  const blobRef='b'+x.entryId
  save(dir+'/'+blobRef,b)
  Object.assign(x,{blobRef,sha256:x.digest,byteLength:b.length,widthPx:w,heightPx:h})
 }
 if(zip){
  source.sourceDigest=hash(body)
  await enumerate(body,(name,b,folder,raw,info)=>{
   const parts=name.replace(/\/$/,'').split('/'),last=parts.at(-1)
   const x=add({raw,info,name:last,folder})
   if(parts.some(s=>s==='__MACOSX'||s==='.DS_Store'||s.startsWith('._'))){
    x.status='ignored';return
   }
   const i=parts.findIndex(s=>Object.hasOwn(roles,s))
   if(i>=0&&i<=1)roots.add(parts.slice(0,i).join('/'))
   if(folder){x.status='directory';return}
   if(!/\.png$/i.test(last)){x.reason='FORMAT';return}
   image(x,b)
   if(i<0||i>1||parts.length!==i+2){x.skip=true;x.reason='STRUCTURE'}
   else x.role=roles[parts[i]]
  })
  if(roots.size>1)for(const x of inputs)if(x.candidate){x.skip=true;x.reason='STRUCTURE'}
 }else{
  const m=json(body),base=root(path.dirname(file)),seen=new Set(),paths=new Map()
  object(m,'schema inputs jobs')
  check(m.schema==='ux-check/batch@1'&&Array.isArray(m.inputs)&&Array.isArray(m.jobs??[]),'MANIFEST')
  bound(m.inputs.length,cap.entries);bound((m.jobs??[]).length,cap.jobs)
  jobs.push(...m.jobs??[])
  for(const item of m.inputs){
   object(item,'id file basename');id(item.id);check(!seen.has(item.id),'ID');seen.add(item.id)
   check(typeof item.file==='string');bound(Buffer.byteLength(item.file),cap.name)
   const parts=item.file.split('/');parts.forEach(component)
   check(!/^(?:https?|file|data|ftp):/i.test(item.file),'PATH')
   const name=item.basename??parts.at(-1)
   component(name);bound(Buffer.byteLength(name),cap.name)
   const x=add({...item,name}),f=base+'/'+item.file
   if(!/\.png$/i.test(name)||!/\.png$/i.test(item.file)){x.reason='FORMAT';continue}
   let data
   try{
    for(let i=1;i<parts.length;i++)root(base+'/'+parts.slice(0,i).join('/'))
    const s=fs.lstatSync(f)
    check(fs.realpathSync(f)===f&&s.isFile()&&s.nlink===1,'PATH')
    const k=s.dev+':'+s.ino
    if(paths.has(k))paths.get(k).physicalConflict=x.physicalConflict=true
    paths.set(k,x);data=snapshot(f,cap.member)
   }catch(e){if(['PATH','ROOT'].includes(e.reason))throw e;x.reason='FILE'}
   image(x,data)
  }
  source.sourceDigest=hash(JSON.stringify([hash(body),inputs.map(x=>[x.id,x.digest??null])]))
  source.mapping=jobs
 }
 const rows=pair(inputs,jobs)
 if(inputs.some(x=>x.reason))source.status='partial'
 return {source,inputs,rows}
}
