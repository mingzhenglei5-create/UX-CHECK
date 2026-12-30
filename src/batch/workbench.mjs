import {createHash} from 'node:crypto'
import {get} from './limits.mjs'

export const statuses={complete:'助手双报告完整',limited:'双报告受限',unpaired:'未配对',failed:'执行失败',notRun:'未运行'}
const actions={NEED_ACTUAL:'补开发截图目录或同名实现图',NEED_DESIGN:'补设计稿目录或同名设计图',CONFLICT:'核对重名、别名与重复引用',PNG:'图片损坏或不受支持，请重新导出静态 PNG',FILE:'补齐可读原文件',META:'核对上下文声明',STRUCTURE:'统一包装目录并移除多余层级',NAME:'提供明确页名与角色',FORMAT:'检查格式',DISK:'释放空间并分批运行',BUDGET:'拆分为较小批次',CONTEXT:'先统一视口或版本，勿据此强判',BINDING:'核对本组来源并重新检视',RANGE:'核实范围与未覆盖部分',MACHINE:'尚未读图，请人工复核',PARTIAL:'补读未查看证据',INTERRUPTED:'在新目录重新运行',INVALID:'重查本页证据和原件',TIMEOUT:'本页超时，请单独复测'}
const labels={agent:'助手',machine:'机器',partial:'部分解读'}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

const css=`*{box-sizing:border-box}
body{margin:0;color:#19263c;background:#f6f8fb;font:14px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
header,main,.top,footer{padding:0 3%;max-width:1760px;margin:auto}
header,nav,.line,.controls,.stats,#tabs{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
header{height:64px;font-size:19px;font-weight:760}
header small{margin-left:auto;font-weight:500}
header:before{content:'✓';background:#2357d7;color:white;padding:0 7px;border-radius:6px}
h1,h2,h3,p,figure{margin:0}h1{font-size:24px}h2{font-size:18px}h3{font-size:16px}
p,small,.caption,footer{color:#53637a}p,details,.info{margin:12px 0}
small,.caption{font-size:13px}
a,button,select,summary{color:#184cb6;font:inherit;cursor:pointer}
a{text-underline-offset:4px}
button,select{background:white;border:1px solid #d7deea;padding:7px 12px;border-radius:6px;max-width:100%}
button:hover,button[aria-pressed=true]{background:#edf3ff;border-color:#6191ed}
:focus-visible{outline:3px solid #ca540e;outline-offset:-3px}
.band,dialog{background:white;border-bottom:1px solid #dce3ef}
.stats{margin:16px 0 22px;gap:8px 26px;color:#526077}
.stats b{color:#18263a;font-size:21px;margin-right:6px;font-variant-numeric:tabular-nums}
#tabs{gap:0;flex-wrap:nowrap;overflow-x:auto;align-items:stretch}
#tabs button{text-align:left;flex:1 0 max-content;max-width:270px;min-width:158px;padding:12px 16px;border:0;border-bottom:3px solid transparent;border-radius:0;color:#384763}
#tabs span,.issue span{display:block;font-size:13px;color:#52607a;margin-top:4px}
#tabs [aria-selected=true]{background:#eff4ff;color:#174dc3;border-color:#2357dd}
.line{justify-content:space-between;padding:18px 0}
.workspace{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:22px}
section,aside{min-width:0}
section{scroll-margin-top:8px}
aside{max-height:80vh;overflow:auto;padding:0 4px}
.issue{display:block;text-align:left;width:100%;margin-top:10px;padding:13px;overflow-wrap:anywhere}
.issue strong{color:#1b304f}
.issue[aria-pressed=true] strong{color:#174dc3}
.notice,#tabs .alert{color:#903d06}
.notice{background:#fff5df;padding:9px 12px;border-left:3px solid #dd8521;margin:0 0 16px}
.controls{gap:8px}
.caption{margin:9px 0}
.images{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:start}
figcaption{font-weight:650;margin-bottom:8px}
.preview,.canvas,img{display:block;position:relative;padding:0;width:100%;border-radius:0}
.preview{cursor:zoom-in}
.canvas{overflow:hidden}
.mark{position:absolute;outline:2px solid #e84c18}
.mark span{display:block;width:19px;color:white;background:#ae350a;font:bold 12px/19px system-ui;text-align:center}
.info:not(:empty){background:white;border-left:3px solid #295fe0;padding:14px}
footer{padding-block:20px;border-top:1px solid #dce3ef}
dialog{border:0;padding:12px;width:94%;max-width:1600px;max-height:96dvh}
dialog::backdrop{background:#0b182dd6}
dialog .line{padding:0 0 12px}
.scroll{max-height:75dvh;overflow:auto}
@media(max-width:1050px){.workspace{grid-template-columns:100%}aside{max-height:none;overflow:visible}}
@media(max-width:700px){header{font-size:17px;height:56px}h1{font-size:21px}.images,.stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.stats{gap:3px}.images figure:last-child{grid-column:1/-1}#tabs button{max-width:200px}.scroll{max-height:66dvh}.controls{gap:6px}}`

