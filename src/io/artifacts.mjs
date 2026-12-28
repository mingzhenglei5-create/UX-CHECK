import fs from 'node:fs';
import path from 'node:path';
import {PNG} from 'pngjs';
import pixelmatch from 'pixelmatch';
import {check,hash} from './task.mjs';
import {html} from '../report/html.mjs';
function crop(img,[x,y,w,h]){
  const out=new PNG({width:w,height:h});
  PNG.bitblt(img,out,x,y,w,h,0,0);
  return out;
}
export function deliver(out,r,input,trace){
  const root=path.resolve(out);
  if(!fs.existsSync(root)){
    check(fs.realpathSync(path.dirname(root))===path.resolve(path.dirname(root)),'OUTPUT');
    try{fs.mkdirSync(root,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
  }
  check(fs.realpathSync(root)===root&&fs.statSync(root).isDirectory()&&(fs.statSync(root).mode&0o222),'OUTPUT');
  const dest=path.join(root,r.runId);
  const tmp=fs.mkdtempSync(path.join(root,'.ux-'));
  try{
    const put=(name,data)=>fs.writeFileSync(path.join(tmp,name),data,{flag:'wx',mode:0o600});
    fs.mkdirSync(path.join(tmp,'evidence'),{mode:0o700});
    for(const e of r.evidence){
      const a=crop(input.design,e.design),b=crop(input.actual,e.actual);
      e.files={};e.sha256={};
      function image(name,img){
        const bytes=PNG.sync.write(img),file='evidence/'+e.id+'-'+name+'.png';
        put(file,bytes);
        e.files[name]=file;e.sha256[name]=hash(bytes);
        check(fs.statSync(path.join(tmp,file)).size===bytes.length,'OUTPUT');
      }
      image('design',a);image('actual',b);
      if(e.compared){
        const [w,h]=e.compared;
        const common=img=>img.width===w?img.data.subarray(0,w*h*4):crop(img,[0,0,w,h]).data;
        const left=common(a),right=common(b);
        const diff=new PNG({width:w,height:h});
        e.raw=pixelmatch(left,right,diff.data,w,h,{...r.policy.raw,diffColor:[222,22,83],alpha:.22});
        e.filtered=pixelmatch(left,right,null,w,h,r.policy.aux);
        image('diff',diff);
      }
    }
    const text=JSON.stringify(r,null,2);
    check(Buffer.byteLength(text)<=32e6,'OUTPUT');
    put('report.json',text);put('report.html',html(JSON.parse(text)));
    if(trace){trace.mark('evidence');put('trace.json',trace.finish(r))}
    check(!fs.existsSync(dest),'OUTPUT');
    fs.renameSync(tmp,dest);
  }catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw e}
}
