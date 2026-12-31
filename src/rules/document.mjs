import {check,hash,plain,bound} from '../batch/limits.mjs'
const pattern=/^(?:- )?(title|grid|badge)\.([a-zA-Z]+) = (-?\d{1,6}(?:\.\d{1,4})?|true|false|system-ui|serif|#[a-f0-9]{6}) (css-px|number|count|boolean|stack|srgb) ±(\d{1,5}(?:\.\d{1,4})?) \[(\d{1,5}),(\d{1,5})\)$/
export function extract(bytes){
 bound(bytes.length,1e6)
 const lines=new TextDecoder('utf-8',{fatal:true}).decode(bytes).split(/\r?\n/)
 const source=hash(bytes),candidates=[],gaps=[]
 bound(lines.length,1000)
 for(const [i,line] of lines.entries()){
  if(!line.trim())continue
  const section='L'+(i+1)
  const m=plain(line)&&line.length<=500&&pattern.exec(line)
  if(!m){gaps.push(section);continue}
  const [,component,property,raw,unit,tol,min,max]=m
  const expected=raw==='true'||raw==='false'?raw==='true':unit==='stack'||raw.startsWith('#')?raw:Number(raw)
  candidates.push({id:section,component,property,expected,unit,tolerance:Number(tol),min:Number(min),max:Number(max),section,quote:line,approved:false})
 }
 bound(candidates.length,200)
 return {source,candidates,gaps}
}
export function approve(doc,confirmation){
 const {source,candidates}=doc
 const {digest,lines,state,revision}=confirmation
 check(source===digest&&Array.isArray(lines)&&lines.length&&new Set(lines).size===lines.length)
 check(['ready','sale'].includes(state)&&typeof revision==='string'&&/^[\w.-]{1,12}$/.test(revision))
 const rules=candidates.filter(x=>lines.includes(x.id)).map(x=>({...x,approved:true}))
 check(rules.length===lines.length)
 return {schema:'ux-check/rules@1',page:'catalog',state,theme:'light',revision:revision+'.'+source,rules}
}
