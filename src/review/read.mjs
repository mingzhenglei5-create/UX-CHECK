import fs from 'node:fs'
import path from 'node:path'
import {hash} from '../io/task.mjs'
import {fileURLToPath} from 'node:url'

// Resolve before loading so a missing installation never uses a parent package.
const unit=fs.realpathSync(fileURLToPath(new URL('../../',import.meta.url)))
let decode
try{
  const local=path.join(unit,'node_modules','pngjs')+path.sep
  if(fs.realpathSync(fileURLToPath(import.meta.resolve('pngjs'))).startsWith(local))
    ({decode}=await import('../io/png.mjs'))
}catch{ /* rejected by copyProofs without disclosing system paths */ }

export function requireThat(value){
  if(!value) throw Error('invalid')
}
export function bytes(file,limit){
  const name=path.resolve(file)
  requireThat(fs.realpathSync(name)===name)
  const st=fs.lstatSync(name)
  requireThat(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=limit)
  const fd=fs.openSync(name,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW)
  try{
    const now=fs.fstatSync(fd)
    requireThat(now.isFile()&&now.ino===st.ino&&now.dev===st.dev&&now.size===st.size)
    const b=Buffer.alloc(st.size)
    requireThat(fs.readSync(fd,b)===b.length)
    return b
  }finally{fs.closeSync(fd)}
}
export const json=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b))
export function source(file){
  const b=bytes(file,32e6),r=json(b)
  requireThat(r.schema==='ux-check/report@1'&&/^[a-f0-9-]{36}$/.test(r.runId))
  requireThat(['comparable','partial','not_comparable'].includes(r.comparison))
  requireThat(['review','unknown','differences','no_findings_in_scope'].includes(r.outcome))
  requireThat(r.policy?.version&&r.inputs?.design?.sha256&&r.inputs.actual?.sha256)
  for(const list of [r.findings,r.candidates,r.groups,r.measurements,r.coverage.gaps,r.evidence,r.matches,r.questions??[]])
    requireThat(Array.isArray(list)&&list.length<=10000)
  const refs=[...r.groups,...r.findings,...r.questions??[],...r.measurements,...r.matches]
  requireThat(refs.reduce((n,t)=>n+['memberIds','evidenceIds','measurementIds','targetIds'].reduce((v,k)=>v+(t[k]?.length??0),0),0)<=50000)
  requireThat(r.findings.length+r.coverage.gaps.length<=3000)
  const n=r.counts
  requireThat(n.reviewMembers===r.findings.filter(x=>x.status==='review').length&&
    n.explained===r.findings.filter(x=>x.status==='explained').length&&
    n.deviationGroups===r.groups.filter(x=>x.status==='deviation').length&&
    n.reviewGroups===r.groups.filter(x=>x.status==='review').length&&n.coverageGaps===r.coverage.gaps.length)
  return {r,digest:hash(b),root:path.dirname(path.resolve(file))}
}

export function copyProofs(root,r,write){
  requireThat(typeof decode==='function')
  let total=0,pixels=0
  const dir=path.join(root,'evidence')
  function absent(f){
    try{fs.lstatSync(f);return false}catch(e){if(e.code==='ENOENT')return true;throw e}
  }
  if(!absent(dir))requireThat(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir)
  return r.evidence.map(e=>{
    requireThat(/^proof-\d+$/.test(e.id))
    const names=r.comparison==='not_comparable'?['design','actual']:['design','actual','diff']
    requireThat(Object.keys(e.files).length===names.length)
    const files={},missing=[]
    for(const name of names){
      const rel='evidence/'+e.id+'-'+name+'.png'
      requireThat(e.files[name]===rel&&/^[a-f0-9]{64}$/.test(e.sha256[name]))
      const f=path.join(root,rel)
      if(absent(f)){missing.push(name);continue}
      const b=bytes(f,25e6)
      total+=b.length
      requireThat(total<=300e6&&hash(b)===e.sha256[name]&&b.length>=24)
      const [w,h]=name==='diff'?e.compared:e[name].slice(2)
      requireThat(w===b.readUInt32BE(16)&&h===b.readUInt32BE(20))
      pixels+=w*h
      requireThat(pixels<=120e6)
      decode(b)
      write(rel,b)
      files[name]=rel
    }
    return {id:e.id,design:e.design,actual:e.actual,files,missing}
  })
}
