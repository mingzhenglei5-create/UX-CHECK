import '../tests/guard.mjs'
import path from 'node:path'
import {isDeepStrictEqual as equal} from 'node:util'
import {root,get,check,save,space,hash,object,snapshot} from '../src/batch/limits.mjs'
import {fresh} from '../src/batch/runner.mjs'
import {source,copyProofs} from '../src/review/read.mjs'
import {retest} from '../src/core/retest.mjs'
import {binding} from '../src/batch/workbench.mjs'
import {replayJournal} from '../src/review/journal.mjs'
import {html} from '../src/report/html.mjs'
import {compare} from '../src/retest/history.mjs'
process.umask(0o077)
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
try{
 const [folder,record,map,out,...extra]=process.argv.slice(2)
 check(!extra.length)
 const base=root(folder),file=snapshot(base+'/index.html',128e6).toString()
 const rows=JSON.parse(file.match(/id="data">(.+?)<\/script>/s)[1])
 const journal=get(record),digest=journal.digest
 delete journal.digest
 check(digest===hash(JSON.stringify(journal)))
 const selected=[...replayJournal(rows,binding(rows),journal).values()].filter(t=>t.state==='已确认问题')
 check(selected.length)
 const spec=get(map),dir=root(path.dirname(path.resolve(map)))
 object(spec,'schema pages')
 check(spec.schema==='ux-check/remap@1'&&Array.isArray(spec.pages)&&spec.pages.length<=20)
 const oldIds=new Set(),newIds=new Set()
 for(const e of spec.pages){
  object(e,'page run child environment original updated components')
  check(!oldIds.has(e.run)&&rows.some(r=>r.dual&&r.run===e.run&&r.name===e.page))
  check(typeof e.child==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(e.child)&&!newIds.has(e.child))
  check(e.components&&Object.getPrototypeOf(e.components)===Object.prototype)
  oldIds.add(e.run);newIds.add(e.child)
 }
 check(!path.resolve(out).startsWith(base+'/'))
 const result=await fresh(out,tmp=>{
  let size=0
  const put=(f,data)=>{
   size+=Buffer.byteLength(data);check(size<=400e6);space(tmp,data.length);save(tmp+'/'+f,data)
  }
  const history=[],parts=[],seen=new Set()
  function take(f,stem){
   const s=source(f)
   check(!seen.has(s.r.runId));seen.add(s.r.runId)
   const pics=copyProofs(s.root,s.r,(file,b)=>put(stem+'-'+path.basename(file),b))
   check(!pics.some(p=>p.missing.length))
   const markup=html(s.r)
   check(snapshot(s.root+'/report.html',128e6).equals(Buffer.from(markup)))
   put(stem+'.html',markup.replaceAll('evidence/proof-',stem+'-proof-'))
   return s
  }
  for(const [i,row] of rows.entries()){
   const active=selected.filter(t=>t.row===row)
   const e=spec.pages.find(e=>e.run===row.run)
   if(!active.length&&!e)continue
   check(row.prefix===''||/^pages\/\d{4}\/$/.test(row.prefix))
   const before=take(base+'/'+row.prefix+'report.json','old'+i)
   check(before.digest===row.source&&before.r.runId===row.run)
   const after=e?take(dir+'/'+e.child+'/report.json','new'+i):null
   if(after){
    const computed=retest(after.r,{...before.r,digest:before.digest})
    check(equal(computed,after.r.retest)&&computed.parentRunId===before.r.runId&&after.r.parentRunId===before.r.runId)
   }
   const items=compare(active.map(t=>t.x),before.r,after?.r,e)
   history.push({page:row.name,parent:before.digest,child:after?.digest??null,items})
   const pic=(src,stem,k,title)=>{
    const proof=src?.r.evidence.find(q=>src.r.overview.includes(q.id))
    if(!proof)return '<p>无对应总览</p>'
    return '<figure>'+title+'<img loading="lazy" alt="'+title+'" src="'+stem+'-'+path.basename(proof.files[k])+'"></figure>'
   }
   parts.push('<article><h2>'+esc(row.name)+'</h2><a href="old'+i+'.html">上轮报告</a> '+(after?'<a href="new'+i+'.html">本轮全页报告</a>':'')+
    items.map(t=>'<p>'+esc(t.component)+' · '+esc(t.property)+'　<b>'+esc(t.status)+'</b> '+esc(t.reason)+'　'+t.id.slice(0,10)+'</p>').join('')+
    '<section>'+pic(before,'old'+i,'actual','修前')+pic(after,'new'+i,'actual','修后')+'</section><details><summary>设计基准</summary>'+pic(before,'old'+i,'design','设计')+'</details></article>')
  }
  put('retest.json',JSON.stringify({schema:'ux-check/retest@1',digest,mapping:hash(JSON.stringify(spec)),history}))
  put('index.html','<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src \u0027none\u0027; img-src file:;style-src \u0027unsafe-inline\u0027"><style>body{font:16px/1.6 system-ui;color:#20334b;max-width:1200px;margin:auto;padding:18px}section{display:flex;gap:12px}figure{flex:1;min-width:0;margin:0}img{width:100%}a{color:#194caf}</style><h1>UX Check · 整改复验</h1>原确认项优先 · 仅并排参考，实测结果待人工确认。'+parts.join(''))
  return history
 })
 console.log(JSON.stringify({pages:result.length}))
 if(result.some(h=>h.items.some(t=>t.status==='无法复验')))process.exitCode=3
}catch{console.error('父子绑定、映射、证据或记录无效，未结案。');process.exitCode=2}
