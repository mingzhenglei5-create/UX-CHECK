import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {bytes,json} from '../review/read.mjs'
import {hash} from '../io/task.mjs'
export {bytes,json,hash}
export const unit=fs.realpathSync(fileURLToPath(new URL('../../',import.meta.url)))
export const cap=Object.freeze({
 manifest:1e6,archive:100e6,directory:4e6,entries:128,name:1024,images:40,jobs:20,
 member:25e6,total:250e6,ratio:200,pixels:160e6,archiveMs:30000,streamMs:8000,
 childMs:90000,batchMs:600000,output:128000,work:2400e6,deliver:1200e6,reserve:8e6,
 readImages:180,readPixels:120e6
})
export function check(test,code='INVALID'){
 if(!test)throw Object.assign(new Error(code),{reason:code})
}
export function bound(n,max,code='LIMIT'){
 check(Number.isSafeInteger(n)&&n>=0&&n<=max,code)
 return n
}
export function object(value,keys){
 check(value&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).every(k=>keys.split(' ').includes(k)),'FIELDS')
}
export function local(name,from=import.meta.url){
 const f=createRequire(from).resolve(name)
 check(fs.realpathSync(f)===f&&f.startsWith(unit+'/node_modules/'+name+'/'),'DEPENDENCY')
 return f
}
export function plain(s){
 return typeof s==='string'&&s.length>0&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2028\u2029]/u.test(s)
}
export function component(s){
 check(plain(s)&&!/[\\/:]/.test(s)&&!/^[\s]|[.\s]$/u.test(s)&&!s.includes('\uFFFD'),'PATH')
 return s.normalize('NFC')
}
export function root(d,writable=false){
 const p=path.resolve(d),s=fs.lstatSync(p)
 check(fs.realpathSync(p)===p&&s.isDirectory()&&!(s.mode&0o022)&&(!writable||s.mode&0o200),'ROOT')
 return p
}
export function snapshot(file,max){
 const s=fs.lstatSync(file)
 bound(s.size,max)
 const b=bytes(file,max),t=fs.lstatSync(file)
 check(s.dev===t.dev&&s.ino===t.ino&&s.ctimeMs===t.ctimeMs&&s.mtimeMs===t.mtimeMs&&t.size===b.length,'CHANGED')
 return b
}
export const save=(f,data)=>fs.writeFileSync(f,Buffer.isBuffer(data)||typeof data==='string'?data:JSON.stringify(data),{mode:0o600,flag:'wx'})
export const mkdir=d=>fs.mkdirSync(d,{mode:0o700})
export const get=(file,max=1e6)=>json(bytes(file,max))
export function usage(dir,depth=0){
 check(depth<10,'DISK')
 let total=0
 for(const name of fs.readdirSync(dir)){
  const file=dir+'/'+name,s=fs.lstatSync(file)
  if(s.isDirectory())total+=usage(file,depth+1)
  else total+=s.size
 }
 return total
}
export function space(d,extra){
 const s=fs.statfsSync(d)
 check(s.bavail*s.bsize>=extra+cap.reserve,'DISK')
}
