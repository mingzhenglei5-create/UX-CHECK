import {PNG} from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';
import {hash} from '../src/io/task.mjs';

export function sample(n,seed=2101,options={}){
  const b=seed===2102, w=b?960:800,h=b?720:600;
  const x=b?126:92,y=b?340:190,step=b?242:211;
  const bg=b?0xe3eff5ff:0xfaf9f8ff,colors=b?[0x206288ff,0x967039ff,0x276344ff]:[0x912848ff,0x355487ff,0x20865eff];
  const boxes=[0,1,2].map(i=>[x+step*i,y,(b?165:112)+[0,17,-24][i],b?83:60]);
  if(n===8)boxes[1][2]=b?56:42;
  if(b&&n!==13)boxes[2][0]+=33;
  const task={schema:'ux-check/task@1',design:{file:'design.png',state:'view',theme:'light',scale:1},
    actual:{file:'actual.png',state:'view',theme:'light',scale:1}};
  if(n===12)task.actual.scale=2;
  if(n===14)task.scope='fullPage';
  const art=[x,y,step*2,180];
  if(n===10||n===11)task.pairs=[{id:'panel',design:[x-10,y-10,step*2+75,210],actual:[x-10,y-10,step*2+75,210]}];
  if(n===10)task.exceptions=[{id:'decoration',pairId:'panel',insetBox:[40,42,110,94],approved:true,state:'view',reason:'轮换装饰',field:'content'}];
  const layouts=[];
  function render(actual){
    const k=actual&&n===12?2:1;
    const img=new PNG({width:w*k,height:(h+(n===14&&actual?90:0))*k});
    function paint([l,t,width,height],color){
      const line=Buffer.alloc(width*k*4);
      for(let i=0;i<line.length;i+=4)line.writeUInt32BE(color,i);
      for(let j=t*k;j<(t+height)*k;j++)line.copy(img.data,4*(j*img.width+l*k));
    }
    paint([0,0,w,img.height/k],bg);
    paint([b?58:460,b?92:510,b?194:241,41],b?0x52_43_81_ff:0x39_54_62_ff);
    const row=structuredClone(boxes);
    let fills=colors.slice();
    if(n===10||n===11){
      row.splice(0,3,art.slice());
      if(actual&&options.expand)row[0][2]+=26;
    }
    if(n===15)row.push([x, y+157,step*2,1]);
    if(n===13){
      row.splice(0,3,...(actual?[1]:[0,2]).map(i=>[x+step+i*75,y,91,54]));
      fills=[colors[0],colors[0]];
    }
    if(actual){
      if(n===3)row[1][0]+=20;
      if(n===4)row[1][2]+=28;
      if(n===5||options.color)fills[1]+=0x00400000;
      if(n===6||n===7)row.forEach(r=>r[1]+=32);
      if(n===7)row[1][2]+=18;
      if(n===8||options.missing)row[1]=null;
      if(n===9)fills=fills.map(v=>v+0x00400000);
      if(n===15)row.pop();
      if(n===16){row[0][0]-=5;row[1][0]+=5}
      if(options.extra)options.extra(row);
    }
    layouts.push(row);
    row.forEach((r,i)=>{
      if(!r)return;
      if(actual&&n===2)paint([r[0]-1,r[1]-1,r[2]+2,r[3]+2],bg-0x09090900);
      paint(r,fills[i]??0x292423ff);
    });
    if(n===10||n===11){
      // Two original, contrasting dot patterns, both strictly inside the approved inset.
      for(let j=0;j<9;j++)for(let i=0;i<10;i++)if((i*3+j*2+(actual?3:0))%7<3)
        paint([x+39+i*8,y+40+j*8,5,5],0xfbde93ff);
    }
    return PNG.sync.write(img,{filterType:actual&&n===1?0:4});
  }
  const design=render(false),actual=render(true);
  const injection={seed,n,layouts,sha256:[hash(design),hash(actual)],source:'原创扫描线矩形与点阵',version:1,command:'npm run verify'};
  return {design,actual,task,injection};
}
export function save(dir,s){
  fs.mkdirSync(dir,{mode:0o700});
  for(const [file,data] of [['task.json',JSON.stringify(s.task)],['design.png',s.design],['actual.png',s.actual]])
    fs.writeFileSync(path.join(dir,file),data,{flag:'wx',mode:0o600});
}
