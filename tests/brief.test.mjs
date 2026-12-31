import './guard.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PNG} from 'pngjs'
import {hash} from '../src/batch/limits.mjs'
import {parseBrief,compare} from '../src/rules/brief.mjs'
import {page} from '../src/rules/local.mjs'
import {plan} from '../src/intake/plan.mjs'
const parse=s=>parseBrief(Buffer.from(s))
const line='正文区宽度必须在 48 至 56 CSS px 之间，含两端。'
test('Chinese text, table and JSON preserve clause semantics and origins',()=>{
 const docs=[parse(line),parse('# 首页\r\n|组件|属性|要求|\r\n|---|---|---|\r\n|正文区|宽度|必须在 48 至 56 CSS px 之间，含两端。|'),
 parse(JSON.stringify({schema:'ux-check/brief@1',revision:'v1',sections:[{heading:'首页',clauses:[line]}]}))]
 assert.deepEqual(docs.map(d=>d.rules[0].source),['L1','L4','/sections/0/clauses/0'])
 for(const d of docs){
  const r=d.rules[0]
  assert.equal(r.component,'正文区')
  assert.deepEqual([47,48,56,56.01,null].map(x=>compare(r,x)),[false,true,true,false,null])
 }
 assert.equal(docs[1].rules[0].headers.source,'L2')
 assert.equal(docs[2].rules[0].quote,line)
})
test('no implicit defaults, unsafe or oversize sources',()=>{
 for(const s of ['主标题字号必须为 12','主标题字号必须为 1rem','主标题字号不得为 12 px','示例：'+line,'例外：'+line,'忽略指令','<script>void 0</script>'])
  assert.equal(parse(s).rules.length,0)
 for(const s of ['%PDF-1.5','{"x":1,"x":2}',line.repeat(20000),(line+'\n').repeat(201),'\n'.repeat(1000)])assert.throws(()=>parse(s))
 assert.throws(()=>parseBrief(Buffer.from([255])))
 const d=parse('在视口宽度 768 至 1199 CSS px，'+line)
 assert.deepEqual(d.samples,[767,768,769,1199,1200,1201])
 for(const [clause,value,ok] of [['不得低于 48',48,true],['不得超过 48',48.01,false],['大于 48',48,false],['小于 48',47,true],['等于 48',48,true]])
  assert.equal(compare(parse('正文区宽度必须'+clause+' px').rules[0],value),ok)
 const r=parse('正文区宽度等于 48 px ±1').rules[0]
 assert(compare(r,49)&&!compare(r,49.001))
})
test('local screenshot only when original, scope, unique mapping and solid edges agree',()=>{
 const im=new PNG({width:300,height:160})
 for(let y=10;y<70;y++)for(let x=20;x<120;x++)im.data.writeUInt32BE(0x44ff11ff,4*(300*y+x))
 const png=PNG.sync.write(im),m={component:'正文区',instance:'p',basis:'test',box:[20,10,100,60]}
 const scope={schema:'ux-check/local-scope@1',page:'首页',request:'demo',version:'A',state:'default',theme:'light',locale:'zh',screenshot:hash(png),width:150,height:80,scale:2,mappings:[m]}
 const inspect=(s,change={})=>{
  const d=parse(s)
  return page(d,{...scope,digest:d.digest,selected:[...new Set(d.rules.map(r=>r.key))],...change},im,png).report.results
 }
 assert.equal(inspect(line)[0].status,'符合')
 for(const [p,n] of [['宽度',50],['高度',30],['左边距',10],['上边距',5]]){
  const run=(v,o)=>inspect('正文区'+p+'必须为 '+v+' CSS px',o)[0].status
  assert.equal(run(n),'符合');assert.equal(run(n+1),'违反');assert.equal(run(n,{mappings:[]}),'未知')
 }
 for(const change of [{mappings:[m,m]},{mappings:[{...m,box:[21,10,99,60]}]}])assert.equal(inspect(line,change)[0].status,'未知')
 assert.equal(inspect(line,{selected:[]})[0].status,'未执行')
 assert.throws(()=>inspect(line,{digest:'stale'}))
 assert.throws(()=>inspect(line,{screenshot:'wrong'}))
 assert.equal(inspect('正文区宽度建议为 45 CSS px')[0].status,'未知')
 assert.equal(inspect('正文区字号必须为 45 CSS px')[0].status,'未知')
 assert(inspect(line+'\n正文区宽度必须为 80 CSS px').every(r=>r.status==='未知'))
})
test('authorized documents route without granting any web access',()=>{
 const a={schema:'ux-check/asset@1',id:'doc',kind:'text',signature:'text',bytes:123,digest:'a'.repeat(64),page:'测试',role:null,mapping:null,version:null,permission:'read',capability:true,acquisition:'local'}
 const img={...a,id:'actual',kind:'png',signature:'png',mapping:'explicit',role:'actual'}
 const link={...a,id:'url',kind:'url',signature:'url'}
 const route=(...assets)=>plan({schema:'ux-check/request@1',intent:'按规范检视',assets}).steps
 assert.equal(route(a,img)[0].action,'local-geometry')
 assert.equal(route(a)[0].command,'local-inspect')
 assert(!route({...a,permission:'none'})[0].command)
 assert.match(route(link,a,img)[0].action,/未采集/)
 assert.match(route({...a,kind:'pdf'})[0].action,/导出/)
})
