import '../tests/guard.mjs'
import {get,check,hash,snapshot,save,object,root} from '../src/batch/limits.mjs'
import {fresh} from '../src/batch/runner.mjs'
process.umask(0o077)
try{
 const [folder,events,out,...extra]=process.argv.slice(2)
 check(!extra.length)
 const b=snapshot(root(folder)+'/retest.json',32e6),r=JSON.parse(b),v=get(events)
 object(v,'schema digest decisions')
 check(v.schema==='ux-check/closure@1'&&v.digest===hash(b)&&r.schema==='ux-check/retest@1'&&Array.isArray(v.decisions)&&v.decisions.length>0&&v.decisions.length<=4000)
 const allowed=new Set(r.history.flatMap(p=>p.items.filter(t=>t.status==='实测已回到范围 · 待确认').map(t=>t.id)))
 for(const item of v.decisions){
  object(item,'id actor at reason action')
  check(item.action==='已解决'&&allowed.delete(item.id)&&typeof item.actor==='string'&&/^[\w-]{1,40}$/.test(item.actor)&&new Date(item.at).toISOString()===item.at&&typeof item.reason==='string'&&item.reason.trim()&&item.reason.length<=512)
 }
 await fresh(out,tmp=>save(tmp+'/closure.json',{...v,parentRecord:r.digest}))
 console.log(JSON.stringify({closed:v.decisions.length}))
}catch{console.error('人工结论与实测记录未匹配');process.exitCode=2}
