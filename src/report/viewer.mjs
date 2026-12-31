export function viewer(replayJournal,source,initial){
 const rows=JSON.parse(document.querySelector('#data').textContent)
 const $=id=>document.getElementById(id)
 const tabs=$('tabs'),body=$('body'),memo=new Map()
 function el(p,k,text='',cls=''){
  const n=document.createElement(k)
  n.textContent=text;n.className=cls;p.append(n)
  return n
 }
 function btn(p,label,fn,cls=''){
  const b=el(p,'button',label,cls);b.onclick=fn;return b
 }
 function details(p,label){
  const n=el(p,'details');el(n,'summary',label);return n
 }
 function link(p,url,title){if(url)el(p,'a',title).href=url}
 function select(p,label,arr,value,fn){
  const n=el(p,'select');n.setAttribute('aria-label',label)
  for(const x of new Set(arr))el(n,'option',x).value=x
  n.value=value;n.onchange=()=>fn(n.value);return n
 }

 const message=el($('review'),'span')
 message.setAttribute('role','status')
 let journal=initial,targets=replayJournal(rows,source,journal),dirty=false
 const selection=new Set()
 async function seal(v){
  const bytes=new TextEncoder().encode(JSON.stringify(v))
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('')
 }
 async function download(v,file){
  const digest=await seal(v)
  v={...v,digest}
  const u=URL.createObjectURL(new Blob([JSON.stringify(v)],{type:'application/json'}))
  const a=el(document.body,'a');a.href=u;a.download=file;a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(u),1000)
 }
 btn($('review'),'保存复核记录',async()=>{
  await download(journal,'review.json');message.textContent='已请求下载，请核对文件'
  dirty=!confirm('确认复核记录已保存到磁盘？')
  if(dirty)message.textContent='尚未确认保存'
 })
 const file=el($('review'),'input');file.type='file';file.hidden=true;file.accept='.json'
 btn($('review'),'载入记录',()=>file.click())
 file.onchange=async()=>{
  try{
   const f=file.files[0]
   if(!f||f.size>1e6)throw Error()
   const v=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(await f.arrayBuffer()))
   const digest=v.digest;delete v.digest
   if(await seal(v)!==digest)throw Error()
   const next=replayJournal(rows,source,v)
   if(JSON.stringify(v.events.slice(0,journal.events.length))!==JSON.stringify(journal.events))throw Error()
   targets=next;journal=v;dirty=false;selection.clear();refresh();message.textContent='记录已恢复'
  }catch{message.textContent='记录冲突或无效，保留当前状态'}
  finally{file.value=''}
 }
 const send=btn($('review'),'导出已确认（0）',()=>{
  const items=[...selection].map(k=>targets.get(k))
  if(!items.length||!items.every(t=>t.state==='已确认问题'))return
  if(confirm('仅生成以下交付请求，裁片可能含敏感信息。请本地生成后检查再分享：\n'+items.map(t=>t.row.name+' · '+t.x.component+' · '+t.x.property).join('\n'))){
   download({schema:'ux-check/handoff@1',journal,selected:[...selection]},'private-request.json')
   message.textContent='私有请求勿分享，请用本地 handoff 生成裁片'
  }
 })
 function counts(){
  send.textContent='导出已确认（'+selection.size+'）';send.disabled=!selection.size
  $('incomplete').textContent='未完或异常 '+rows.filter(r=>!r.dual||r.limited||!r.registered||r.unread.length||r.issues.some(x=>status(x)==='需补信息')).length+' 页'
  for(const state of ['待核','需补信息'])$(state).textContent=state+' '+[...targets.values()].filter(t=>t.state===state).length
  for(const [i,r] of rows.entries())if(r.dual){
   const n=r.issues.filter(x=>status(x)==='待核').length
   tabs.children[i].textContent=r.name+' · '+n+' 待核'+(r.unread.length?' · 未读 '+r.unread.length:!r.registered?' · 受限':'')
  }
 }
 function status(x){return targets.get(x.instanceId).state}
 function refresh(){counts();open(current)}
 window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
 function controls(parent,x){
  const t=targets.get(x.instanceId)
  const bar=el(parent,'div','','bar')
  const input=el(bar,'input');input.placeholder='内部备注';input.maxLength=512;input.value=t.note
  input.setAttribute('aria-label','内部备注')
  function commit(action){
   const event={id:crypto.randomUUID(),at:new Date().toISOString(),actor:'local',instance:x.instanceId,members:x.targets,evidence:x.evidenceIds,action,note:input.value,previous:t.last,undo:action==='undo'?t.history.at(-1)?.id:null}
   const v={...journal,events:journal.events.concat(event)}
   try{targets=replayJournal(rows,source,v)}catch{message.textContent='无法记录，请检查文本、目标和容量';return}
   journal=v;dirty=true;selection.delete(x.instanceId)
   message.textContent='尚未保存 · 旧交付需复查'
   refresh()
  }
  for(const [key,title] of Object.entries({confirm:'确认问题',ignore:'忽略',request:'请求补证',note:'记备注',undo:'撤销'})){
   const b=btn(bar,title,()=>commit(key))
   b.disabled=key==='undo'?!t.history.length:key==='confirm'&&(!t.row.registered||x.state!=='待核'||!x.evidenceIds.length)
  }
  if(t.state==='已确认问题'&&t.last){
   const label=el(bar,'label','纳入交付')
   const cb=el(label,'input');cb.type='checkbox';cb.checked=selection.has(x.instanceId)
   cb.onchange=()=>{if(cb.checked)selection.add(x.instanceId);else selection.delete(x.instanceId);counts()}
  }
 }

 let current,session
 const small=matchMedia('(max-width:767px)')
 function open(i,focus=false){
  if(session){session.scroll=$('list')?.scrollTop||0;session.top=scrollY}
  current=i
  const row=rows[i],t=tabs.children[i]
  for(const a of tabs.children){a.tabIndex=a===t?0:-1;a.setAttribute('aria-selected',String(a===t))}
  if(focus)t.focus()
  if(focus)t.scrollIntoView({block:'nearest',inline:'nearest'})
  body.replaceChildren();body.setAttribute('aria-labelledby',t.id)
  const s=session=memo.get(i)||{prop:'全部属性',state:'全部状态',scroll:0,top:0}
  memo.set(i,s)
  if(row.note)el(body,'div',row.note.split(' · ')[0],'notice')
  window.onresize=null
  if(!row.dual)return
  const {issues,coverage,links,proofs,registered}=row
  const grid=el(body,'div','','grid')
  const side=el(grid,'aside'),right=el(grid,'section')
  const filters=el(side,'div','','bar')
  const count=el(side,'p')
  const list=el(side,'div','','list');list.id='list'
  function filter(k,v){
   s[k]=v;draw();list.scrollTop=0
   if(small.matches)grid.classList.add('browse')
  }
  const prop=select(filters,'属性',['全部属性',...issues.map(x=>x.property)],s.prop,v=>filter('prop',v))
  const state=select(filters,'状态',['全部状态',...issues.map(status),s.state],s.state,v=>filter('state',v))
  btn(filters,'清除',()=>{s.prop=prop.value='全部属性';filter('state',state.value='全部状态')})
  function draw(){
   const items=issues.filter(x=>(s.prop==='全部属性'||s.prop===x.property)&&(s.state==='全部状态'||s.state===status(x)))
   list.replaceChildren();right.replaceChildren()
   count.textContent='问题清单 · '+items.length+' / '+issues.length
   const buttons=[]
   function pick(x,keyboard=false){
    s.id=x.id;grid.classList.remove('browse')
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(items[j]===x)))
    const j=items.indexOf(x),b=buttons[j]
    if(keyboard){b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'})}
    right.replaceChildren()
    const bar=el(right,'div','','bar')
    const back=btn(bar,'返回清单',()=>{grid.classList.add('browse');b.focus()},'back')
    const next=idx=>{pick(items[idx]);$('heading').focus({preventScroll:true});buttons[idx].scrollIntoView({block:'nearest'})}
    el(bar,'strong',x.region+' · '+status(x),'grow')
    btn(bar,'上一项',()=>next(j-1)).disabled=!j
    btn(bar,'下一项',()=>next(j+1)).disabled=j===items.length-1
    const title=el(right,'h2',x.component+' · '+x.property);title.id='heading';title.tabIndex=-1
    if(row.local)el(right,'small',x.basis)
    el(right,'p',x.summary,'lead')
    el(right,'p',[x.impact,x.action].filter(Boolean).join(' '))
    if(small.matches&&document.activeElement===b)back.focus()
    controls(right,x)
    compare(right,x,row,issues.indexOf(x)+1)
    const more=details(right,'依据与原始证据')
    el(more,'p',[x.source,x.basis,x.remaining].filter(Boolean).join(' · '))
    el(more,'p','原图位置：设计 '+(x.design||'未知')+'　开发 '+(x.actual||'未知')+'　容差 '+(x.tolerance??'未知'))
    el(more,'p',[...x.taskIds,...x.memberIds,...x.targets].join(' · '))
    for(const id of x.evidenceIds)link(more,row.runtime?row.image:links.raw+'#'+id,id)
   }
   let region=''
   for(const [j,x] of items.entries()){
    if(x.region!==region)el(list,'h3',region=x.region)
    const b=btn(list,'',()=>pick(x),'issue');buttons.push(b)
    el(b,'strong',x.component+' · '+x.property)
    el(b,'span',x.summary,'short');el(b,'small',status(x))
    b.onkeydown=e=>{
     const n=j+({ArrowDown:1,ArrowUp:-1}[e.key]??0)
     if(n!==j&&items[n]){e.preventDefault();pick(items[n],true)}
    }
   }
   if(items.length)pick(items.find(x=>x.id===s.id)||items.find(x=>x.state==='需补信息')||items.find(x=>x.state==='待核')||items[0])
   else{
    grid.classList.remove('browse')
    btn(right,'返回清单',()=>{grid.classList.add('browse');prop.focus()},'back')
    el(right,'h2',issues.length?'没有匹配项':!registered||coverage.unread?'检视未完成':'已检范围未发现待核项')
    compare(right,{},row,0)
   }
   const detail=details(right,'页面记录与报告入口')
   link(detail,links.review,'单页复核');link(detail,links.raw,'原始报告');link(detail,links.tasks,'任务页')
   el(detail,'p',row.limits.join('；'))
   el(detail,'p','已读 '+coverage.seen+' · 未读 '+coverage.unread+' · 未归类任务 '+coverage.unassigned+' · 覆盖缺口 '+coverage.gaps)
   el(detail,'p',row.run+' · '+row.source+' · '+row.plan+' · 旧事件 '+row.previous)
   for(const p of proofs){
    const line=el(detail,'p',p.id+(row.unread.includes(p.id)?' 未读 ':' 已读 '))
    for(const [k,f] of Object.entries(p.files))link(line,row.prefix+f,{design:'设计',actual:'开发',diff:'差图'}[k])
   }
  }
  draw();list.scrollTop=s.scroll
  if(focus)scrollTo(0,s.top)
 }
 function compare(parent,x,row,number){
  if(row.runtime){
   const r=x.result,old=row.comparisons?.[x.id]
   if(old)el(parent,'strong',old.status)
   if(r&&!row.local)el(parent,'p',[r.section,r.quote].filter(Boolean).join(' · '))
   if(!row.image)return
   const rect=[0,0,...row.size]
   const box=r?.box?.map(n=>n*row.dpr)
   const files={actual:row.image}
   if(old?.before)files.design=old.before
   const proof={id:'view',files,actual:rect,design:rect}
   return compare(parent,{actual:box,design:old?.box?.map(n=>n*row.dpr)},{
    registered:true,inputs:{design:{}},proofs:[proof],overview:['view'],prefix:'',single:!files.design,history:!!files.design
   },number)
  }
  const find=id=>row.proofs.find(p=>p.id===id)
  const p=find(x.context)||find(row.overview[0])||find(x.evidenceIds?.[0])
  if(!p)return el(parent,'p','无可用证据，请补图。')
  const linked=row.registered&&row.overview.includes(p.id)
  const bar=el(parent,'div','','bar')
  el(bar,'small',!linked?'仅并排参考':row.inputs.design.scale?'同尺度':'原像素参考','grow')
  window.onresize=null
  if(!linked){
   const strip=el(parent,'div','','strip')
   for(const k of ['design','actual']){
    const fig=el(strip,'div')
    const title=k==='actual'?'开发截图':'设计稿'
    if(p.files[k]){
     link(fig,row.prefix+p.files[k],title)
     const img=el(fig,'img','','ref');img.alt=title;img.src=row.prefix+p.files[k]
     img.onerror=()=>el(fig,'p','图片不可读')
    }else el(fig,'p',title+'缺失')
   }
   return
  }
  const boxes=[x.design,x.actual].filter(Boolean)
  let mode='并排',markers=!!boxes.length,full=!markers
  const local={zoom:1,x:0,y:0},whole={...local}
  const active=()=>full?whole:local
  if(markers){
   const switcher=btn(bar,'全图',()=>{full=!full;switcher.textContent=full?'局部':'全图';paint()})
   const toggle=btn(bar,'隐藏标注',()=>{markers=!markers;toggle.textContent=markers?'隐藏标注':'显示标注';paint()})
  }
  function zoom(factor){
   const a=active();a.zoom=Math.max(.5,Math.min(16,a.zoom*factor));paint()
  }
  btn(bar,'缩小',()=>zoom(.5));btn(bar,'放大',()=>zoom(2))
  btn(bar,'复位',()=>{Object.assign(active(),{zoom:1,x:0,y:0});paint()})
  const labels=row.history?{design:'修前',actual:'修后'}:row.single?{actual:'开发截图'}:{design:'设计稿',actual:'开发截图',diff:'差异图'}
  if(!row.single)select(bar,'视图',['并排',labels.design,labels.actual,...(p.files.diff?['差异图']:[])],mode,v=>{mode=v;mount()})
  const strip=el(parent,'div','','strip');strip.tabIndex=0;strip.setAttribute('aria-label','对照图')
  let panes=[],ratio=1,drag
  function paint(){
   if(!strip.isConnected||!panes.length)return
   const scope=full?[p.design,p.actual]:boxes
   const low=k=>Math.min(...scope.map(b=>b[k])),high=k=>Math.max(...scope.map(b=>b[k]+b[k+2]))
   const pad=full?0:36,a=active()
   const width=panes[0].node.clientWidth,height=panes[0].node.clientHeight
   ratio=Math.min(width/(high(0)-low(0)+2*pad),height/(high(1)-low(1)+2*pad))*a.zoom
   const dx=width/2-((high(0)+low(0))/2+a.x)*ratio,dy=height/2-((high(1)+low(1))/2+a.y)*ratio
   function place(n,[l,t,w,h]){
    Object.assign(n.style,{left:dx+l*ratio+'px',top:dy+t*ratio+'px',width:w*ratio+'px',height:h*ratio+'px'})
   }
   for(const {img,mark,k} of panes){
    place(img,p[k]||p.design)
    const target=row.history?x[k]:x[k]||x.actual
    mark.hidden=!markers||!target
    if(!mark.hidden)place(mark,target)
   }
  }
  function mount(){
   strip.replaceChildren();panes=[]
   for(const [k,label] of Object.entries(labels)){
    if(mode==='并排'?k==='diff':mode!==label)continue
    const fig=el(strip,'div');el(fig,'h3',label)
    const node=el(fig,'div','','pane'),img=el(node,'img'),mark=el(node,'div','','mark')
    el(mark,'span',number);img.alt=label;img.draggable=false
    img.onerror=()=>{if(img.isConnected){mark.remove();img.remove();el(node,'p','证据不可读，请重新取得','notice')}}
    img.src=row.prefix+p.files[k];panes.push({img,node,k,mark})
   }
   paint()
  }
  strip.onwheel=e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();zoom(e.deltaY<0?1.25:.8)}
  strip.onpointerdown=e=>{drag=[e.clientX,e.clientY];strip.setPointerCapture(e.pointerId)}
  strip.onlostpointercapture=()=>drag=null
  strip.onpointermove=e=>{
   if(!drag||!ratio)return
   active().x+=(drag[0]-e.clientX)/ratio;active().y+=(drag[1]-e.clientY)/ratio
   drag=[e.clientX,e.clientY];paint()
  }
  strip.onkeydown=e=>{
   if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.5:2)
   if(e.key.startsWith('Arrow')){
    e.preventDefault()
    active()[['ArrowUp','ArrowDown'].includes(e.key)?'y':'x']+=(['ArrowUp','ArrowLeft'].includes(e.key)?-30:30)/ratio;paint()
   }
  }
  mount()
  window.onresize=paint
 }
 rows.forEach((r,i)=>{
  const t=btn(tabs,r.name+' · '+r.label,()=>open(i,true))
  t.id='tab'+i;t.setAttribute('role','tab');t.setAttribute('aria-controls','body')
  t.onkeydown=e=>{
   const k={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:rows.length-1}[e.key]
   if(Number.isInteger(k)){e.preventDefault();open((k+rows.length)%rows.length,true)}
  }
 })
 counts()
 if(rows.length)open(Math.max(0,rows.findIndex(r=>r.issues?.some(x=>['待核','需补信息'].includes(x.state)))<0?rows.findIndex(r=>r.dual):rows.findIndex(r=>r.issues?.some(x=>['待核','需补信息'].includes(x.state)))))
 else el(body,'p','没有可检视页面，请查看输入记录。')
}
