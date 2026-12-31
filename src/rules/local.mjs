import {object,check,hash,plain,bound} from '../batch/limits.mjs'
import {compare} from './brief.mjs'
const names={width:'宽度',height:'高度',top:'上边距',left:'左边距',fontSize:'字号',lineHeight:'行高',letterSpacing:'字距',radius:'圆角'}
const digest=v=>hash(JSON.stringify(v))
const name=x=>plain(x)&&x.length<=100
export function validate(doc,scope,image,png){
 object(scope,'schema request page state theme locale version digest screenshot width height scale selected mappings')
 check(scope.schema==='ux-check/local-scope@1'&&[scope.request,scope.page,scope.state,scope.theme,scope.locale,scope.version].every(name))
 check(doc.digest===scope.digest&&hash(png)===scope.screenshot,'BINDING')
 const {width,height,scale,selected,mappings}=scope
 check([width,height].every(n=>Number.isSafeInteger(n)&&n>0)&&Number.isFinite(scale)&&scale>0&&width*scale===image.width&&height*scale===image.height,'SCALE')
 check(Array.isArray(selected)&&selected.length<=200&&new Set(selected).size===selected.length&&selected.every(k=>doc.rules.some(r=>r.key===k)),'SCOPE')
 check(Array.isArray(mappings));bound(mappings.length,100)
 for(const m of mappings){
  object(m,'component instance box basis')
  check([m.component,m.instance,m.basis].every(name)&&Array.isArray(m.box)&&m.box.length===4&&m.box.every(Number.isSafeInteger))
  const [x,y,w,h]=m.box
  check(x>=0&&y>=0&&w>0&&h>0&&x+w<=image.width&&y+h<=image.height)
 }
}
// Only a complete, isolated, opaque rectangle is measurable from a single bitmap.
function solid(image,[x,y,w,h]){
 const {data,width,height}=image
 if(!x||!y||x+w>=width||y+h>=height)return false
 const pixel=(a,b)=>data.readUInt32BE(4*(a+b*width))
 const color=pixel(x,y)
 if((color&255)!==255)return false
 for(let j=y-1;j<=y+h;j++)for(let i=x-1;i<=x+w;i++){
  const inside=i>=x&&i<x+w&&j>=y&&j<y+h
  if((pixel(i,j)===color)!==inside)return false
 }
 return true
}
export function assess(doc,scope,image){
 const within=r=>!r.bounds||r.bounds[0]<=scope.width&&scope.width<=r.bounds[1]
 let pixels=0
 return doc.rules.map(r=>{
  const result={...r,actual:null,box:null}
  const end=(status,reason)=>({...result,status,reason})
  if(!image||!scope)return end('未执行','缺开发截图或已核定的页面、状态、单位与组件映射')
  if(r.unit==='image-px'&&scope.scale!==1)return end('未知','请明确使用 CSS px，或提供等倍率证据')
  if(!scope.selected.includes(r.key))return end('未执行','条款未选或未核实作用域')
  if(!within(r))return end('不适用','不在声明的视口范围')
  if(r.strength==='uncertain'||doc.gaps.some(g=>g.quote.includes(r.component)||/例外|除外|豁免/.test(g.quote)))return end('未知','需核实措辞或例外')
  if(doc.rules.some(t=>t!==r&&t.component===r.component&&t.property===r.property&&t.strength==='required'&&within(t)))return end('未知','同一属性有重叠条款')
  if(!['width','height','left','top'].includes(r.property))return end('未知','截图不足以判定此样式')
  const matches=scope.mappings.filter(m=>m.component===r.component)
  if(matches.length!==1)return end('未知','需唯一的组件实例')
  const {box,instance}=matches[0]
  const [x,y,w,h]=box
  pixels+=(w+2)*(h+2)
  if(pixels>120e6)return end('未执行','超出检视预算')
  if(!solid(image,box))return end('未知','边界不完整或不是独立实色矩形')
  const scale=r.unit==='css-px'?scope.scale:1
  result.actual=({width:w,height:h,left:x,top:y})[r.property]/scale
  result.box=box;result.instance=instance
  const ok=compare(r,result.actual)
  if(r.strength==='advisory')return end('未知',ok?'建议范围内，仅参考':'超出建议，仅参考')
  return end(ok?'符合':'违反',ok?'范围内':'超出明确要求，待核')
 })
}
export function page(doc,scope,image,png){
 if(scope)validate(doc,scope,image,png)
 const evidence=png?hash(png):null
 const source=digest([doc.digest,scope,evidence])
 const results=assess(doc,scope,image)
 const entries=[...results,...doc.gaps.map(g=>({...g,status:'未知',actual:null}))]
 if(!entries.length)entries.push({status:'未执行',reason:'未识别到条款'})
 const issues=entries.map((r,i)=>{
  const id=digest([source,r.source,i]),location=[r.heading,r.source].filter(Boolean).join(' · ')
  const state=r.status==='违反'?'待核':['符合','不适用'].includes(r.status)?'机器说明':'需补信息'
  return {id,instanceId:id,component:r.component||'未解析条款',property:names[r.property]||'正文',state,region:r.status,
   source:doc.digest,basis:location,summary:r.reason+(r.actual==null?'':' · 实际 '+r.actual+' '+r.unit),
   action:r.quote,targets:[id],taskIds:[],memberIds:[],actual:r.box,tolerance:r.tolerance,
   evidenceIds:r.box?[evidence]:[],result:{section:location,box:r.box}}
 })
 const gaps=issues.filter(x=>x.state==='需补信息').length
 const row={name:scope?[scope.page,scope.state,scope.width+' × '+scope.height].join(' · '):'规范候选',runtime:true,local:true,
  source,plan:digest(scope),run:source,registered:!!scope,dual:true,issues,links:{raw:'results.json'},proofs:[],unread:[],
  coverage:{seen:0,unread:0,unassigned:0,gaps},limits:['仅核对授权截图几何，不是网页实测'],previous:0,
  image:png?'actual.png':null,size:image?[image.width,image.height]:null,dpr:1,note:scope?'离线几何检视，非网页采集':'未测量，需补充适用范围与可核的截图映射'}
 return {row,report:{schema:'ux-check/local-results@1',doc,scope,evidence,source,results}}
}
