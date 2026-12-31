import '../tests/guard.mjs'
import {extract,approve} from '../src/rules/document.mjs'
import {check,snapshot,get,save} from '../src/batch/limits.mjs'
import {fresh} from '../src/batch/runner.mjs'
import {evaluate} from '../src/rules/evaluate.mjs'
process.umask(0o077)
try{
 const [file,out,decision,...more]=process.argv.slice(2)
 check(more.length===0)
 const doc=extract(snapshot(file,1e6))
 await fresh(out,tmp=>{
  save(tmp+'/candidates.json',doc)
  if(decision){
   const spec=approve(doc,get(decision))
   const checks=evaluate(spec,{})
   save(tmp+'/approved.json',spec)
   save(tmp+'/gaps.json',{unparsed:doc.gaps,notSelected:doc.candidates.filter(r=>!spec.rules.some(x=>x.id===r.id)).map(r=>r.id),invalid:checks.filter(x=>x.status==='未知')})
  }
 })
 console.log(JSON.stringify({source:doc.source,candidates:doc.candidates.length,unparsed:doc.gaps.length}))
}catch{console.error('请检查 UTF-8 原文、摘要、逐行批准记录与新目录');process.exitCode=2}
