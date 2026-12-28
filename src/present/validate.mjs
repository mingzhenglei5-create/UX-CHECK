import {requireThat as check} from '../review/read.mjs'

function keys(value,names){
  check(value && typeof value==='object' && !Array.isArray(value))
  check(Object.keys(value).length===names.length && names.every(k=>Object.hasOwn(value,k)))
}
function same(ids,expected){
  const set=new Set(expected)
  check(Array.isArray(ids)&&ids.length===set.size&&ids.every(id=>set.delete(id)))
}
function prose(s){
  check(typeof s==='string'&&s.trim()&&s.length<=700&&!/[<>&`/\\\x00-\x1f\u202a-\u202e\u2066-\u2069]|[a-z]+:|www\.|\b\w+\.[a-z]{2,}\b/i.test(s))
}
function rect(b,[w,h]){
  check(Array.isArray(b)&&b.length===4&&b.every(Number.isSafeInteger))
  check(b[0]>=0&&b[1]>=0&&b[2]>0&&b[3]>0&&b[0]+b[2]<=w&&b[1]+b[3]<=h)
}
const inside=(b,a)=>[0,1].every(i=>b[i]>=a[i]&&b[i]+b[i+2]<=a[i]+a[i+2])
const intersects=(b,a)=>[0,1].every(i=>b[i]<a[i]+a[i+2]&&a[i]<b[i]+b[i+2])
export function safeRaw(r){
  const number=n=>Number.isSafeInteger(n)&&n>=0&&n<=4e7
  const tuple=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(number)
  check(typeof r.inputs.scope==='string'&&/^[a-z_-]+$/i.test(r.inputs.scope))
  check(!r.coverage.common||tuple(r.coverage.common,4))
  for(const k of ['unmatchedDesign','unmatchedActual','deviationGroups','reviewGroups','reviewMembers','coverageGaps'])check(number(r.counts[k])||(k.startsWith('unmatched')&&r.counts[k]===null))
  for(const k of ['design','actual']){
    const size=r.inputs[k].size
    check(tuple(size,2)&&size[0]*size[1]<=4e7)
    for(const e of r.evidence)rect(e[k],size)
  }
  const ids=new Set()
  for(const e of r.evidence){
    check(typeof e.id==='string'&&/^proof-\d{1,6}$/.test(e.id)&&!ids.has(e.id))
    ids.add(e.id)
    if(e.compared)check(tuple(e.compared,2)&&number(e.raw)&&number(e.filtered))
  }
  for(const q of [...r.findings,...r.questions??[]])check(q.evidenceIds.every(k=>ids.has(k)))
  check(r.overview.every(id=>ids.has(id)))
}
export function skeleton(p,planDigest){
  return {schema:'ux-check/observations@1',runId:p.runId,sourceDigest:p.sourceDigest,planDigest,
    mode:'machine',seenEvidenceIds:[],unreadEvidenceIds:p.proofs.map(e=>e.id),
    limitations:['未进行模型读图，请逐项核实原证据。'],cards:[],unassignedTaskIds:p.tasks.map(t=>t.taskId)}
}
export function validate(o,p,digest){
  const model=skeleton(p,digest)
  keys(o,Object.keys(model))
  for(const k of ['schema','runId','sourceDigest','planDigest'])check(o[k]===model[k])
  check(Array.isArray(o.cards)&&o.cards.length<=100&&Array.isArray(o.unassignedTaskIds))
  check(Array.isArray(o.limitations)&&o.limitations.length>0&&o.limitations.length<=50)
  o.limitations.forEach(prose)
  check(Array.isArray(o.seenEvidenceIds)&&Array.isArray(o.unreadEvidenceIds))
  same([...o.seenEvidenceIds,...o.unreadEvidenceIds],model.unreadEvidenceIds)
  const seen=new Set(o.seenEvidenceIds),all=new Map(p.proofs.map(e=>[e.id,e]))
  check(['agent','machine','partial'].includes(o.mode))
  if(o.mode==='machine')check(!seen.size&&!o.cards.length)
  else check(seen.size>0&&(o.mode!=='agent'||!o.unreadEvidenceIds.length))
  if(p.comparison==='not_comparable')check(!o.cards.length)
  const tasks=new Map(p.tasks.map(t=>[t.taskId,t])),used=new Set(),assigned=[]
  const words=['region','component','observation','impact','question','basis','remaining']
  for(const c of o.cards){
    keys(c,[...words,'id','kind','design','actual','context','taskIds','memberIds','evidenceIds','measure'])
    words.forEach(k=>prose(c[k]))
    check(typeof c.id==='string'&&/^obs-[1-9]\d{0,3}$/.test(c.id)&&!used.has(c.id))
    used.add(c.id)
    check(p.overview.includes(c.context)&&seen.has(c.context))
    const context=all.get(c.context)
    check(context.design.every((n,i)=>n===context.actual[i])&&context.files.diff)
    check(p.common&&inside(c.design,p.common)&&inside(c.actual,p.common))
    for(const k of ['design','actual']){
      rect(c[k],[4e7,4e7])
      check(inside(c[k],context[k]))
    }
    check([null,'x','y','width','height'].includes(c.measure))
    if(c.measure)check(p.common&&inside(c.design,p.common)&&inside(c.actual,p.common))
    check(Array.isArray(c.taskIds)&&c.kind===(c.taskIds.length?'linked':'independent'))
    const rows=c.taskIds.map(id=>tasks.get(id))
    check(rows.every(t=>t&&!t.blockers.length&&!t.gapIds.length))
    assigned.push(...c.taskIds)
    same(c.memberIds,rows.flatMap(t=>t.memberIds))
    same(c.evidenceIds,[c.context,...rows.flatMap(t=>t.evidenceIds)])
    check(c.evidenceIds.every(id=>seen.has(id)))
    for(const t of rows)check(t.evidenceIds.some(id=>['design','actual'].some(k=>intersects(c[k],all.get(id)[k]))))
  }
  same([...assigned,...o.unassignedTaskIds],model.unassignedTaskIds)
  return o
}
