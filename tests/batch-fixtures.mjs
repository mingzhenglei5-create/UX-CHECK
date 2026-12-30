import {crc32,deflateRawSync} from 'node:zlib'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'

// Small test writer only. No extraction or production dependencies.
export function archive(rows){
 const local=[],central=[]
 let offset=0
 for(const [name,body=Buffer.alloc(0),cfg={}] of rows){
  const raw=Buffer.from(name),extra=cfg.extra||Buffer.alloc(0),value=Buffer.from(body)
  const flag=(cfg.flag??2048)|(cfg.descriptor?8:0),method=cfg.store?0:8
  const packed=method?deflateRawSync(value):value,crc=cfg.crc??crc32(value)
  const head=Buffer.alloc(30),c=Buffer.alloc(46),tail=Buffer.alloc(cfg.descriptor?16:0)
  head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt16LE(flag,6);head.writeUInt16LE(method,8)
  head.writeUInt32LE(crc,14);head.writeUInt32LE(packed.length,18);head.writeUInt32LE(cfg.size??value.length,22)
  head.writeUInt16LE(raw.length,26);head.writeUInt16LE(extra.length,28)
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(0x314,4);head.copy(c,6,4)
  c.writeUInt32LE(cfg.attr??0,38);c.writeUInt32LE(cfg.offset??offset,42)
  if(cfg.descriptor){tail.writeUInt32LE(0x08074b50);head.copy(tail,4,14,26);head.fill(0,14,26)}
  if(cfg.mismatch)head[8]^=8
  local.push(head,raw,extra,packed,tail);central.push(c,raw,extra)
  offset+=30+raw.length+extra.length+packed.length+tail.length
 }
 const end=Buffer.alloc(22),dir=Buffer.concat(central)
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(rows.length,8);end.writeUInt16LE(rows.length,10)
 end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16)
 return Buffer.concat([...local,dir,end])
}
export function fixture(d){
 return ['demo','board'].flatMap((k,i)=>{
  const t=JSON.parse(fs.readFileSync(d+'/'+k+'/task.json'))
  return ['design','actual'].map((side,j)=>[(j?'开发截图/':'设计稿/')+(i?'设置 页面':'01')+(j?'.PNG':'.png'),
   fs.readFileSync(d+'/'+k+'/'+t[side].file),j?{store:true}:{descriptor:true}])
 })
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [dir,out]=process.argv.slice(2),rows=fixture(dir)
 fs.writeFileSync(out,archive([2,1,0,3].map(i=>rows[i])),{flag:'wx',mode:0o600})
}
