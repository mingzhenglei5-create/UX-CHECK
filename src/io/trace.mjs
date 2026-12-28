import {createHash} from 'node:crypto'
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const intersects=([x,y,w,h],[u,v,l,k])=>x<u+l&&u<x+w&&y<v+k&&v<y+h

export function diagnostic(){
  const stages={}, extraction={},edges={},cuts=[]
  let clock=performance.now()
  const mark=name=>{const t=performance.now();stages[name]=t-clock;clock=t}
  function event(side,y,reason,box,extra){
    const zone=Math.floor(y/512),id=side+':'+zone
    const bin=extraction[id]??={side,y:zone*512,counts:{},examples:{}}
    bin.counts[reason]=(bin.counts[reason]??0)+1
    const samples=bin.examples[reason]??=[]
    if(samples.length<4)samples.push({box,...extra})
  }
  function search(t,pool,peers){
    const exclusions={}
    for(const q of peers){
      const why=q.reason|| (q.type!==t.type?'type':q.parent!==t.parent?'parent':null)
      if(why)exclusions[why]=(exclusions[why]??0)+1
    }
    exclusions.key=peers.length-pool.length-Object.values(exclusions).reduce((a,b)=>a+b,0)
    edges[t.id]={available:peers.length,exclusions,window:null,priced:pool.map(q=>q.id)}
  }
  function finish(r){
    const nodes=new Map(r.candidates.map(c=>[c.id,c]))
    const {minMargin,maxCost}=r.policy.matching
    const decisions=r.candidates.map(t=>{
      const b=t.best[0],q=nodes.get(b?.id)
      const branch=!edges[t.id]?t.reason:!b?'empty':t.margin!==null&&t.margin<minMargin?'tie':
        q.margin!==null&&q.margin<minMargin?'peerTie':q.best[0]?.id!==t.id?'notMutual':
        b.cost>maxCost?'cost':b.shape>.85?'shape':b.position>1&&b.neighborhood>=2?'positionContext':t.reason
      return {id:t.id,type:t.type,side:t.side,source:t.source,parent:t.parent,box:t.box,local:t.local,quality:t.quality,
        related:t.related,match:t.matchId,reason:t.reason,branch,best:t.best,margin:t.margin,peerMatch:q?.matchId??null,
        hint:t.searchHint,search:edges[t.id]??{skipped:true,available:r.candidates.filter(x=>x.side!==t.side).length,priced:[]}}
    })
    const residuals=(r.coverage.sparse??[]).map((v,i)=>{
      const f=r.findings.filter(f=>f.kind==='pixels')[i]
      return {...v,local:[0,0,...v.box.slice(2)],group:f.groupId,member:f.id,evidence:f.evidenceIds,
        overlaps:r.candidates.filter(c=>intersects(c.box,v.box)).map(c=>c.id)}
    })
    const trace={schema:'ux-check/trace@1',runId:r.runId,policy:hash(r.policy),budget:r.policy.budget,
      inputs:['design','actual'].map(side=>{
        const {sha256,size,scale,scaleSource,theme,state}=r.inputs[side]
        return {side,sha256,size,scale,scaleSource,theme:hash(theme??null),state:hash(state??null)}
      }),capabilities:r.capabilities,scope:r.inputs.scope,parents:r.inputs.pairs,common:r.coverage.common,
      zones:extraction,limits:{band:512,examples:4,seedWidths:[1,2,10],minLength:24,minSize:10,contrast:24,
        support:.75,share:.72,quality:.86,...r.policy.matching,shape:.85,position:1,neighbors:2},
      search:r.coverage.common?'all compatible peers':'not run',decisions,shifts:r.shifts,
      movements:r.measurements.filter(m=>['x','y'].includes(m.property)),residuals,
      ledger:r.findings.map(f=>({member:f.id,status:f.status,group:f.groupId,targets:f.targetIds,proof:f.evidenceIds,values:f.measurementIds})),
      gaps:r.coverage.gaps,stages,cuts,peakKiB:process.resourceUsage().maxRSS,report:'report.json'}
    let body=JSON.stringify(trace)
    if(Buffer.byteLength(body)>8000000){
      body=JSON.stringify({schema:trace.schema,runId:r.runId,cuts:['trace_budget: split into aligned regions and repeat'],report:trace.report})
    }
    return body
  }
  return {mark,event,search,finish,cuts,limit:reason=>{if(!cuts.includes(reason))cuts.push(reason)}}
}
