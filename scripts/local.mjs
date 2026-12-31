import '../tests/guard.mjs'
import {PNG} from 'pngjs'
import {check,hash,root,snapshot,save,space,bound} from '../src/batch/limits.mjs'
import {fresh} from '../src/batch/runner.mjs'
import {documentFor,binding} from '../src/batch/workbench.mjs'
import {replayJournal} from '../src/review/journal.mjs'
import {decode} from '../src/io/png.mjs'
import {strict,parseBrief} from '../src/rules/brief.mjs'
import {page} from '../src/rules/local.mjs'
process.umask(0o077)
const json=f=>strict(new TextDecoder('utf8',{fatal:true}).decode(snapshot(f,1e6)))
const digest=v=>hash(JSON.stringify(v))
function assemble(bytes,png=null,scope=null){
 const doc=parseBrief(bytes)
 const image=png?decode(png):null
 const {row,report}=page(doc,scope,image,png)
 return {bytes,png,image,row,report}
}
function load(folder){
 const dir=root(folder),receipt=json(dir+'/receipt.json')
 check(receipt.schema==='ux-check/local-receipt@1')
 const media=receipt.evidence?snapshot(dir+'/actual.png',25e6):null
 const data=assemble(snapshot(dir+'/source.bin',1e6),media,receipt.scope?json(dir+'/scope.json'):null)
 check(digest(data.report)===receipt.results&&hash(snapshot(dir+'/results.json',32e6))===receipt.results)
 check(receipt.evidence===data.report.evidence&&receipt.scope===digestOrNull(data.report.scope))
 return data
}
function digestOrNull(value){return value?digest(value):null}
function write(tmp,data,journal=null){
 const {row,report,bytes,png}=data
 const html=documentFor([row],'','本地规范 · 非网页采集',journal)
 bound(Buffer.byteLength(html),128e6)
 bound(Buffer.byteLength(JSON.stringify(report)),32e6)
 save(tmp+'/index.html',html);save(tmp+'/results.json',report);save(tmp+'/source.bin',bytes)
 if(report.scope)save(tmp+'/scope.json',report.scope)
 if(png)save(tmp+'/actual.png',png)
 save(tmp+'/receipt.json',{schema:'ux-check/local-receipt@1',results:digest(report),evidence:report.evidence,scope:digestOrNull(report.scope)})
}
function share(tmp,data,targets,selected){
 check(Array.isArray(selected)&&selected.length>0&&selected.length<=200&&new Set(selected).size===selected.length)
 let html='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;;img-src &apos;self&apos; file:"><title>UX Check</title>'
 let total=0,pixels=0
 for(const [i,id] of selected.entries()){
  const target=targets.get(id)
  check(target?.state==='已确认问题')
  const r=data.report.results[data.row.issues.indexOf(target.x)]
  const [x,y,w,h]=r.box
  bound(pixels+=w*h,120e6)
  const part=new PNG({width:w,height:h})
  PNG.bitblt(data.image,part,x,y,w,h,0,0)
  const b=PNG.sync.write(part)
  bound(total+=b.length,399e6)
  save(tmp+'/'+i+'.png',b)
  const {width,height,scale}=data.report.scope
  const text=[width+' × '+height+' @'+scale,target.x.property,r.op,r.a,r.b??'',r.unit,'容差',r.tolerance,'实测',r.actual].join(' ')
  html+='<p>'+text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</p><img alt="局部" src="'+i+'.png">'
 }
 save(tmp+'/index.html',html)
}
try{
 const [op,src,out,arg,other,...extra]=process.argv.slice(2)
 check(!extra.length&&['inspect','replay','handoff'].includes(op))
 await fresh(out,tmp=>{
  space(tmp,op==='handoff'?400e6:200e6)
  if(op==='inspect'){
   check(!other||arg)
   const data=assemble(snapshot(src,1e6),arg?snapshot(arg,25e6):null,other?json(other):null)
   write(tmp,data)
   console.log(JSON.stringify({digest:data.report.doc.digest,screenshot:data.report.evidence,items:data.row.issues.length,gaps:data.row.coverage.gaps}))
   if(!other||data.row.coverage.gaps)process.exitCode=3
   return
  }
  check(!other)
  const data=load(src)
  if(!arg){check(op==='replay');write(tmp,data);return}
  const {digest:seal,...v}=json(arg)
  check(digest(v)===seal)
  const journal=op==='handoff'?v.journal:v
  const targets=replayJournal([data.row],binding([data.row]),journal)
  if(op==='handoff'){
   check(v.schema==='ux-check/handoff@1')
   share(tmp,data,targets,v.selected)
  }else write(tmp,data,journal)
 })
}catch(e){console.error('无法检视：核对原件、授权范围、记录、编码、限额及新目录。',e.reason||'INVALID');process.exitCode=2}
