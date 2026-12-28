import fs from 'node:fs'
import {bytes,json,requireThat as check} from '../src/review/read.mjs'
import {blank} from '../src/review/replay.mjs'
try{
 const [file,out,...extra]=process.argv.slice(2)
 check(!extra.length)
 const p=json(bytes(file,1e6)),log=blank(p)
 check(p.tasks.length===5&&p.members[0].kind==='y'&&p.members[1].kind==='y'&&p.members.some(m=>m.kind==='width'))
 for(const [i,n] of [0,1,0].entries()){
   const t=p.tasks.find(t=>t.taskId===p.members[n].primaryTaskId)
   log.events.push({eventId:'sample-'+i,actorAlias:'example',taskId:t.taskId,decision:i===2?'revoke':'fix',
     affectedIds:[p.members[n].memberId],remainingIds:[],reason:i===2?'示例撤销一项':'示例核对纵向位置',
     evidenceIds:t.evidenceIds,at:new Date().toISOString(),supersedes:i===2?'sample-0':null})
 }
 fs.writeFileSync(out,JSON.stringify(log,null,2),{flag:'wx',mode:0o600})
}catch{console.error('仅适用原创演示的计划及新决定文件');process.exitCode=2}
