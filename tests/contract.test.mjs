import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32} from 'node:zlib';
import {sample,save} from './samples.mjs';
import {hash} from '../src/io/task.mjs';
import {verifyReport} from './inspect.mjs';
const root=fs.realpathSync(fs.mkdtempSync(path.join(process.env.UX_SCRATCH||os.tmpdir(),'图 检-')));
const cli=fileURLToPath(new URL('../scripts/run.mjs',import.meta.url));
const output=path.join(root,'out');
const put=(file,x)=>fs.writeFileSync(file,typeof x==='string'||Buffer.isBuffer(x)?x:JSON.stringify(x));
function setup(n,opts={}){
  const dir=path.join(root,'样本 '+fs.readdirSync(root).length);
  const s=sample(n,2101,opts);
  save(dir,s);
  return {dir,s,file:path.join(dir,'task.json')};
}
function call(file,parent,code=0,out=output,script=cli){
  const result=spawnSync(process.execPath,[script,'--task',file,'--out',out,...(parent?['--previous',parent]:[])],
    {cwd:root,encoding:'utf8',env:{UX_TEST_SENTINEL:'not-in-output'}});
  const {status,stdout,stderr}=result;
  assert.equal(status,code,stderr);
  assert(!(stdout+stderr).includes(root)&&!(stdout+stderr).includes('not-in-output'));
  if(code===2){assert.equal(stdout,'');assert(JSON.parse(stderr).code);return}
  assert.equal(stderr,'');
  const summary=JSON.parse(stdout);
  const report=path.resolve(out,summary.report),r=verifyReport(report);
  assert.deepEqual(summary.counts,r.counts);
  return {report,r,html:fs.readFileSync(path.join(out,summary.html),'utf8')};
}
test('rejections, no output on failure',()=>{
  const {s,file,dir}=setup(3);
  const bad=value=>{put(file,value);call(file,null,2)};
  for(const text of ['','[',{}, {...s.task,schema:'v3'},{...s.task,out:'elsewhere'}, {...s.task,ocr:'cloud'}])bad(text);
  fs.symlinkSync(path.join(dir,'design.png'),path.join(dir,'link.png'));
  for(const f of ['../design.png','link.png','https://invalid.test/file.png','data:,x.png','/file.png'])
    bad({...s.task,design:{file:f}});
  put(file,s.task);
  const png=path.join(dir,'design.png');
  const huge=Buffer.from(s.design);
  huge.writeUInt32BE(999999,16);huge.writeUInt32BE(crc32(huge.subarray(12,29)),29);
  const broken=Buffer.from(s.design);broken[48]^=1;
  for(const data of [Buffer.alloc(0),huge,broken,s.design.subarray(0,100)]){
    put(png,data);call(file,null,2);
  }
  put(png,s.design);
  const ro=path.join(dir,'readonly');fs.mkdirSync(ro,{mode:0o500});
  call(file,null,2,ro);
  fs.copyFileSync(cli,path.join(dir,'alone.mjs'));
  fs.mkdirSync(path.join(dir,'src/io'),{recursive:true});
  fs.copyFileSync(new URL('../src/io/task.mjs',import.meta.url),path.join(dir,'src/io/task.mjs'));
  fs.mkdirSync(path.join(dir,'scripts'));
  const script=path.join(dir,'scripts','cli.mjs');fs.copyFileSync(cli,script);
  call(file,null,2,output,script);
  call(file,file,2);
});
test('exceptions, untrusted text and conflicting ownership',()=>{
  const {file,s}=setup(10);
  const ex=s.task.exceptions[0];
  for(const x of [{approved:false},{state:'expired'},{insetBox:[1,1,600,32]},{pairId:'invalid'}]){
    put(file,{...s.task,exceptions:[{...ex,...x}]});call(file,null,2);
  }
  put(file,{...s.task,pairs:[...s.task.pairs,{...s.task.pairs[0],id:'other'}]});call(file,null,2);
  ex.reason='<script>alert(42)</script>';
  put(file,s.task);
  const {html}=call(file);
  assert(!html.includes('<script>')&&html.includes('&lt;script&gt;'));
});
test('explicit retest: width only, new colour, baseline, unmatched, replay, policy, unknown',()=>{
  const {file,s}=setup(7);
  const old=call(file),before=hash(fs.readFileSync(old.report));
  const redo=(n,opts)=>call(setup(n,opts).file,old.report).r.retest;
  const first=redo(6);
  assert.equal(first.resolved.length,1);assert.equal(first.persisting.length,3);
  const next=redo(5);
  assert.equal(next.resolved.length,4);assert(next.new.some(f=>f.key.endsWith('fill:')));
  assert.equal(redo(15).resolved.length,0);
  assert(redo(8).inconclusive.some(f=>f.key.endsWith('width:')));
  assert(redo(7).replay);
  const alternate=path.join(root,'parent.json');
  put(alternate,{...old.r,policy:{...old.r.policy,x:7}});
  assert.equal(call(setup(1).file,alternate).r.retest.resolved.length,0);
  assert.equal(before,hash(fs.readFileSync(old.report)));
  delete s.task.design.state;put(file,s.task);
  assert.equal(call(file,old.report).r.retest.resolved.length,0);
});
test('equal file, missing context, breakpoint, one scale, theme, partial',()=>{
  const {s,file}=setup(1);
  const minimal={schema:s.task.schema,design:{file:'design.png'},actual:{file:'design.png'}};
  put(file,minimal);const {r}=call(file);assert(r.coverage.bytesEqual&&r.coverage.exactEqual);
  for(const extra of [{scale:2},{state:'different'},{theme:'dark'}]){
    put(file,{...s.task,actual:{...s.task.actual,...extra}});call(file,null,3);
  }
  put(file,{...minimal,actual:{file:'actual.png',scale:1}});call(file,null,3);
  const other=setup(12);other.s.task.actual.scale=1;put(other.file,other.s.task);
  call(other.file,null,3);call(setup(14).file,null,3);
});
test('parallel calls in same existing root',async()=>{
  const {file}=setup(3);
  const go=()=>new Promise((resolve,reject)=>{
    const sub=spawn(process.execPath,[cli,'--task',file,'--out',output],{cwd:root});
    let data='';sub.stdout.on('data',v=>data+=v);
    sub.on('close',code=>code?reject(Error('worker')):resolve(JSON.parse(data).runId));
  });
  const ids=await Promise.all([go(),go()]);
  assert.notEqual(...ids);
  for(const id of ids)verifyReport(path.join(output,id,'report.json'));
});
