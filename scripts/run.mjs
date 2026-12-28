import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {task,parent,check} from '../src/io/task.mjs';
const messages={ARGS:'使用 --task JSON --out DIR [--previous JSON]',DEPENDENCY:'请在安装目录按锁安装依赖',
  TASK:'检查任务版本、字段、状态和框选范围',FILE:'仅支持非空、限额内的普通文件',PNG:'检查 PNG、CRC、尺寸和格式',
  PATH:'输入应位于任务目录内，不接受链接或协议',PARENT:'父报告损坏或版本错误',
  INPUT:'检查输入文件与 JSON',ENGINE:'本地分析失败',OUTPUT:'无法安全写入，请检查目录与权限'};
let stage='ARGS';
try{
  const args=process.argv.slice(2),opts=new Map();
  while(args.length){
    const key=args.shift(),value=args.shift();
    check(['--task','--out','--previous','--trace'].includes(key)&&!opts.has(key)&&value&&!value.startsWith('--'),'ARGS');
    opts.set(key,value);
  }
  check(opts.has('--task')&&opts.has('--out'),'ARGS');
  check(!opts.has('--trace')||opts.get('--trace')==='local','ARGS');
  const trace=opts.has('--trace')?(await import('../src/io/trace.mjs')).diagnostic():null;
  stage='DEPENDENCY';
  const root=fs.realpathSync(fileURLToPath(new URL('../',import.meta.url)));
  for(const dep of ['pixelmatch','pngjs']){
    const target=fs.realpathSync(fileURLToPath(import.meta.resolve(dep)));
    check(target.startsWith(path.join(root,'node_modules',dep)+path.sep),'DEPENDENCY');
  }
  const {decode}=await import('../src/io/png.mjs');
  const {deliver}=await import('../src/io/artifacts.mjs');
  const {analyze}=await import('../src/core/analyze.mjs');
  const {recognize}=await import('../src/adapters/ocr.mjs');
  const {retest}=await import('../src/core/retest.mjs');
  const policy=JSON.parse(fs.readFileSync(new URL('../profiles/default-v1.json',import.meta.url),'utf8'));
  stage='INPUT';
  const input=task(opts.get('--task'),decode);
  stage='PARENT';
  const old=parent(opts.get('--previous'));
  stage='ENGINE';
  const r=await analyze({...input,policy},{recognize,trace});
  r.runId=randomUUID();r.at=new Date().toISOString();r.parentRunId=old?.runId??null;
  if(old){stage='PARENT';r.retest=retest(r,old)}
  stage='OUTPUT';
  deliver(opts.get('--out'),r,input,trace);
  const {runId,comparison,outcome,counts}=r;
  console.log(JSON.stringify({schema:'ux-check/summary@1',runId,comparison,outcome,counts,
    report:runId+'/report.json',html:runId+'/report.html'}));
  if(comparison!=='comparable')process.exitCode=3;
}catch(err){
  const code=Object.hasOwn(messages,err.safe)?err.safe:stage;
  console.error(JSON.stringify({schema:'ux-check/error@1',code,message:messages[code]}));
  process.exitCode=2;
}