// The offline viewer receives only verified relative paths and text, never executable input.
function viewer(){
 const by=id=>document.getElementById(id)
 const rows=JSON.parse(by('data').textContent)
 function el(parent,tag,text='',cls=''){
  const n=document.createElement(tag)
  n.className=cls;n.textContent=text;parent.append(n)
  return n
 }
 function button(parent,text,fn,cls){
  const b=el(parent,'button',text,cls)
  b.onclick=fn
  return b
 }
 const tabs=by('tabs'),panel=by('page'),dialog=by('zoom'),frame=by('frame')
 const roles={design:'设计稿',actual:'开发截图',diff:'差异标注图'}
 let scale
 function resize(next){
  scale=Math.max(0.5,Math.min(6,next))
  frame.style.width=scale*100+'%'
  by('scale').textContent=Math.round(scale*100)+'%'
 }
 by('plus').onclick=()=>resize(scale+0.5)
 by('minus').onclick=()=>resize(scale-0.5)
 by('close').onclick=()=>dialog.close()
 dialog.onclose=()=>frame.replaceChildren()
 function enlarge(canvas,title){
  by('title').textContent=title
  frame.replaceChildren(canvas.cloneNode(true))
  dialog.showModal()
  resize(1)
  frame.parentNode.scrollTo(0,0)
 }
 function openPage(i,focus){
  const r=rows[i],tab=tabs.children[i]
  for(const t of tabs.children){
   t.setAttribute('aria-selected',String(t===tab));t.tabIndex=t===tab?0:-1
  }
  if(focus){tab.focus();tab.scrollIntoView({block:'nearest',inline:'nearest'})}
  panel.setAttribute('aria-labelledby',tab.id)
  panel.replaceChildren()
  const head=el(panel,'div','','line')
  el(head,'h2',r.name)
  if(r.dual){
   const links=el(head,'nav')
   el(links,'a','单页复核').href=r.links.review
   el(links,'a','原始报告').href=r.links.raw
  }
  if(r.note)el(panel,'p',r.note,'notice')
  if(r.dual)show(r)
  const detail=el(panel,'details')
  el(detail,'summary','定位与阶段记录 · '+r.id)
  el(detail,'p',r.trace)
 }
 function show(r){
  const {cards,tasks,proofs,overview,unread}=r
  const proof=new Map(proofs.map(p=>[p.id,p]))
  const grid=el(panel,'div','','workspace')
  const stage=el(grid,'section'),rail=el(grid,'aside')
  const tools=el(stage,'div','','controls')
  const reset=button(tools,'全图',()=>display(overview[0]))
  reset.disabled=!overview.length
  const picker=el(tools,'select')
  picker.setAttribute('aria-label','按编号定位证据')
  for(const p of proofs){
   const label=(overview.includes(p.id)?'概览 ':'局部 ')+p.id+(unread.includes(p.id)?' · 助手未读':'')+(p.missing.length?' · 缺图':'')
   el(picker,'option',label).value=p.id
  }
  picker.onchange=()=>display(picker.value)
  const live=el(stage,'div','','caption')
  live.setAttribute('role','status')
  const images=el(stage,'div','','images')
  const info=el(stage,'div','','info')
  el(rail,'h3','待核观察 · '+cards.length)
  if(!cards.length)el(rail,'p',tasks.length?'暂无助手观察，请复核机器任务。':'暂无观察，不代表已通过。')
  const entries=[]
  function entry(parent,c,title,detail){
   const b=button(parent,'',()=>{
    display(c.context||c.evidenceIds[0],c,!!c.context)
    if(stage.getBoundingClientRect().top<0)stage.scrollIntoView({block:'start'})
   },'issue')
   el(b,'strong',title)
   el(b,'span',detail)
   entries.push([b,c])
  }
  cards.forEach((c,i)=>entry(rail,c,(i+1)+'  '+c.component,c.region+' · '+c.observation))
  if(tasks.length){
   const more=el(rail,'details')
   el(more,'summary','未归类机器任务 · '+tasks.length)
   more.open=!cards.length
   for(const t of tasks)entry(more,t,t.taskId+' · '+t.question,t.requestedInput)
  }
  function picture(p,k,c,windowBox){
   const fig=el(images,'figure')
   el(fig,'figcaption',roles[k])
   const box=p[k]||p.design
   if(!p.files[k]||!box){el(fig,'p','无对应图像','notice');return}
   const zoom=button(fig,'',()=>enlarge(canvas,r.name+' · '+roles[k]+' · '+p.id),'preview')
   zoom.setAttribute('aria-label','放大'+roles[k])
   const canvas=el(zoom,'span','','canvas'),img=el(canvas,'img')
   img.alt=roles[k];img.decoding='async'
   img.onerror=()=>{zoom.remove();el(fig,'p','图片缺失或损坏 · '+p.id,'notice').setAttribute('role','alert')}
   img.src='pages/'+r.id+'/'+p.files[k]
   const [x,y,w,h]=box,[left,top,width,height]=windowBox||box
   if(windowBox){
    canvas.style.aspectRatio=width+'/'+height
    Object.assign(img.style,{position:'absolute',width:w/width*100+'%',left:(x-left)/width*100+'%',top:(y-top)/height*100+'%'})
   }
   cards.forEach((card,i)=>{
    if(card.context!==p.id||c&&card!==c)return
    const [l,t,a,b]=card[k]||card.actual
    const mark=el(canvas,'span','','mark')
    Object.assign(mark.style,{left:(l-left)/width*100+'%',top:(t-top)/height*100+'%',width:a/width*100+'%',height:b/height*100+'%'})
    el(mark,'span',String(i+1))
   })
  }
  function display(id,c,local=false){
   for(const [button,item] of entries)button.setAttribute('aria-pressed',String(item===c))
   picker.value=id||''
   images.replaceChildren();info.replaceChildren()
   const p=proof.get(id)
   live.textContent=p?(local?'同尺度局部 · ':'')+p.id+(unread.includes(id)?' · 助手未读':''):'暂无对应证据，请查看原始报告'
   if(p){
    // Keep a shared image-coordinate window so displacement stays visible.
    let windowBox
    if(local){
     const [x,y,w,h]=p.design,d=c.design,a=c.actual
     const l=Math.max(x,Math.min(d[0],a[0])-30),t=Math.max(y,Math.min(d[1],a[1])-30)
     windowBox=[l,t,Math.min(x+w,Math.max(d[0]+d[2],a[0]+a[2])+30)-l,Math.min(y+h,Math.max(d[1]+d[3],a[1]+a[3])+30)-t]
    }
    for(const k of Object.keys(roles))picture(p,k,c,windowBox)
   }
   if(!c)return
   el(info,'h3',c.component||c.taskId)
   if(c.component)el(info,'p',c.observation+' '+c.impact)
   el(info,'strong',c.question)
   if(c.design)el(info,'p','图像坐标 (x, y, 宽, 高) · 设计 ['+c.design+'] → 实现 ['+c.actual+']')
   el(info,'p',[c.basis,c.remaining].filter(Boolean).join(' '))
   const refs=el(info,'div','','controls')
   for(const ref of c.evidenceIds){
    const b=button(refs,ref+(unread.includes(ref)?' · 助手未读':''),()=>{
     display(ref,c)
     info.querySelectorAll('button')[c.evidenceIds.indexOf(ref)].focus({preventScroll:true})
     stage.scrollIntoView({block:'nearest'})
    })
    b.setAttribute('aria-pressed',String(ref===id&&!local))
   }
  }
  display(overview[0]||proofs[0]?.id)
  el(panel,'p',r.stats)
  el(panel,'p',r.limits.join('；'))
 }
 rows.forEach((r,i)=>{
  const t=button(tabs,'',()=>openPage(i,true))
  t.id='tab-'+i;t.setAttribute('role','tab');t.setAttribute('aria-controls','page')
  el(t,'strong',r.name)
  el(t,'span',r.status+' · '+r.pending,r.dual?'':'alert')
  t.onkeydown=e=>{
   const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:rows.length-1}[e.key]
   if(Number.isInteger(next)){e.preventDefault();openPage((next+rows.length)%rows.length,true)}
  }
 })
 if(rows.length)openPage(Math.max(0,rows.findIndex(r=>r.dual)),false)
 else el(panel,'p','没有可展示的页面，请核对下方输入记录。','notice')
}

