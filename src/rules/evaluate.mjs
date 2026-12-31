import {check,object,bound,hash,plain} from '../batch/limits.mjs'
const units={lineHeight:'css-px',letterSpacing:'css-px',radius:'css-px',lines:'count',left:'css-px',fontStack:'stack',fontSize:'css-px',fontWeight:'number',width:'css-px',height:'css-px',gap:'css-px',columns:'count',overflowX:'boolean',visible:'boolean',color:'srgb'}
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,80}$/.test(x)
export function evaluate(spec,frame){
 object(spec,'schema revision page state theme rules')
 check(spec.schema==='ux-check/rules@1'&&[spec.page,spec.revision,spec.state,spec.theme].every(key)&&Array.isArray(spec.rules))
 check(spec.rules.length>0)
 bound(spec.rules.length,200)
 for(const r of spec.rules){
  if(r&&typeof r==='object')for(const v of Object.values(r))check(v===null||['number','boolean','string'].includes(typeof v)&&String(v).length<=500)
 }
 const digest=hash(JSON.stringify(spec))
 return spec.rules.map((r,i)=>{
  const out={schema:'ux-check/result@1',revision:spec.revision,source:digest,index:i,actual:null,caseId:frame.id,version:2,environment:frame.id,ruleId:i,operator:'eq'}
  const end=(status,reason)=>({...out,status,reason})
  try{
   object(r,'id component property min max expected tolerance unit section quote approved')
   check(key(r.id)&&key(r.component)&&Object.hasOwn(units,r.property)&&r.unit===units[r.property])
   check(key(r.section)&&typeof r.quote==='string'&&plain(r.quote)&&r.quote.trim()&&r.quote.length<=500&&r.approved===true)
   check(Number.isInteger(r.min)&&Number.isInteger(r.max)&&r.min>=0&&r.min<r.max)
   const numeric=!['srgb','boolean','stack'].includes(r.unit)
   const value=x=>numeric?Number.isFinite(x):r.unit==='stack'?['system-ui','serif'].includes(x):r.unit==='boolean'?typeof x==='boolean':typeof x==='string'&&/^#[0-9a-f]{6}$/.test(x)
   check(value(r.expected)&&Number.isFinite(r.tolerance)&&r.tolerance>=0&&(numeric||r.tolerance===0))
   Object.assign(out,{rule:r.id,component:r.component,property:r.property,unit:r.unit,expected:r.expected,tolerance:r.tolerance,operator:'eq',section:r.section,quote:r.quote,ruleId:r.id,rawUnit:r.unit})
   if(!frame.authorized||!frame.executed)return end('未执行','缺授权或采集失败')
   if(!frame.ready||!Number.isInteger(frame.width)||!frame.state||!frame.theme||frame.page!==spec.page)return end('未知','环境不确定')
   if(frame.width<r.min||frame.width>=r.max||frame.state!==spec.state||frame.theme!==spec.theme)return end('不适用','超出声明范围')
   if(spec.rules.some((a,j)=>j!==i&&a&&(a.id===r.id||a.component===r.component&&a.property===r.property&&a.min<=frame.width&&a.max>frame.width)))return end('未知','重复或范围冲突')
   const hits=frame.targets.filter(t=>t.key===r.component)
   if(hits.length!==1)return end('未知','请提供唯一目标')
   const t=hits[0]
   out.matches=hits.length
   if(!t.stable||!frame.image||!t.box||!Object.hasOwn(t.values,r.property)||!value(t.values[r.property]))return end('未知','需稳定实景与可靠测量')
   out.locator=t.key
   out.actual=t.values[r.property];out.box=t.box;out.image=frame.image
   const ok=numeric?Math.abs(out.actual-out.expected)<=r.tolerance:out.actual===out.expected
   return end(ok?'符合':'违反',ok?'范围内':numeric&&out.actual<out.expected?'偏小':numeric?'偏大':'值不同')
  }catch{return end('未知','需明确规则、单位、容差与批准依据')}
 })
}
