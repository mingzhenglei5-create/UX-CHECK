import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {sample,save} from './samples.mjs';
import {score} from './score.mjs';
import {verifyReport} from './inspect.mjs';
import {hash} from '../src/io/task.mjs';
const pkg=fileURLToPath(new URL('../',import.meta.url));
const root=fs.realpathSync(fs.mkdtempSync(path.join(process.env.UX_SCRATCH||os.tmpdir(),'verify-')));
const put=(name,value)=>fs.writeFileSync(path.join(root,name),JSON.stringify(value,null,2),{flag:'wx'});
const cases=[];
for(const seed of [2101,2102])for(let n=1;n<=16;n++){
  const s=sample(n,seed);
  const id=(seed===2101?'A':'B')+String(n).padStart(2,'0');
  const dir=fs.mkdtempSync(path.join(root,'input-'));
  save(path.join(dir,'pair'),s);
  cases.push({id,input:path.basename(dir),...s.injection});
}
const manifest={platform:process.platform,arch:process.arch,node:process.version,freeze:new Date(),
  policy:hash(fs.readFileSync(path.join(pkg,'profiles/default-v1.json'))),
  lock:hash(fs.readFileSync(path.join(pkg,'package-lock.json'))),source:{},cases};
for(const name of fs.readdirSync(path.join(pkg,'src'),{recursive:true}).filter(f=>f.endsWith('.mjs')))
  manifest.source[name]=hash(fs.readFileSync(path.join(pkg,'src',name)));
put('injections.json',manifest);
const results=[];
const cli=path.join(pkg,'scripts/run.mjs');
const guard=path.join(pkg,'tests/guard.mjs');
const env={UX_SCRATCH:root};
const contract=spawnSync(process.execPath,['--test',path.join(pkg,'tests/contract.test.mjs')],{cwd:root,env,encoding:'utf8'});
put('contract.json',{status:contract.status,log:contract.stdout.replaceAll(pkg,'package/').replaceAll(root,'results')});
for(const item of cases){
  let signature;
  for(let i=0;i<3;i++){
    const rec={id:item.id,iteration:i+1};
    results.push(rec);
    const time=performance.now();
    const q=spawnSync(process.execPath,['--import',guard,cli,'--task',path.join(root,item.input,'pair/task.json'),'--out',root],
      {cwd:root,env,timeout:30000,encoding:'utf8'});
    rec.ms=performance.now()-time;
    rec.exit=q.status;
    try{
      assert.equal(q.status,[12,14].includes(item.n)?3:0);
      assert.equal(q.stderr,'');
      const summary=JSON.parse(q.stdout);
      const report=verifyReport(path.join(root,summary.report));
      assert.deepEqual(summary.counts,report.counts);
      assert.deepEqual([report.inputs.design.sha256,report.inputs.actual.sha256],item.sha256);
      Object.assign(rec,{summary,images:report.evidence.reduce((a,v)=>a+Object.keys(v.files).length,0)});
      const {at,runId,...rest}=report;
      rec.signature=hash(JSON.stringify(rest));
      signature??=rec.signature;
      assert.equal(rec.signature,signature);
      rec.ok=score(report,item);
    }catch(e){rec.error=String(e.message).slice(0,220)}
  }
  put(item.id+'.json',results.slice(-3));
  if(item.id==='A16'&&results.some(v=>!v.ok))break;
}
const total={folder:path.basename(root),attempts:results.length,ok:results.filter(v=>v.ok).length,
  images:results.reduce((s,v)=>s+(v.images||0),0),contract:contract.status,
  failures:results.filter(v=>!v.ok).map(v=>[v.id,v.error]),results};
put('results.json',total);
const {results:_,...brief}=total;
console.log(JSON.stringify(brief));
if(total.ok!==96||contract.status!==0)process.exitCode=1;