function data(r,tmp){
 const {jobId:id,pageKey:name,dual,links}=r
 const note=r.reason?(actions[r.reason]||'检查本页后单独重试')+' · '+r.reason:''
 const trace=JSON.stringify([r.runId,r.stage,r.reason,r.stages,r.attempts])
 const row={id,name,dual,links,trace,note,status:statuses[r.status],pending:'待核数未知'}
 if(!dual)return row
 const dir=tmp+'/pages/'+id
 const {proofs,overview,tasks}=get(dir+'/plan.json',64e6)
 const o=get(dir+'/observations.json'),open=new Set(o.unassignedTaskIds)
 const count=o.cards.length
 const status=labels[r.mode]+'复核'+(r.status==='limited'?'受限':'')
 const pending=(count?'待核 '+count:'待核观察 0')+(open.size?' · 任务 '+open.size:'')+(r.unread?' · 未读 '+r.unread:'')
 const stats='比较范围：'+({partial:'部分可比',not_comparable:'不可比',comparable:'可比'}[r.comparison]||'未知')+
  ' · 机器偏差组 '+r.counts.deviationGroups+' · 待核成员 '+r.counts.reviewMembers+' · 覆盖缺口 '+r.counts.coverageGaps+' · 助手未读 '+r.unread
 return {...row,status,pending,stats,limits:o.limitations,unread:o.unreadEvidenceIds,proofs,overview,
  cards:o.cards.map(({component,region,design,actual,context,observation,impact,question,basis,remaining,evidenceIds})=>
   ({component,region,design,actual,context,observation,impact,question,basis,remaining,evidenceIds})),
  tasks:tasks.filter(t=>open.has(t.taskId)).map(({taskId,question,requestedInput,evidenceIds})=>({taskId,question,requestedInput,evidenceIds}))}
}

