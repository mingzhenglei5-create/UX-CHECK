const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const format=v=>typeof v==='number'?Number(v.toFixed(2)):Array.isArray(v)?v.join(', '):v??'未测';
const dump=v=>'<pre>'+esc(JSON.stringify(v,(_,x)=>typeof x==='number'?format(x):x,2))+'</pre>';
const labels={x:'横向位置',y:'纵向位置',width:'宽度',height:'高度',fill:'填色',gap0:'水平间距',gap1:'垂直间距',
  block:'色块',line:'细线',text:'文字',pixels:'未解释像素',edge:'边缘微变',content:'内容',pair:'框选'};
const states={differences:'发现偏差',review:'需要核实',no_findings_in_scope:'已检范围内未发现偏差',unknown:'无法判断',
  comparable:'共同范围可比',partial:'部分可比',not_comparable:'不可比，请补齐同状态、同主题、同栅格截图'};
export function html(r){
  const c=r.counts;
  function proof(e){
    return '<section id="'+e.id+'"><h3>'+e.id+' · '+esc(e.mode)+'</h3><p>设计 ['+e.design+']　实现 ['+e.actual+
      '] · 图像 px · '+(e.compared?'局部左上对齐 '+e.compared.join(' × ')+'，原始 / 辅助 '+e.raw+' / '+e.filtered:'仅并排，无差图')+
      '</p><div class="images">'+Object.entries(e.files).map(([k,file])=>'<figure><figcaption>'+
      ({design:'设计',actual:'实现',diff:'差异'})[k]+'</figcaption><a href="'+file+'"><img loading="lazy" alt="'+k+'" src="'+file+'"></a></figure>').join('')+'</div></section>';
  }
  const sections=[['deviation','优先修正'],['review','需要核实'],['unassessed','未覆盖'],['explained','已说明']];
  const links=f=>f.evidenceIds.map(id=>'<a href="#'+id+'">'+id+'</a>').join(' ')||'证据不足，需补图';
  function group(g){
    const items=g.memberIds.map(id=>r.findings.find(f=>f.id===id));
    const first=items[0];
    const rows=items.map(f=>{
      const details=f.measurementIds.map(id=>{
        const m=r.measurements.find(x=>x.id===id);
        return '['+m.design+'] → ['+m.actualBox+'] · '+format(m.expected)+' → '+format(m.actual)+
          '；差 '+format(m.delta)+' '+m.unit+'，扣位移后 '+format(m.residual)+'，容差 '+m.tolerance+' · '+m.method;
      }).join(' ');
      return '<li>'+esc(f.id+' '+(f.targetIds||[]).join(' / ')+' '+details)+' '+links(f)+'</li>';
    });
    return '<details><summary>'+esc(g.id+' · '+labels[first.kind]+' · '+first.reason+' ('+items.length+')')+
      '</summary><p>'+esc(first.nextAction)+'。可能影响：'+(first.kind==='fill'?'层级辨识':'排列、可见范围或对应关系')+
      '。逐项核对，不代表已确认根因。</p><ul>'+rows.join('')+'</ul></details>';
  }
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; img-src &apos;self&apos; file:; style-src &apos;unsafe-inline&apos;">'+
    '<title>UX Check · 本地证据</title><style>body{font:16px/1.6 system-ui;color:#18252b;max-width:1120px;margin:auto;padding:4%;overflow-wrap:anywhere}h1{font-size:26px}h2{margin-top:32px}a{color:#085b97}summary{cursor:pointer;font-weight:600}section,details{border-top:1px solid #cad5d8;padding:14px 0}.images{display:flex;gap:12px}figure{margin:0;flex:1;min-width:0}img{max-width:100%;height:auto}pre{white-space:pre-wrap;background:#f3f6f7;padding:14px}small{color:#47595c}@media(max-width:680px){.images{display:block}}</style>'+
    '<small>UX Check · 本地私有，分享前复核 · '+r.runId+'</small><h1>'+states[r.outcome]+' · '+states[r.comparison]+'</h1>'+
    '<p>'+r.inputs.scope+' · 共同区 '+(r.coverage.common?.join(', ')??'无')+' · 矩形与间距 · 文字 '+esc(r.capabilities.ocr.design.status)+' · 填色 '+esc(r.capabilities.color)+'</p>'+
    '<p>'+esc(r.coverage.notes.join('；')+' '+r.coverage.reasons.join(' / '))+'</p><b>偏差 '+c.deviationGroups+' 组　待核 '+c.reviewGroups+' 组 / '+c.reviewMembers+' 项　覆盖缺口 '+c.coverageGaps+'</b>'+
    sections.map(([status,title],i)=>(i===1?(r.questions||[]).filter(q=>q.memberIds.length>1).map(q=>
      '<h2>共同确认对应关系</h2><p>'+esc(q.requestedInput)+' · '+esc(q.memberIds.join(' / '))+' '+links(q)+'</p>').join(''):i===2?'<h2>双侧未配与余量</h2><p>设计 '+format(c.unmatchedDesign)+' · 实现 '+format(c.unmatchedActual)+'</p>'+dump(r.coverage.gaps):'')+
      '<h2>'+title+'</h2>'+ (r.groups.filter(g=>g.status===status).map(group).join('')||'无')).join('')+
    (r.retest?'<h2>复验</h2>'+dump(r.retest):'')+'<h2>原图与局部证据</h2>'+r.evidence.map(proof).join('')+
    '<details><summary>完整诊断与候选轨迹</summary>'+dump(r)+'</details></html>';
}
