const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const link=(url,label)=>`<a href="${esc(url)}">${esc(label)}</a>`
const css=`*{box-sizing:border-box}body{margin:auto;max-width:1080px;padding:32px 5%;font:16px/1.65 system-ui;color:#132940;overflow-wrap:anywhere}
header,nav,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}header{border-bottom:1px solid #cddbe2;padding-bottom:16px}
strong{color:#086654}a{color:#115fab;text-underline-offset:4px}a:focus-visible,:target{outline:3px solid #cf6105;outline-offset:3px}h1{font-size:28px;margin-bottom:4px}h2{font-size:21px}h3{font-size:17px}
.stats,.pair,.local{display:grid;gap:16px;grid-template-columns:repeat(4,minmax(0,1fr))}.stats{background:#edf6f4;padding:16px;margin:22px 0}.stats b{display:block;font-size:20px}
.pair{grid-template-columns:repeat(2,minmax(0,1fr))}.local{grid-template-columns:repeat(3,minmax(0,1fr));max-width:100%}
figure{margin:0}figcaption,small{color:#455f70;font-size:14px}.canvas{position:relative;outline:1px solid #dce3e9;margin:8px 0}.canvas img{width:100%;display:block}
.crop{overflow:hidden}.crop img{position:absolute;max-width:none}.pin{position:absolute;text-align:center;color:white;background:#993506;font:bold 14px/24px system-ui;width:24px;height:24px;border-radius:50%;box-shadow:0 0 0 2px white;text-decoration:none}
section,article,footer{border-top:1px solid #d4dfe5;margin-top:22px;padding:12px 0}nav{justify-content:flex-start;margin-top:20px}article p{margin:10px 0}summary{cursor:pointer}pre{white-space:pre-wrap}em{font-style:normal;color:#963c14}
@media(max-width:680px){body{padding:16px}.stats{grid-template-columns:1fr 1fr}.pair,.local{grid-template-columns:minmax(0,1fr)}h1{font-size:23px}}`
const labels={design:'设计基准',actual:'开发实现',diff:'差异图'}
function overview(e,cards){
  return '<div class="pair">'+['design','actual'].map(k=>{
    const [x,y,w,h]=e[k]
    const pins=cards.map((c,i)=>{
      if(c.context!==e.id)return ''
      const [l,t]=c[k]
      return '<a class="pin" href="#'+c.id+'" aria-label="查看观察 '+(i+1)+'" style="left:clamp(1px,calc('+100*(l-x)/w+'% - 12px),100% - 25px);top:clamp(1px,calc('+100*(t-y)/h+'% - 12px),100% - 25px)">'+(i+1)+'</a>'
    }).join('')
    return '<figure><figcaption>'+link(e.files[k],labels[k])+' · '+w+' × '+h+'</figcaption><div class="canvas"><img alt="'+labels[k]+'概览" src="'+e.files[k]+'">'+pins+'</div></figure>'
  }).join('')+'</div>'
}
// Same absolute viewport on all three images, never stretch the individual objects.
function crop(c,e){
  const [x,y,w,h]=e.design
  const d=c.design,a=c.actual
  const l=Math.max(x,Math.min(d[0],a[0])-30),t=Math.max(y,Math.min(d[1],a[1])-30)
  const width=Math.min(x+w,Math.max(d[0]+d[2],a[0]+a[2])+30)-l
  const height=Math.min(y+h,Math.max(d[1]+d[3],a[1]+a[3])+30)-t
  const style='width:'+100*w/width+'%;left:'+100*(x-l)/width+'%;top:'+100*(y-t)/height+'%'
  return '<div class="local">'+Object.keys(labels).map(k=>'<figure><figcaption>'+labels[k]+'</figcaption><div class="canvas crop" style="aspect-ratio:'+width+'/'+height+'"><img loading="lazy" style="'+style+'" src="'+e.files[k]+'" alt="'+esc(c.component)+' · '+labels[k]+'"></div></figure>').join('')+'</div><small>同尺度窗口 ['+[l,t,width,height]+'] · '+e.id+' · 未平移对齐</small>'
}
export function page(r,p,s,o){
  const proof=new Map(p.proofs.map(e=>[e.id,e])),task=new Map(p.tasks.map(t=>[t.taskId,t]))
  const routes=new Map(o.cards.flatMap(c=>c.taskIds.map(id=>[id,c.id])))
  const mode={agent:'助手已读证据',machine:'仅机器证据，AI 解读未执行',partial:'AI 解读部分执行'}[o.mode]
  const scope={comparable:'共同范围可比',partial:'部分覆盖，请补齐缺口',not_comparable:'不可比，仅并排展示，请补同条件双图'}[p.comparison]
  const title={differences:'发现可见偏差',review:'存在待核项',unknown:'暂无法判断',no_findings_in_scope:'已检范围内未发现偏差'}[p.outcome]
  const raw=link('report.html','原始检视报告'),back=link('#top','返回总览')
  const tasks=ids=>ids.map(id=>link('#'+id,id)).join(' ')
  const evidence=ids=>ids.map(id=>link('report.html#'+id,id)).join(' ')||'无可靠局部图，需补证'
  const cards=o.cards.map((c,i)=>{
    const j=['x','y','width','height'].indexOf(c.measure)
    const m=j<0?'':'<p>助手补测 · 按双框'+['左缘','顶缘','宽度','高度'][j]+'相减：'+c.actual[j]+' − '+c.design[j]+' = '+(c.actual[j]-c.design[j])+' 图像 px</p>'
    return '<article tabindex="-1" id="'+c.id+'"><small>'+c.id+' · '+(c.kind==='linked'?'关联查阅，不合并决定':'助手独立观察，不计机器命中')+'</small><h2>'+ (i+1)+' · '+esc(c.region)+' · '+esc(c.component)+'</h2>'+
      '<p>'+esc(c.observation)+'</p>'+crop(c,proof.get(c.context))+'<p>设计 ['+c.design+'] → 实现 ['+c.actual+']</p>'+m+
      '<p><strong>可能影响</strong>　'+esc(c.impact)+'</p><p><em>待确认</em>　'+esc(c.question)+'</p><p>关联依据　'+esc(c.basis)+'</p><p>另查　'+esc(c.remaining)+'</p>'+
      '<p>'+tasks(c.taskIds)+'　'+evidence(c.evidenceIds)+'</p>'+back+'</article>'
  }).join('')
  const rows=p.tasks.map(t=>{
    const owner=routes.get(t.taskId)
    const items=s.records.filter(v=>v.taskId===t.taskId).map(v=>{
      const values=(v.values??[]).map(({value:m})=>esc(m.property+'：'+m.expected+' → '+m.actual+' '+m.unit+'，差 '+m.delta+'，容差 '+m.tolerance+'，'+(m.reliable?'可靠':'不可靠'))).join('；')
      return '<p>'+esc(v.id)+' · 机器 '+esc(v.machine)+' · 人工 '+esc(v.decision)+'　'+values+'</p>'
    }).join('')
    return '<article tabindex="-1" id="'+t.taskId+'"><h3>'+link('tasks.html#'+t.taskId,t.taskId)+'　'+esc(t.question)+'</h3>'+items+
      '<p>'+esc(t.requestedInput)+'</p>'+(t.blockers.length||t.gapIds.length?'无法可靠查证，请补图。':'')+evidence(t.evidenceIds)+'　'+link('#'+(owner||'rest'),owner||'尚未归类')+'</article>'
  }).join('')
  const info=p.overview.map(id=>overview(proof.get(id),o.cards)).join('')||'无完整概览，请查原证据。'
  const ledger=p.proofs.map(e=>'<p>'+evidence([e.id])+' → '+tasks(p.tasks.filter(t=>t.evidenceIds.includes(e.id)).map(t=>t.taskId))+' '+o.cards.filter(c=>c.evidenceIds.includes(e.id)).map(c=>link('#'+c.id,c.id)).join(' ')+'</p>').join('')
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; base-uri &apos;none&apos;; img-src &apos;self&apos; file:; style-src &apos;unsafe-inline&apos;"><title>UX Check · 中文可视化复核报告</title><style>'+css+'</style>'+
    '<header id="top"><strong>UX Check　/　设计复核</strong>'+raw+link('tasks.html','原任务索引')+'</header><h1>'+title+' · '+scope+'</h1><em>'+mode+'</em> · 不代表业务通过'+
    '<p>'+esc([...r.coverage.notes,...r.coverage.reasons,...o.limitations].join('；'))+'</p>'+
    '<div class="stats"><div>机器偏差 / 待核<b>'+r.counts.deviationGroups+' / '+r.counts.reviewGroups+' 组</b></div><div>助手观察<b>'+o.cards.length+' 处</b></div><div>未决含缺口<b>'+s.pending.length+' 项</b></div><div>人工记录涉及<b>'+s.records.filter(v=>v.eventId).length+' 项</b></div></div>'+
    '<small>缺口 '+p.gaps.length+' · 坐标 [左, 上, 宽, 高] 为图像 px，测量按标示单位，差值为实现减设计。</small>'+info+
    '<nav>'+o.cards.map((c,i)=>link('#'+c.id,(i+1)+' · '+c.component)).join(' ')+link('#rest','未归类与缺口')+link('#all','全部任务 '+task.size)+'</nav>'+
    (cards||'<p>未列助手观察。以范围、原任务和证据为准。</p>')+
    '<section id="rest"><h2>尚未归类 / 未读证据</h2>'+(tasks(o.unassignedTaskIds)||'无未归类任务')+'<p>未读：'+(o.unreadEvidenceIds.length?evidence(o.unreadEvidenceIds):'无')+'</p><h3>覆盖缺口</h3>'+
    (p.gaps.map(g=>'<p>'+tasks([g.primaryTaskId])+' '+esc(g.gapId)+' '+esc(JSON.stringify(g.detail))+'</p>').join('')||'未记录缺口，不保证组件穷尽')+
    '<p>未处置：'+(tasks([...new Set(s.pending.map(v=>v.taskId))])||'无')+'</p></section>'+
    (r.retest?'<details><summary>复验记录</summary><pre>'+esc(JSON.stringify(r.retest,null,2))+'</pre></details>':'')+
    '<section id="all"><h2>任务与原成员</h2>'+(rows||'无原任务')+'</section><details><summary>从证据反查</summary>'+ledger+'</details><footer>'+back+raw+link('report.json','原始数据')+link('snapshot.json','人工记录')+'</footer></html>'
}
