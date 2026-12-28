import fs from 'node:fs';
import path from 'node:path';
import {PNG} from 'pngjs';
const [flag,out,...rest]=process.argv.slice(2);
if(flag!=='--out'||!out||rest.length)throw Error('use --out NEW_DIRECTORY');
if(!fs.existsSync(out))fs.mkdirSync(out,{mode:0o700});
if(!fs.lstatSync(out).isDirectory()||fs.readdirSync(out).length)throw Error('empty directory required');
function put(name,data){fs.writeFileSync(path.join(out,name),data,{mode:0o600,flag:'wx'})}
for(const [file,offset,extra] of [['design.png',0,0],['actual.png',32,18],['fixed.png',0,0]]){
  const a=new PNG({width:640,height:400});a.data.fill(255);
  for(let i=0;i<3;i++){
    for(let y=120+offset;y<180+offset;y++)for(let x=40+i*200;x<140+i*214+(i===1?extra:0);x++)
      a.data.writeUInt32BE([0x255cafff,0x197963ff,0x974d13ff][i],4*(x+640*y));
  }
  put(file,PNG.sync.write(a,{filterType: file==='fixed.png'?0:4}));
}
for(const [name,file] of [['task','actual.png'],['recheck','fixed.png']]){
  const common={state:'ready',theme:'light',scale:1};
  put(name+'.json',JSON.stringify({schema:'ux-check/task@1',design:{file:'design.png',...common},actual:{file,...common}},null,2));
}
