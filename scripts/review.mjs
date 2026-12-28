import {bytes,copyProofs,json,source,requireThat as check} from '../src/review/read.mjs'
import {plan} from '../src/review/plan.mjs'
import {blank,replay} from '../src/review/replay.mjs'
import {atomic,html} from '../src/review/output.mjs'
try{
  const args=new Map()
  for(let i=2;i<process.argv.length;i+=2){
    const key=process.argv[i],value=process.argv[i+1]
    check(['--report','--out','--decisions'].includes(key)&&value&&!value.startsWith('--')&&!args.has(key))
    args.set(key,value)
  }
  check(args.has('--report')&&args.has('--out'))
  const src=source(args.get('--report'))
  const result=atomic(args.get('--out'),src.root,write=>{
    const p=plan(src,copyProofs(src.root,src.r,write))
    const template=blank(p)
    const s=replay(p,args.has('--decisions')?json(bytes(args.get('--decisions'),1e6)):template)
    for(const [name,o] of Object.entries({plan:p,template,snapshot:s,fixes:s.fixes,pending:s.pending,coverage:s.coverage}))
      write(name+'.json',o)
    write('index.html',html(p,s))
    return {schema:'ux-check/review-export@1',comparison:p.comparison,outcome:p.outcome,
      taskCount:p.tasks.length,missingCount:p.missing.length,blocked:p.tasks.filter(t=>t.blockers.length).length,html:'index.html'}
  })
  console.log(JSON.stringify(result))
  if(result.comparison!=='comparable'||result.missingCount||result.blocked)process.exitCode=3
}catch{
  console.error(JSON.stringify({error:'REVIEW_INVALID',message:'无法导出，请检查报告包、决定链和新输出位置'}))
  process.exitCode=2
}
