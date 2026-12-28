import fs from 'node:fs'
import path from 'node:path'
import {PNG} from 'pngjs'
const [flag,out,...extra]=process.argv.slice(2)
if(flag!=='--out'||!out||extra.length||fs.realpathSync(path.dirname(out))!==path.resolve(path.dirname(out)))throw Error('use --out NEW')
fs.mkdirSync(out,{mode:0o700})
const save=(name,data)=>fs.writeFileSync(path.join(out,name),data,{flag:'wx',mode:0o600})
const marks={2:['111','001','111','100','111'],7:['111','001','010','010','010']}
for(const [file,n,x,y,pos,height] of [
  ['design',2,334,82,72,320],['actual',7,298,130,72,320],['tail',7,298,130,72,496],
  ['reverse',7,60,130,446,320],['variant',2,96,82,446,320]]){
  const image=new PNG({width:600,height})
  image.data.fill(255)
  function fill(x,y,w,h,color){
    for(let i=y;i<y+h;i++)for(let j=x;j<x+w;j++)image.data.writeUInt32BE(color,4*(i*600+j))
  }
  fill(x,y,180,94,0x09685bff)
  marks[n].forEach((line,i)=>[...line].forEach((bit,j)=>{
    if(bit==='1')fill(pos+j*24,94+i*24,24,24,0x183062ff)
  }))
  if(height>320)fill(50,370,500,60,0xed7f45ff)
  save(file+'.png',PNG.sync.write(image))
}
for(const [name,a,b] of [['task','design','actual'],['same','design','design'],['tail','design','tail'],['scale','design','actual'],['variant','reverse','variant']]){
  save(name+'.json',JSON.stringify({schema:'ux-check/task@1',design:{file:a+'.png',scale:1},actual:{file:b+'.png',scale:name==='scale'?2:1}}))
}
