import {requireThat as check} from './read.mjs'
const keys='eventId actorAlias taskId decision affectedIds remainingIds reason evidenceIds at supersedes'.split(' ')
const shape=(o,fields)=>check(Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k)))
const distinct=a=>Array.isArray(a)&&a.length===new Set(a).size
const alias=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s)

export function blank(p){
  return {schema:'ux-check/review-events@1',sourceDigest:p.sourceDigest,planVersion:p.schema,events:[]}
}
export function replay(p,input){
  const template=blank(p),tasks=new Map(p.tasks.map(t=>[t.taskId,t]))
  shape(input,Object.keys(template))
  for(const k of ['schema','sourceDigest','planVersion'])check(input[k]===template[k])
  const events=input.events,seen=new Set(),last=new Map()
  check(Array.isArray(events)&&events.length<=4000)
  for(const [i,e] of events.entries()){
    shape(e,keys)
    check(alias(e.eventId)&&alias(e.actorAlias)&&!seen.has(e.eventId))
    check(typeof e.reason==='string'&&e.reason.trim()&&e.reason.length<=1024)
    check(new Date(e.at).toISOString()===e.at&&(!i||events[i-1].at<=e.at))
    const t=tasks.get(e.taskId),ids=e.affectedIds,rest=e.remainingIds
    check(t&&distinct(ids)&&ids.length&&distinct(rest)&&distinct([...ids,...rest])&&
      ids.length+rest.length===t.remainingIds.length&&[...ids,...rest].every(k=>t.remainingIds.includes(k)))
    check(distinct(e.evidenceIds)&&e.evidenceIds.every(k=>t.evidenceIds.includes(k)))
    if(e.decision!=='revoke'){
      const effect=t.answerEffects.find(a=>a.decision===e.decision)
      check(effect&&ids.every(k=>effect.selectable.includes(k)))
      if(!['unsure','request','split'].includes(e.decision))
        check(!t.blockers.length&&e.evidenceIds.length&&t.evidenceIds.every(k=>e.evidenceIds.includes(k)))
    }
    for(const k of ids){
      const prev=last.get(k)
      check(e.supersedes===(prev?.eventId??null))
      if(e.decision==='revoke')check(prev&&prev.decision!=='revoke')
      last.set(k,e)
    }
    seen.add(e.eventId)
  }
  const fixes=[],pending=[],coverage=[],records=[]
  for(const t of p.tasks){
    const m=p.members.find(m=>m.primaryTaskId===t.taskId),gap=p.gaps.find(g=>g.primaryTaskId===t.taskId)
    for(const id of t.remainingIds){
      const e=last.get(id),decision=e?.decision??'unanswered'
      const row={taskId:t.taskId,id,sourceId:m?.memberId??gap.gapId,machine:m?.sourceStatus??'coverage',
        region:m?.region??gap.detail,values:m?.checks.filter(v=>v.id===id||t.remainingIds.length===1),
        basis:t.basis,evidenceIds:t.evidenceIds,blockers:t.blockers,next:t.requestedInput,decision,eventId:e?.eventId??null}
      records.push(row)
      if(gap)coverage.push(row)
      if(decision==='fix')fixes.push(row)
      else if(row.machine!=='explained'||['request','split','unsure'].includes(decision))pending.push(row)
    }
  }
  check(distinct(records.map(a=>a.id))&&coverage.length===p.gaps.length)
  return {...input,records,fixes,pending,coverage}
}
