export function overlap([x,y,w,h],[u,v,l,k]){
 const area=Math.max(0,Math.min(x+w,u+l)-Math.max(x,u))*Math.max(0,Math.min(y+h,v+k)-Math.max(y,v))
 return area/(w*h+l*k-area)
}
export function assess(r,{items,roots}){
 const labels={},nodes={},used=new Set(),valid=new Set(),bad=[],ambiguous=[],resolve={}
 for(const side of ['design','actual']){
   const edges=[]
   for(const t of items)if(t[side])for(const c of r.candidates){
     if(c.side!==side||c.type!==t.type)continue
     const box=t[side],v=overlap(c.box,box)
     if(t.type==='line'?Math.abs(box[1]-c.box[1])>1||overlap([box[0],0,box[2],1],[c.box[0],0,c.box[2],1])<.9:v<.5)continue
     const container=items.find(i=>i.id===t.parent)?.[side]
     if(container&&!(c.box[0]>=container[0]&&c.box[1]>=container[1]&&c.box[0]+c.box[2]<=container[0]+container[2]&&c.box[1]+c.box[3]<=container[1]+container[3]))continue
     edges.push({v,c,t})
   }
   for(const {c,t} of edges.sort((a,b)=>b.v-a.v)){
     if(labels[c.id]||nodes[side+t.id])continue
     labels[c.id]=t;nodes[side+t.id]=c
   }
 }
 for(const m of r.matches){
   const a=labels[m.design],b=labels[m.actual]
   if(a&&a===b&&a.relation==='pair'&&!valid.has(a.id)){valid.add(a.id);resolve[m.id]=a.id}
   else{
     bad.push([m.id,a?.id??null,b?.id??null])
     if([a,b].some(t=>t?.relation==='ambiguous'))ambiguous.push(m.id)
   }
 }
 const pair=items.filter(t=>t.relation==='pair')
 const flow=pair.map(t=>{
   const a=nodes['design'+t.id],b=nodes['actual'+t.id]
   const edge=a&&b&&(!r.trace?null:r.trace.decisions.find(d=>d.id===a.id)?.search.priced.includes(b.id))
   return {id:t.id,d:a?.id,a:b?.id,first:!a||!b?'extraction':valid.has(t.id)?'ok':edge===false?'search':edge?'selection':'unknown'}
 })
 const A=r.groups.filter(g=>g.status==='deviation')
 let T=0,F=0,D=0,U=0,R=0
 const errors=[]
 for(const g of A){
   const fields=g.memberIds.flatMap(id=>r.findings.find(f=>f.id===id).measurementIds).map(id=>r.measurements.find(m=>m.id===id))
   const hits=roots.filter(t=>t.ids.length===fields.length+(t.property.startsWith('gap')?1:0)&&fields.length&&
     fields.every(m=>t.property===m.property&&Math.abs(m.delta-t.delta)<=1&&t.ids.includes(resolve[m.matchId])&&
     (!m.property.startsWith('gap')||t.ids[1]===resolve[m.neighborId]))&&new Set(fields.map(m=>m.matchId)).size===fields.length)
   if(hits.length&&!used.has(hits[0])){used.add(hits[0]);T++;continue}
   const kind=hits.length?'duplicate':fields.some(m=>!resolve[m.matchId])?'unsupported':'wrong'
   if(kind==='duplicate')D++;else if(kind==='unsupported')U++;else F++
   errors.push([g.id,kind])
 }
 const reviews=r.findings.filter(f=>f.status==='review')
 for(const t of roots)if(!used.has(t)&&['missing','added'].includes(t.property)&&reviews.some(f=>
   f.targetIds?.some(k=>labels[k]?.id===t.ids[0])&&f.evidenceIds.length)){
   R++;used.add(t)
 }
 const miss=roots.filter(t=>!used.has(t))
 const Q=(r.questions?.length??reviews.length)+r.coverage.gaps.length
 const counts={M:pair.length,left:flow.filter(x=>x.d).length,right:flow.filter(x=>x.a).length,
   B:flow.filter(x=>x.d&&x.a).length,E:r.trace?flow.filter(x=>['ok','selection'].includes(x.first)).length:null,
   C:valid.size,P:r.matches.length,wrong:bad.length,criticalWrong:bad.filter(([,a,b])=>items.some(t=>t.critical&&[a,b].includes(t.id))).length,
   ambiguous:items.filter(t=>t.relation==='ambiguous'&&t.actual).length,forced:ambiguous.length,
   added:items.filter(t=>t.relation==='added').length,missing:items.filter(t=>t.relation==='missing').length,
   G:roots.length,T,F,D,U,A:A.length,R,Q,autoMiss:roots.length-T,miss:miss.length,critical:miss.filter(t=>t.critical).length,
   uncertain:r.measurements.filter(t=>!t.reliable).length}
 const ratio=(a,b)=>b&&a!==null?a/b:null
 const {M,B,E,C,P,G}=counts
 return {counts,ratios:[ratio(B,M),ratio(E,B),ratio(C,E),ratio(C,P),ratio(C,M),ratio(T,A.length),ratio(F,A.length),ratio(D,A.length),ratio(T,G),ratio(T+R,A.length+Q)],flow,bad,errors,miss}
}
