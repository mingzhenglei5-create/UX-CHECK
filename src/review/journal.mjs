// Shared pure replay, embedded verbatim in the offline report.
export function replayJournal(rows,source,input){
 const check=ok=>{if(!ok)throw Error('复核记录不匹配或冲突')}
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const keys=(obj,list)=>check(same(Object.keys(obj).sort(),list.split(' ').sort()))
 keys(input,'schema source events')
 check(input.schema==='ux-check/decisions@1'&&input.source===source)
 check(Array.isArray(input.events)&&input.events.length<=4000&&new TextEncoder().encode(JSON.stringify(input)).length<=1e6)
 const targets=new Map()
 for(const r of rows)for(const x of r.issues||[]){
  check(!targets.has(x.instanceId))
  targets.set(x.instanceId,{x,row:r,history:[],last:null,state:x.state,note:''})
 }
 const ids=new Set()
 let at=''
 for(const e of input.events){
  keys(e,'id at actor instance members evidence action note previous undo')
  check(typeof e.id==='string'&&/^[a-f0-9-]{36}$/.test(e.id)&&!ids.has(e.id))
  check(typeof e.actor==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(e.actor))
  check(new Date(e.at).toISOString()===e.at&&at<=e.at)
  at=e.at;ids.add(e.id)
  const t=targets.get(e.instance)
  check(t&&t.last===e.previous&&same(e.members,t.x.targets)&&same(e.evidence,t.x.evidenceIds))
  check(typeof e.note==='string'&&e.note.length<=512&&!/[\p{Cc}\p{Cf}:/\\<>]/u.test(e.note))
  if(e.action==='undo'){
   const prev=t.history.pop()
   check(prev&&e.undo===prev.id)
   t.state=prev.state;t.note=prev.note
  }else{
   check(e.undo===null&&['confirm','ignore','request','note'].includes(e.action))
   check(e.action!=='confirm'||(t.row.registered&&t.x.state==='待核'&&t.x.evidenceIds.length>0))
   t.history.push({id:e.id,state:t.state,note:t.note})
   t.state=({confirm:'已确认问题',ignore:'忽略',request:'需补信息'})[e.action]||t.state
   t.note=e.note
  }
  t.last=e.id
 }
 return targets
}
