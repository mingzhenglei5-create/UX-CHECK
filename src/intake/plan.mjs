import {object,check,bound} from '../batch/limits.mjs'
// Host metadata only. This planner never acquires an asset or interprets its contents.
export function plan(req){
 object(req,'schema intent assets')
 check(req.schema==='ux-check/request@1'&&typeof req.intent==='string'&&req.intent.length<=512)
 check(Array.isArray(req.assets))
 bound(req.assets.length,128)
 const ids=new Set(),steps=[],groups=new Map(),docs=[]
 for(const a of req.assets){
  object(a,'schema id kind role digest bytes acquisition permission capability mapping page version signature')
  check(a.schema==='ux-check/asset@1'&&typeof a.id==='string'&&/^[\w-]{1,64}$/.test(a.id)&&!ids.has(a.id))
  ids.add(a.id)
  check(['png','zip','markdown','text','rules','pdf','url','designLink','project','parent'].includes(a.kind))
  check(['local','attachment','reference'].includes(a.acquisition)&&['read','observe','none'].includes(a.permission))
  check([null,'design','actual'].includes(a.role)&&[null,'explicit','suffix','conflict'].includes(a.mapping))
  check([a.page,a.version].every(x=>x===null||typeof x==='string'&&/^[\p{L}\p{N} _-]{1,100}$/u.test(x)))
  check(typeof a.capability==='boolean')
  const step=action=>steps.push({ids:[a.id],action})
  const fallback={designLink:'请导出指定版本和节点的授权 PNG 与规则',url:'未采集，请提供授权截图及规范',project:'不执行项目，请提供设备截图',pdf:'请导出可读文本或 JSON',markdown:'仅登记来源，暂不求值',text:'仅登记来源，暂不求值',rules:'未执行规范求值，请提供对应截图'}
  const doc=['markdown','text','rules'].includes(a.kind)
  if(!doc&&fallback[a.kind]){step(fallback[a.kind]);continue}
  if(!a.capability||a.permission==='none'||a.acquisition==='reference'||a.signature!==a.kind||!Number.isSafeInteger(a.bytes)||a.bytes<=0||a.bytes>(doc?1e6:a.kind==='zip'?1e8:a.kind==='png'?25e6:32e6)||typeof a.digest!=='string'||!/^[a-f0-9]{64}$/.test(a.digest)){
   step(a.kind==='zip'?'未取得可核验的 ZIP 原件':'请补授权原件');continue
  }
  if(doc){docs.push(a);continue}
  if(a.kind==='parent'){step('父档待核');continue}
  if(a.kind==='zip'){step('batch-zip');continue}
  if(a.mapping==='conflict'){step('角色冲突，请确认');continue}
  if(req.assets.length===1){step(a.permission==='observe'&&/单图观察/.test(req.intent)?'observe':'目前只有一张图，请补另一侧');continue}
  if(!a.mapping||!a.page||!a.role){step('请确认页面及角色');continue}
  const key=JSON.stringify([a.page.normalize('NFC'),a.version])
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(a)
 }
 for(const d of docs){
  const key=JSON.stringify([d.page?.normalize('NFC'),d.version])
  const g=groups.get(key)
  const actual=g?.filter(x=>x.role==='actual')||[]
  const match=d.page&&d.mapping!=='conflict'&&actual.length===1&&docs.filter(x=>x.page===d.page&&x.version===d.version).length===1
  steps.push({ids:match?[d.id,actual[0].id]:[d.id],action:match?'local-geometry':'仅提取候选，请核适用范围',command:'local-inspect'})
  if(match&&g.length===1)groups.delete(key)
 }
 for(const g of groups.values()){
  const pair=g.length===2&&g[0].role!==g[1].role
  const single=req.assets.length===2&&!req.intent.includes('批量')
  steps.push({ids:g.map(x=>x.id),action:pair?(single?'single':'batch-manifest'):'待配对，请确认版本或缺侧'})
 }
 const intent=/复验/.test(req.intent)||req.assets.some(x=>x.kind==='parent')?'复验需核父档，尚未执行':/导出.*确认/.test(req.intent)?'请核对原报告和用户选中的交付请求':'首检'
 return {schema:'ux-check/plan@1',intent,steps}
}
