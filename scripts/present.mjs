import path from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {bytes,copyProofs,json,source,requireThat as check} from '../src/review/read.mjs'
import {plan} from '../src/review/plan.mjs'
import {blank,replay} from '../src/review/replay.mjs'
import {atomic,html} from '../src/review/output.mjs'
import {hash} from '../src/io/task.mjs'
import {html as raw} from '../src/report/html.mjs'
import {safeRaw,skeleton,validate} from '../src/present/validate.mjs'
import {page} from '../src/present/html.mjs'

let step='参数'
try{
  const args=new Map()
  for(let i=2;i<process.argv.length;i++){
    const key=process.argv[i]
    check(['--report','--plan','--out','--observations','--machine','--decisions'].includes(key)&&!args.has(key))
    const value=key==='--machine'?true:process.argv[++i]
    check(value&&(value===true||!value.startsWith('--')))
    args.set(key,value)
  }
  check(args.has('--observations')!==args.has('--machine'))
  const file=args.get('--report'),index=args.get('--plan'),out=path.resolve(args.get('--out'))
  check(!out.startsWith(path.dirname(path.resolve(index))+path.sep))
  step='原报告与证据'
  const src=source(file),{r,root}=src
  safeRaw(r)
  const result=atomic(out,root,write=>{
    const proofs=copyProofs(root,r,write)
    check(proofs.every(e=>!e.missing.length))
    const original=bytes(file,32e6),markup=bytes(path.join(root,'report.html'),128e6)
    check(hash(original)===src.digest&&Buffer.from(raw(r)).equals(markup))
    step='计划绑定'
    const p=plan(src,proofs),body=bytes(index,64e6),digest=hash(body)
    check(isDeepStrictEqual(json(body),JSON.parse(JSON.stringify(p))))
    step='观察格式、来源或任务映射'
    const o=validate(args.has('--machine')?skeleton(p,digest):json(bytes(args.get('--observations'),1e6)),p,digest)
    const serialized=JSON.stringify(o)
    check(Buffer.byteLength(serialized)<=1e6)
    step='决定链'
    const template=blank(p)
    const s=replay(p,args.has('--decisions')?json(bytes(args.get('--decisions'),1e6)):template)
    step='渲染或导出预算'
    write('report.json',original)
    write('report.html',markup)
    write('plan.json',body)
    write('observations.json',serialized)
    for(const [name,v] of Object.entries({template,snapshot:s,fixes:s.fixes,pending:s.pending,coverage:s.coverage}))write(name+'.json',v)
    write('tasks.html',html(p,s))
    write('index.html',page(r,p,s,o))
    return {schema:'ux-check/presentation@1',mode:o.mode,comparison:p.comparison,taskCount:p.tasks.length,
      observations:o.cards.length,unassigned:o.unassignedTaskIds.length,blocked:p.tasks.filter(t=>t.blockers.length).length,
      html:'index.html',raw:'report.html'}
  })
  console.log(JSON.stringify(result))
  if(result.mode!=='agent'||result.comparison!=='comparable'||result.blocked)process.exitCode=3
}catch{
  console.error(JSON.stringify({error:'PRESENT_INVALID',step}))
  process.exitCode=2
}
