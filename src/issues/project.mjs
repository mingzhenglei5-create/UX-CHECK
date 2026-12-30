import {hash} from '../io/task.mjs'
const props={x:'水平位置',y:'垂直位置',width:'宽度',height:'高度',fill:'填色',pixels:'局部变化',block:'区域匹配',text:'文字匹配',line:'线条匹配'}
const unique=a=>[...new Set(a)]
const status={fix:'已确认问题',request:'需补信息',exception:'已有例外'}
export function project(r,p,s,o,name='当前页面',prefix='',blocked=false){
 const {design,actual}=r.inputs
 const proofs=p.proofs
 const context=proofs.find(t=>p.overview.includes(t.id))
 const registered=!blocked&&r.comparison==='comparable'&&!!context&&context.design.every((n,i)=>n===context.actual[i])&&design.scale===actual.scale
 const tasks=new Map(p.tasks.map(t=>[t.taskId,t]))
 const members=new Map(p.members.map(m=>[m.primaryTaskId,m]))
 const issues=[]
 function add(c,t,record){
  const taskIds=c?.taskIds||[t.taskId]
  const m=members.get(t?.taskId),v=record?.values?.[0]?.value
  const evidenceIds=c?.evidenceIds||t.evidenceIds
  const proof=proofs.find(e=>evidenceIds.includes(e.id))
  function rect(side){
   return c?.[side]||v?.[side==='actual'?'actualBox':'design']||m?.region.find(a=>a.side===side)?.box||proof?.[side]||null
  }
  const left=rect('design'),right=rect('actual'),b=left||right
  const region=c?.region||(!b?'位置待核':(b[1]<design.size[1]/3?'上部':b[1]<design.size[1]*2/3?'中部':'下部')+(b[0]<design.size[0]/2?'左侧':'右侧'))
  const property=c?(props[c.measure]||'视觉表现'):t.kind==='coverage'?'覆盖范围':props[v?.property||m?.kind]||(v?.property?.startsWith('gap')?'间距':'属性待核')
  const component=c?.component||(!m?'范围待补':'组件待识别')
  const id=c?.id||record.id
  const records=c?s.records.filter(a=>taskIds.includes(a.taskId)):[record]
  const need=blocked||!registered||taskIds.some(k=>tasks.get(k).blockers.length||['coverage','supplement'].includes(tasks.get(k).kind))
  const state=need?'需补信息':records.length&&records.every(a=>a.decision==='fix')?'已确认问题':records.some(a=>a.decision==='request')?'需补信息':!c&&t.kind==='explained'?'机器说明':status[record?.decision]||'待核'
  const summary=c?.observation||(!registered?'两侧环境或范围未对齐':t.kind==='coverage'?'部分范围未检视':v?.reliable?
   '设计 '+v.expected+' → 实现 '+v.actual+' '+v.unit:t.kind==='residual'?'此处画面不同，原因待核':t.kind==='identity'?'两侧是否为同一组件待核':t.kind==='explained'?'关联变化已有机器说明':'尚无可靠的属性测量')
  issues.push({instanceId:hash(JSON.stringify([p.sourceDigest,p.runId,p.inputFingerprint,id])),lineageKey:null,id,componentRef:null,component,property,region,state,summary,
   source:c?'助手观察':'机器',kind:c?.kind||t.kind,taskIds,memberIds:c?.memberIds||t.memberIds,targets:records.map(a=>a.id),evidenceIds,
   design:left,actual:right,context:c?.context||context?.id,impact:c?.impact,action:c?.question||t.requestedInput,basis:c?.basis||t.basis,remaining:c?.remaining,
   expected:v?.expected??null,value:v?.actual??null,unit:v?.unit??null,tolerance:v?.tolerance??null,anchor:null})
 }
 for(const c of o.cards)add(c)
 const loose=new Set(o.unassignedTaskIds)
 for(const rec of s.records)if(loose.has(rec.taskId))add(null,tasks.get(rec.taskId),rec)
 function pos(a,i){return (a.design||a.actual)?.[i]??Infinity}
 issues.sort((a,b)=>pos(a,1)-pos(b,1)||pos(a,0)-pos(b,0)||a.id.localeCompare(b.id))
 const coverage={schema:'ux-check/coverage@1',planned:proofs.length,seen:o.seenEvidenceIds.length,unread:o.unreadEvidenceIds.length,missing:p.missing.length,
  tasks:tasks.size,unassigned:loose.size,gaps:p.gaps.length,comparison:p.comparison,limitations:o.limitations}
 return {schema:'ux-check/issues@1',name,prefix,dual:true,issues,proofs,overview:p.overview,registered,coverage,mode:o.mode,limits:o.limitations,unread:o.unreadEvidenceIds,
  cards:o.cards,tasks:p.tasks.filter(t=>loose.has(t.taskId)).map(({taskId,question,evidenceIds})=>({taskId,question,evidenceIds})),
  run:p.runId,source:p.sourceDigest,plan:o.planDigest,environment:p.inputFingerprint,inputs:r.inputs,at:r.at,previous:s.events.length,
  links:{raw:prefix+'report.html',tasks:prefix+'tasks.html',review:prefix?prefix+'index.html':null}}
}