export function render(b,tmp){
 const {counts:c,totals:t}=b
 const rows=b.rows.map(r=>data(r,tmp))
 const script='('+viewer.toString()+')()'
 const digest=createHash('sha256').update(script).digest('base64')
 const stats=[['页面记录',rows.length],['双报告',t.dual],['待核观察',t.cards],
  ['未归类任务',t.dual?rows.reduce((n,r)=>n+(r.tasks?.length||0),0):null],['助手未读证据',t.unread],['未配对',c.unpaired],['失败 / 未运行',c.failed+c.notRun]]
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; script-src 'sha256-`+digest+`'">
 <title>批量检视 · UX Check</title><style>`+css+`</style></head><body>
 <div class="band"><header>UX Check<small>本地复核 · 实验预览</small></header>
 <div class="top"><h1>批量检视</h1><div class="stats">`+stats.map(([k,v])=>'<span><b>'+(v??'—')+'</b>'+k+'</span>').join('')+
 '<div>人工决定 0 · 待核不等于缺陷或通过</div></div><div id="tabs" role="tablist" aria-label="页面"></div></div></div>'+
 '<main id="page" role="tabpanel" tabindex="0"></main><footer><details><summary>批次与输入记录 · 未分配 '+t.unassigned+'</summary>'+
 Object.entries(statuses).map(([k,v])=>v+' '+c[k]).join(' · ')+
 '<p>输入 '+b.inputs.length+' 项 · 目录 '+t.directories+' · 忽略 '+t.ignored+' · 执行 '+t.executed+' 组 · 冲突 '+t.conflicts+' · 缺侧 '+t.missingSides+'</p>'+
 '</details>'+b.inputs.filter(x=>x.status==='unassigned').map(x=>'<p>条目 '+esc(x.entryId)+'：'+(actions[x.reason]||'请核实输入')+'</p>').join('')+
 '<noscript>'+rows.map(r=>'<p>'+esc(r.name+' · '+r.status+' · '+r.pending+' '+r.note)+(r.dual?' <a href="'+r.links.review+'">单页复核</a> <a href="'+r.links.raw+'">原始报告</a>':'')+'</p>').join('')+'</noscript>'+
 '<small>'+esc(b.batchId)+' · 私有结果</small></footer>'+
 '<dialog id="zoom" aria-labelledby="title"><div class="line"><strong id="title"></strong><div class="controls"><button id="minus" aria-label="缩小">−</button><span id="scale"></span><button id="plus" aria-label="放大">+</button><button id="close" aria-label="关闭" autofocus>×</button></div></div><div class="scroll" tabindex="0"><div id="frame"></div></div></dialog>'+
 '<script type="application/json" id="data">'+JSON.stringify(rows).replaceAll('<','\\u003c')+'</script><script>'+script+'</script></body></html>'
}
