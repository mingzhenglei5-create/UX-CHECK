import {hash} from '../io/task.mjs'
import {requireThat as check} from './read.mjs'
const unique=a=>[...new Set(a)]
const same=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(k=>b.includes(k))
const kinds={strong:'强报核对',identity:'身份',property:'独立属性',residual:'残差',supplement:'补证',coverage:'覆盖',explained:'机器说明'}
function index(list,key='id'){
  const m=new Map(list.map(t=>[t[key],t]))
  check(m.size===list.length&&[...m.keys()].every(k=>typeof k==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(k)))
  return m
}
export function plan({r,digest},proofs){
  const table=index(proofs),objects=index(r.candidates),values=index(r.measurements)
  const group=index(r.groups),questions=r.questions??[]
  index(questions,'questionId')
  const derive=(name,i)=>name+'-'+hash(digest+':'+name+':'+i).slice(0,20)
  const ids=r.findings.map((f,i)=>{
    if(f.id!=null)return f.id
    const g=group.get(f.groupId)
    check(g?.memberIds.length===1&&g.memberIds[0]==null&&!(r.questions??[]).some(q=>q.memberIds.includes(null)))
    const id=derive('member',i+':'+f.kind)
    group.set(g.id,{...g,memberIds:[id]})
    return id
  })
  check(ids.length===unique(ids).length)
  let expansion=0
  const byId=index(r.findings.map((f,i)=>({...f,id:ids[i]})))
  check(same([...group.values()].flatMap(g=>g.memberIds),ids))
  for(const q of questions){
    expansion+=q.memberIds.length*q.memberIds.length
    check(expansion<=100000)
    check(q.memberIds.every(id=>byId.has(id))&&q.remainingIds.every(id=>q.memberIds.includes(id)))
    check(q.evidenceIds.every(k=>table.has(k)))
  }
  for(const m of r.measurements)check(m.evidenceIds.every(k=>table.has(k)))
  for(const f of [...r.groups,...r.matches])check(f.evidenceIds.every(k=>table.has(k)))
  const pairs=index(r.matches)
  for(const t of r.matches)check(objects.get(t.design)?.side==='design'&&objects.get(t.actual)?.side==='actual')
  for(const m of r.measurements)check(pairs.has(m.matchId)&&(!m.neighborId||pairs.has(m.neighborId)))
  for(const k of r.overview)check(table.has(k))
  const tasks=[],members=[],gaps=[]
  function create(kind,id,evidenceIds,basis,requestedInput,children,blocked=false){
    const taskId='task-'+tasks.length
    const blockers=evidenceIds.filter(k=>{check(table.has(k));return table.get(k).missing.length})
    if(!evidenceIds.length)blockers.push('no-proof')
    const actions=['unsure','request','split']
    if(!blocked&&!blockers.length&&kind!=='explained'){
      actions.push('fix')
      if(kind==='identity')actions.push('identity_yes','identity_no')
    }
    const task={taskId,kind,question:kinds[kind]+' · '+basis,
      memberIds:kind==='coverage'?[]:[id],gapIds:kind==='coverage'?[id]:[],evidenceIds,
      basis,requestedInput,answerEffects:actions.map(decision=>({decision,selectable:children,
        remaining:'未选项保留；只记录本次选择，不改变机器状态'})),
      remainingIds:children,blockers}
    tasks.push(task)
    return task
  }
  for(const [memberId,f] of byId){
    check(['deviation','review','unassessed','explained'].includes(f.status))
    check(group.get(f.groupId)?.memberIds.includes(memberId)&&group.get(f.groupId).status===f.status)
    check([f.reason,f.nextAction,f.kind].every(v=>typeof v==='string'&&v.length<=2048))
    check(f.measurementIds.length<=128&&f.evidenceIds.length<=128&&(f.targetIds??[]).length<=128)
    expansion+=group.get(f.groupId).memberIds.length
    check(expansion<=100000)
    const targets=(f.targetIds??[]).map(k=>{check(objects.has(k));return objects.get(k)})
    const measurements=f.measurementIds.map(k=>{check(values.has(k));return values.get(k)})
    const evidenceIds=unique([...f.evidenceIds,...measurements.flatMap(m=>m.evidenceIds)])
    const related=questions.filter(t=>t.memberIds.includes(memberId))
    const kind=f.status==='deviation'?'strong':f.status==='unassessed'?'supplement':
      f.status==='explained'?'explained':f.kind==='pixels'?'residual':
      measurements.length?'property':['line','text','block','pair'].includes(f.kind)?'identity':'property'
    check(evidenceIds.every(k=>table.has(k)))
    const checks=measurements.map((m,i)=>({id:derive('value',memberId+':'+i+':'+m.property),value:m}))
    check(evidenceIds.length<=256)
    const task=create(kind,memberId,evidenceIds,f.reason,f.nextAction,
      checks.length>1?checks.map(t=>t.id):[memberId],kind==='supplement'||measurements.some(m=>!m.reliable))
    if(f.kind==='content'&&f.status==='explained'&&!task.blockers.length&&r.exceptions.some(e=>
        e.approved===true&&e.applicable&&e.hits&&f.stableKey==='exception:'+e.id))
      task.answerEffects.push({decision:'exception',selectable:[memberId],remaining:'仅确认已有内容例外，不作用于结构'})
    members.push({memberId,sourceId:memberId,sourceStatus:f.status,kind:f.kind,stableKey:f.stableKey,
      region:targets.length?targets.map(t=>({id:t.id,side:t.side,box:t.box,local:t.local,parent:t.parent})):evidenceIds.map(k=>({id:k,design:table.get(k).design,actual:table.get(k).actual})),
      property:measurements.length?measurements.map(m=>m.property):[f.kind],checks,
      evidenceIds,primaryTaskId:task.taskId,groupId:f.groupId,questionIds:related.map(q=>q.questionId),relatedTaskIds:[]})
  }
  const taskMap=new Map(members.map(m=>[m.memberId,m.primaryTaskId]))
  for(const m of members){
    const ids=unique([...group.get(m.groupId).memberIds,...questions.filter(t=>m.questionIds.includes(t.questionId)).flatMap(t=>t.memberIds)])
    m.relatedTaskIds=ids.filter(k=>k!==m.memberId).map(k=>taskMap.get(k))
  }
  for(const [i,g] of r.coverage.gaps.entries()){
    const gapId=derive('gap',i)
    const task=create('coverage',gapId,r.overview??[],g.reason,g.next??'补同范围双图',[gapId],true)
    gaps.push({gapId,sourceIndex:i,detail:g,primaryTaskId:task.taskId,evidenceIds:task.evidenceIds})
  }
  check(same(tasks.flatMap(t=>t.memberIds),ids)&&same(tasks.flatMap(t=>t.gapIds),gaps.map(t=>t.gapId)))
  const children=tasks.flatMap(t=>t.remainingIds)
  check(unique(children).length===children.length)
  tasks.sort((a,b)=>Number(b.kind==='strong')-Number(a.kind==='strong'))
  return {schema:'ux-check/review-plan@1',runId:r.runId,sourceDigest:digest,
    inputFingerprint:hash(JSON.stringify(r.inputs)),policyFingerprint:hash(JSON.stringify([r.engineVersion,r.strategy,r.policy])),
    scope:r.inputs.scope,candidates:r.candidates,matches:r.matches,overview:r.overview,common:r.coverage.common,comparison:r.comparison,outcome:r.outcome,counts:r.counts,
    members,gaps,tasks,questions,groups:[...group.values()],proofs,unmapped:[],truncated:[],
    measurementLedger:r.measurements,missing:proofs.filter(t=>t.missing.length).map(t=>t.id),retest:r.retest}
}
