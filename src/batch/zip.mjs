import {crc32,createInflateRaw} from 'node:zlib'
import {pipeline} from 'node:stream/promises'
import {Writable} from 'node:stream'
import {cap,check,bound,local,component} from './limits.mjs'

const requireZip=(v,code='ARCHIVE')=>check(v,code)
const decode=b=>new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(b)
const nested=/\.(zip|jar|apk|ipa|7z|rar|tar|tgz|gz|bz2|xz|zst|cab|war|ear|docx|xlsx|pptx)$/i
function nameOf(lib,raw,extra,utf){
 bound(raw.length,cap.name)
 const fields=lib.parseExtraFields(extra)
 requireZip(fields.reduce((s,f)=>s+4+f.data.length,0)===extra.length)
 let unicode
 for(const {id,data} of fields){
  requireZip([0x5455,0x7875,0x7855,0x000a,0x7075,0x5855].includes(id),'EXTENSION')
  if(id!==0x7075)continue
  requireZip(!unicode&&data.length>5&&data[0]===1&&data.readUInt32LE(1)===crc32(raw),'ENCODING')
  bound(data.length-5,cap.name)
  unicode=decode(data.subarray(5))
 }
 const literal=decode(raw)
 // Without the UTF flag accept only canonical UTF-8, never a locale guess.
 requireZip(Buffer.from(literal).equals(raw),'ENCODING')
 function parts(s){
  const a=s.split('/')
  if(a.at(-1)==='')a.pop()
  requireZip(a.length>0,'PATH')
  return a.map(component).join('/')+(s.endsWith('/')?'/':'')
 }
 const name=parts(literal)
 if(unicode)requireZip(parts(unicode)===name&&(!utf||unicode===literal),'ENCODING')
 return name
}
function directory(b){
 bound(b.length,cap.archive)
 const pos=b.lastIndexOf(Buffer.from([80,75,5,6]))
 requireZip(pos>=0&&pos+22+b.readUInt16LE(pos+20)===b.length)
 const n=b.readUInt16LE(pos+10),size=b.readUInt32LE(pos+12),offset=b.readUInt32LE(pos+16)
 requireZip(b.readUInt32LE(pos+4)===0&&n===b.readUInt16LE(pos+8)&&offset+size===pos)
 bound(n,cap.entries);bound(size,cap.directory)
 return {n,offset,pos}
}
function descriptor(b,e,end,next){
 if(!(e.generalPurposeBitFlag&8))return requireZip(end===next)
 if(next-end===16){requireZip(b.readUInt32LE(end)===0x08074b50);end+=4}
 requireZip(end+12===next&&[e.crc32,e.compressedSize,e.uncompressedSize].every((n,i)=>b.readUInt32LE(end+4*i)===n))
}
export function ratio(size,packed){
 bound(size,cap.total)
 check(size<=packed*cap.ratio,'RATIO')
}
function isArchive(b){
 return /^(504b(0304|0506|0708)|377abcaf271c|526172211a07|1f8b|425a68|fd377a585a00|28b52ffd|4d534346)/.test(b.subarray(0,8).toString('hex'))||b.toString('ascii',257,262)==='ustar'
}
export async function enumerate(buffer,consume){
 let lib
 try{
  const f=local('yauzl')
  local('pend',f)
  lib=await import('yauzl')
 }catch{check(false,'ZIP_DEPENDENCY')}
 const until=Date.now()+cap.archiveMs
 const {n,offset,pos}=directory(buffer)
 const zip=await lib.fromBufferPromise(buffer,{decodeStrings:false,autoClose:false})
 const entries=[],types=new Map()
 let cursor=offset,total=0,packed=0
 try{
  requireZip(zip.entryCount===n)
  for await(const e of zip.eachEntry()){
   check(Date.now()<=until,'ZIP_TIMEOUT')
   bound(e.fileNameLength,cap.name)
   requireZip(cursor+46<=pos&&buffer.readUInt16LE(cursor+34)===0)
   cursor+=46+e.fileNameLength+e.extraFieldLength+e.fileCommentLength
   requireZip(cursor<=pos)
   const flag=e.generalPurposeBitFlag,method=e.compressionMethod
   requireZip([0,8].includes(method)&&!(flag&~(method===8?0x80e:0x808))&&e.versionNeededToExtract<=20,'METHOD')
   const h=await zip.readLocalFileHeaderPromise(e)
   for(const k of ['versionNeededToExtract','compressionMethod','generalPurposeBitFlag','lastModFileTime','lastModFileDate'])requireZip(h[k]===e[k])
   for(const k of ['crc32','compressedSize','uncompressedSize'])requireZip(h[k]===e[k]||((flag&8)&&h[k]===0))
   requireZip(e.fileNameRaw.equals(h.fileName))
   const name=nameOf(lib,e.fileNameRaw,e.extraFieldRaw,flag&0x800)
   requireZip(nameOf(lib,h.fileName,h.extraField,flag&0x800)===name,'ENCODING')
   const dir=name.endsWith('/'),kind=(e.externalFileAttributes>>>16)&0xf000
   requireZip(!kind||kind===(dir?0x4000:0x8000),'TYPE')
   requireZip(!(e.externalFileAttributes&0x408)&&(!(e.externalFileAttributes&16)||dir)&&(!dir||!e.uncompressedSize),'TYPE')
   const parts=name.replace(/\/$/,'').split('/')
   for(let i=1;i<=parts.length;i++){
    const key=parts.slice(0,i).join('/').toUpperCase(),folder=i<parts.length||dir
    requireZip(!types.has(key)||types.get(key)===folder,'TYPE')
    types.set(key,folder)
   }
   requireZip(dir||!nested.test(name),'NESTED')
   bound(e.uncompressedSize,cap.member)
   ratio(e.uncompressedSize,e.compressedSize)
   total+=e.uncompressedSize;packed+=e.compressedSize
   bound(total,cap.total)
   entries.push({e,h,name,dir})
  }
  ratio(total,packed)
  requireZip(cursor===pos&&entries.length===n)
  const physical=entries.toSorted((a,b)=>a.e.relativeOffsetOfLocalHeader-b.e.relativeOffsetOfLocalHeader)
  requireZip((physical[0]?.e.relativeOffsetOfLocalHeader??offset)===0)
  for(const [i,{e,h}] of physical.entries()){
   const end=h.fileDataStart+e.compressedSize,next=physical[i+1]?.e.relativeOffsetOfLocalHeader??offset
   requireZip(end<=next)
   descriptor(buffer,e,end,next)
  }
  let actual=0
  for(const {e,name,dir} of entries){
   const remaining=until-Date.now()
   check(remaining>0,'ZIP_TIMEOUT')
   const stream=await zip.openReadStreamPromise(e,{decodeFileData:false})
   const inflater=e.compressionMethod===8?createInflateRaw():null
   let size=0,crc=0
   const data=Buffer.alloc(e.uncompressedSize)
   const sink=new Writable({write(chunk,encoding,done){
    if(size+chunk.length>data.length||actual+chunk.length>cap.total)return done(Error('size'))
    chunk.copy(data,size);size+=chunk.length;actual+=chunk.length
    crc=crc32(chunk,crc);done()
   }})
   try{
    await pipeline([stream,...inflater?[inflater]:[],sink],{signal:AbortSignal.timeout(Math.min(remaining,cap.streamMs))})
   }catch(err){check(false,err.name==='AbortError'?'ZIP_TIMEOUT':'STREAM')}
   requireZip(!inflater||inflater.bytesWritten===e.compressedSize)
   requireZip(size===e.uncompressedSize&&crc===e.crc32,'CRC')
   requireZip(!isArchive(data),'NESTED')
   await consume(name,data,dir,e.fileNameRaw.toString('base64'),{flags:e.generalPurposeBitFlag,method:e.compressionMethod,attributes:e.externalFileAttributes})
   check(Date.now()<=until,'ZIP_TIMEOUT')
  }
  requireZip(actual===total)
 }finally{zip.close()}
}
