import '../tests/guard.mjs'
import {PNG} from 'pngjs'
import {binding} from '../src/batch/workbench.mjs'
import {check,get,save,hash,bound,space} from '../src/batch/limits.mjs'
import {fresh} from '../src/batch/runner.mjs'
import {replayJournal} from '../src/review/journal.mjs'
import {load,digest,render} from '../src/rules/report.mjs'
process.umask(0o077)
try{
 const [op,folder,out,event,child,...extra]=process.argv.slice(2)
 check(!extra.length&&['replay','handoff','retest'].includes(op)&&!!child===(op==='retest'))
 const {rows,images,run}=load(folder)
 const {digest:seal,...v}=event?get(event):{}
 if(event)check(digest(v)===seal)
 const journal=event?(op==='handoff'?v.journal:v):{schema:'ux-check/decisions@1',source:binding(rows),events:[]}
 const targets=replayJournal(rows,binding(rows),journal)
 await fresh(out,tmp=>{
  space(tmp,800e6)
  if(op==='handoff'){
   check(v.schema==='ux-check/handoff@1'&&Array.isArray(v.selected)&&v.selected.length&&new Set(v.selected).size===v.selected.length)
   let total=0,pixels=0,html='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;;img-src &apos;self&apos; file:"><title>UX Check</title>'
   for(const [i,k] of v.selected.entries()){
    const {row,x,state}=targets.get(k)
    check(state==='已确认问题')
    const [a,b,w,h]=x.actual.map(n=>Math.round(n*row.dpr))
    const image=PNG.sync.read(images.get(row.run))
    check(a>=0&&b>=0&&w>0&&h>0&&a+w<=image.width&&b+h<=image.height)
    bound(pixels+=w*h,120e6)
    const part=new PNG({width:w,height:h})
    PNG.bitblt(image,part,a,b,w,h,0,0)
    const data=PNG.sync.write(part)
    bound(total+=data.length,399e6)
    save(tmp+'/'+i+'.png',data)
    html+='<h2>'+row.name+' '+x.component+' '+x.property+'</h2><p>'+x.summary+'</p><img alt="实景裁片" src="'+i+'.png">'
   }
   bound(Buffer.byteLength(html),1e6);save(tmp+'/index.html',html)
   return
  }
  if(op==='replay'){
   for(const [id,b] of images)save(tmp+'/'+id+'.png',b)
   render(tmp,run,journal)
   return
  }
  const next=load(child),items=[]
  const comparable=['browser','system','font','strategy','spec'].every(k=>digest(run[k])===digest(next.run[k]))&&
    (run.mode==='holdout')===(next.run.mode==='holdout')
  for(const row of next.rows){
   if(row.image)save(tmp+'/'+row.image,next.images.get(row.run))
   let before
   for(const x of row.issues){
    const t=targets.get(x.id)
    if(t?.state==='已确认问题'){
     const status=!comparable?'范围改变，需补信息':x.region==='符合'?'实测已回到范围 · 待确认':x.region==='违反'?'仍违反':'无法判断'
     before='before-'+row.run+'.png'
     items.push({id:x.id,status,before,box:t.x.actual})
    }else if(x.region==='违反')items.push({id:x.id,status:comparable&&t?.x.region==='符合'?'新增变化':'本轮发现'})
   }
   if(before)save(tmp+'/'+before,images.get(row.run))
  }
  const record={schema:'ux-check/retest@1',digest:digest(journal),parent:digest(run),child:digest(next.run),history:[{items}]}
  save(tmp+'/retest.json',record)
  render(tmp,next.run,null,{items})
  console.log(hash(JSON.stringify(record)))
 })
}catch{console.error('检查计划、完整证据、记录绑定、选择和新目录');process.exitCode=2}
