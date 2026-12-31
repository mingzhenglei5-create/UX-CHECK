import {bound,check,hash,object,plain} from '../batch/limits.mjs'

// JSON.parse validates grammar. Scan keys before accepting its last-value semantics.
export function strict(text){
 const value=JSON.parse(text),stack=[]
 for(const m of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)){
  const token=m[0]
  if(token==='{'||token==='['){stack.push(new Set());bound(stack.length,8)}
  else if(token==='}'||token===']')stack.pop()
  else if(/^\s*:/.test(text.slice(m.index+token.length))){
   const key=JSON.parse(token),keys=stack.at(-1)
   check(!keys.has(key),'DUPLICATE_KEY')
   keys.add(key)
  }
 }
 return value
}
const properties={宽度:'width',高度:'height',左边距:'left',上边距:'top',字号:'fontSize',行高:'lineHeight',字距:'letterSpacing',圆角:'radius'}
const clause=/^([\p{L}\p{N}_.·-]{1,64}?)\s*(左边距|上边距|宽度|高度|字号|行高|字距|圆角)\s*(必须|应当|建议|推荐)?\s*(不得超过|不得低于|不少于|不超过|至少|至多|大于|小于|等于|为|在|=|≥|≤)\s*(\d{1,6}(?:\.\d{1,6})?)(?:\s*(?:至|到|–)\s*(\d{1,6}(?:\.\d{1,6})?))?\s*(CSS\s*px|px|像素)(?:\s*(?:之间)?[，,]?\s*(含两端)|\s*±\s*(\d{1,6}(?:\.\d{1,6})?))?[。.]?$/u
const modes={不得超过:'le',不得低于:'ge',不少于:'ge',不超过:'le',至少:'ge',至多:'le',大于:'gt',小于:'lt',等于:'eq',为:'eq',在:'range','=':'eq','≥':'ge','≤':'le'}
function condition(sentence){
 const m=clause.exec(sentence.trim())
 if(!m)return null
 const [,component,p,level,verb,a,b,unit,inclusive,tol]=m,op=modes[verb]
 if(/不|建议|推荐|禁止|示例|例外|不应|不得|无需|可以|如果|当|仅|必须|除外|例如|不必|避免|不宜/.test(component))return null
 if((op==='range')!==!!b||!!b!==!!inclusive||b&&+b<+a||tol&&op!=='eq')return null
 const strength=['建议','推荐'].includes(level)?'advisory':level||['不得超过','不得低于','等于','='].includes(verb)?'required':'uncertain'
 return {component,property:properties[p],strength,op,a:+a,b:b?+b:null,unit:unit.startsWith('CSS')?'css-px':'image-px',rawUnit:unit,
  tolerance:tol?+tol:0,basis:tol?'explicit':'exact-boundary'}
}
export function parseBrief(bytes){
 bound(bytes.length,1e6)
 const text=new TextDecoder('utf8',{fatal:true}).decode(bytes),lines=text.split(/\r\n?|\n/)
 bound(lines.length,1000)
 check(!text.trimStart().startsWith('%PDF')&&!text.includes('\0'),'EXPORT_TEXT')
 const digest=hash(bytes),rules=[],gaps=[],breakpoints=new Set()
 const add=(quote,source,heading,paragraph=quote,headers=null)=>{
  check(plain(quote)&&quote.length<=2000,'LINE')
  const scope={source,heading,quote,headers}
  const exempt=/例外|除外|示例|举例|例如|豁免|样例/.test(heading+' '+paragraph)
  const prefix=/^在视口宽度\s*(\d{1,5})\s*至\s*(\d{1,5})\s*CSS\s*px[，,]\s*/.exec(paragraph)
  const bounds=prefix?[+prefix[1],+prefix[2]]:null
  const c=condition(paragraph.slice(prefix?.[0].length||0))
  if(!c||exempt||bounds&&bounds[0]>bounds[1]){
   gaps.push({...scope,reason:exempt?'示例或例外，需核实适用范围':'语义、单位或比较范围未明确'})
   return
  }
  if(bounds){breakpoints.add(bounds[0]);breakpoints.add(bounds[1]+1)}
  if(/建议|参考|推荐/.test(heading))c.strength='advisory'
  const key=hash(JSON.stringify([heading,c,bounds]))
  rules.push({...scope,...c,bounds,key})
  bound(rules.length,200)
 }
 let revision=null
 if(/^[\[{]/.test(text.trimStart())){
  const data=strict(text)
  object(data,'schema revision sections')
  check(data.schema==='ux-check/brief@1'&&plain(data.revision)&&data.revision.length<=100&&Array.isArray(data.sections))
  revision=data.revision
  data.sections.forEach((s,i)=>{
   object(s,'heading clauses')
   check(plain(s.heading)&&s.heading.length<=200&&Array.isArray(s.clauses))
   s.clauses.forEach((line,j)=>add(line,'/sections/'+i+'/clauses/'+j,s.heading))
  })
 }else{
  const headings=[]
  let headers=null,block=false
  for(const [index,line] of lines.entries()){
   const raw=line.trim(),source='L'+(index+1)
   if(!raw){headers=null;continue}
   check(plain(line)&&line.length<=2000,'LINE')
   if(/^```|^~~~/.test(raw)){block=!block;gaps.push({source,quote:line,reason:'代码标记'});continue}
   if(block){gaps.push({source,quote:line,reason:'代码块未执行'});continue}
   const h=/^(#{1,6})\s+(.+)$/.exec(raw)
   if(h){headings.length=h[1].length-1;headings.push(h[2]);headers=null;continue}
   const heading=headings.filter(Boolean).join(' / ')
   bound(heading.length,500)
   if(raw.startsWith('|')&&raw.endsWith('|')){
    const cells=raw.slice(1,-1).split('|').map(x=>x.trim())
    if(cells.join('|')==='组件|属性|要求'){headers={source,columns:cells};continue}
    if(headers&&cells.length===3&&cells.every(x=>/^:?-{3,}:?$/.test(x)))continue
    if(headers&&cells.length===3){add(line,source,heading,cells.join(' '),headers);continue}
   }
   headers=null
   add(line,source,heading,raw.replace(/^[-*+]\s+/,''))
  }
 }
 const samples=[...new Set([...breakpoints].flatMap(x=>[x-1,x,x+1]).filter(x=>x>0))].sort((a,b)=>a-b)
 return {schema:'ux-check/proposal@1',digest,length:bytes.length,revision,rules,gaps,samples,overBudget:samples.length>12}
}
export function compare(rule,x){
 const {op,a,b,tolerance:t}=rule
 if(!Number.isFinite(x))return null
 return ({eq:Math.abs(x-a)<=t,le:x<=a,ge:x>=a,lt:x<a,gt:x>a,range:x>=a&&x<=b})[op]??null
}
