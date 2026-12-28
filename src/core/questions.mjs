// A tie can be clarified together; disposition of the unchosen side is separate.
export function questions(r){
  const covered=new Set(),result=[],nodes=new Map(r.candidates.map(c=>[c.id,c]))
  const reviews=r.findings.filter(f=>f.status==='review')
  const byCandidate=new Map(reviews.filter(f=>f.targetIds?.length===1).map(f=>[f.targetIds[0],f]))
  for(const f of reviews){
    if(covered.has(f.id))continue
    const t=nodes.get(f.targetIds?.[0])
    if(t?.reason!=='ambiguous'||t.margin===null||t.margin>=r.policy.matching.minMargin)continue
    const options=t.best.map(o=>nodes.get(o.id))
    if(!options.every(o=>o.reason==='ambiguous'&&o.best[0]?.id===t.id&&o.parent===t.parent&&
        o.box[1]===t.box[1]&&o.type===t.type&&byCandidate.has(o.id)&&!covered.has(byCandidate.get(o.id).id)))continue
    const members=[f,...options.map(o=>byCandidate.get(o.id))]
    members.forEach(m=>covered.add(m.id))
    result.push({reason:'同一对象的双向等价候选',requestedInput:'请指出对应框或确认均不对应；剩余候选另核去向',
      memberIds:members.map(m=>m.id),evidenceIds:members.flatMap(m=>m.evidenceIds),remainingIds:members.slice(1).map(m=>m.id)})
  }
  for(const f of reviews)if(!covered.has(f.id))result.push({reason:f.reason,requestedInput:f.nextAction,
    memberIds:[f.id],evidenceIds:f.evidenceIds,remainingIds:[]})
  return result.map((q,i)=>({questionId:'question-'+i,...q}))
}
