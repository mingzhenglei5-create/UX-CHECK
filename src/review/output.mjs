import fs from 'node:fs'
import path from 'node:path'
import {hash} from '../io/task.mjs'
import {requireThat as check} from './read.mjs'
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const detail=v=>esc(JSON.stringify(v,null,1))
export function html(p,s){
  const proof=new Map(p.proofs.map(e=>[e.id,e]))
  const refs=ids=>ids.map(k=>{
    const e=proof.get(k)
    return '<p>'+esc(k)+' '+Object.entries(e.files).map(([n,f])=>'<a href="'+esc(f)+'">'+n+'</a>').join(' / ')+
      (e.missing.length?' <b>无法查证：缺 '+esc(e.missing.join(', '))+'</b>':'')+'</p>'
  }).join('')
  const links=ids=>ids.map(id=>'<a href="#'+esc(id)+'">'+esc(id)+'</a>').join(' ')
  const sections=p.tasks.map(t=>{
    const m=p.members.find(m=>m.primaryTaskId===t.taskId)
    const rows=s.records.filter(r=>r.taskId===t.taskId)
    return '<article id="'+t.taskId+'"><h2>'+t.taskId+' · '+esc(t.question)+'</h2>'+
      '<p>机器：'+esc(rows[0].machine)+' · '+esc(m?.groupId)+' '+esc(m?.questionIds.join(' '))+
      '　关联查阅 '+links(m?.relatedTaskIds??[])+'</p>'+
      rows.map(r=>'<strong>'+esc(r.id)+' · 人工：'+esc(r.decision)+'</strong> '+esc(s.events.find(e=>e.eventId===r.eventId)?.reason)+
        '<pre>'+detail(r.region)+'</pre>'+ (r.values??[]).map(({value:v})=>'<p>'+esc(v.property+'：'+v.expected+' → '+v.actual+' '+v.unit+
        '，差 '+v.delta+'，残差 '+v.residual+'，容差 '+v.tolerance+'，'+(v.reliable?'可靠':'不可靠'))+'</p>').join('')).join('')+
      refs(t.evidenceIds)+(t.blockers.length?'<b>无法查证，需补证</b>':'')+
      '<p>下一步：'+esc(t.requestedInput)+'</p><details><summary>判断范围与可用决定</summary><pre>'+detail(t.answerEffects)+'</pre></details></article>'
  })
  return '<!doctype html><html lang="zh"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;"><title>UX Check · 独立复核</title>'+
    '<style>body{max-width:900px;margin:40px auto;padding:0 20px;font:16px/1.6 system-ui;color:#152539;overflow-wrap:anywhere}article{border-top:1px solid #ccd6df;padding:24px 0}h2{font-size:18px}pre{white-space:pre-wrap;background:#f5f8fa;padding:10px}a{color:#095dae}b{color:#a23711}</style>'+
    '<h1>独立复核</h1><p>'+esc(p.comparison)+' · '+esc(p.outcome)+'　未查证证据 '+p.missing.length+'　不代表业务通过</p>'+
    ['fixes','pending','coverage','plan','snapshot','template'].map((name,i)=>'<a href="'+name+'.json">'+['修改','待核','覆盖','任务','决定记录','空表'][i]+'</a>').join('　')+
    '<p>修改 '+s.fixes.length+' / 待核（含缺口） '+s.pending.length+' / 覆盖缺口 '+s.coverage.length+'</p>'+sections.join('')+
    '<details><summary>全部证据</summary>'+refs([...proof.keys()])+'</details></html>'
}
export function atomic(out,source,build){
  const dest=path.resolve(out),parent=path.dirname(dest)
  check(fs.realpathSync(parent)===parent&&(fs.statSync(parent).mode&0o222))
  check(dest!==source&&!dest.startsWith(source+path.sep))
  const lock=path.join(parent,'.review-'+hash(dest))
  fs.mkdirSync(lock,{mode:0o700})
  let tmp
  function fresh(){
    try{fs.lstatSync(dest)}catch(e){if(e.code==='ENOENT')return;throw e}
    throw Error('exists')
  }
  try{
    fresh()
    tmp=fs.mkdtempSync(path.join(parent,'.snapshot-'))
    fs.mkdirSync(path.join(tmp,'evidence'),{mode:0o700})
    let total=0
    const result=build((rel,data)=>{
      const body=Buffer.isBuffer(data)||typeof data==='string'?data:JSON.stringify(data,null,2)
      total+=Buffer.byteLength(body)
      check(total<=400e6)
      fs.writeFileSync(path.join(tmp,rel),body,{mode:0o600,flag:'wx'})
    })
    fresh()
    fs.renameSync(tmp,dest);tmp=null
    return result
  }finally{
    if(tmp)fs.rmSync(tmp,{recursive:true})
    fs.rmdirSync(lock)
  }
}
