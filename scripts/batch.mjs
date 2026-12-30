import {budgetPlan} from '../src/batch/schedule.mjs'
import '../tests/guard.mjs'
import {prepare,attach} from '../src/batch/runner.mjs'
import {finalize} from '../src/batch/overview.mjs'
import {check} from '../src/batch/limits.mjs'
process.umask(0o077)
const [cmd,...args]=process.argv.slice(2)
try{
 const opts=Object.create(null)
 const rules={budget:'state out',prepare:'out zip manifest acquisition digest length',attach:'state job observations',finalize:'state out'}
 check(Object.hasOwn(rules,cmd),'ARGS')
 for(let i=0;i<args.length;i+=2){
  const k=args[i].slice(2),v=args[i+1]
  check(args[i]==='--'+k&&rules[cmd].split(' ').includes(k)&&!opts[k]&&v&&!v.startsWith('--')&&!/^[a-z]+:/i.test(v),'ARGS')
  opts[k]=v
 }
 check(cmd==='prepare'?opts.out&&!!opts.zip!==!!opts.manifest:rules[cmd].split(' ').every(k=>opts[k]),'ARGS')
 const [exit,result]=await ({prepare,attach,finalize,budget:budgetPlan})[cmd](opts)
 console.log(JSON.stringify(result));process.exitCode=exit
}catch(e){
 const code=/^[A-Z_]{2,32}$/.test(e.reason)?e.reason:'INVALID'
 const hint={ZIP_DEPENDENCY:'请在安装目录按锁安装依赖后重试 ZIP。',UNAVAILABLE:'未取得可核验的原件，请提供授权本地文件。',FORMAT:'仅格式错误允许新文件更正一次。'}
 console.error(JSON.stringify({schema:'ux-check/batch-error@1',code,message:hint[code]||'检查来源、限额、绑定与新目录；归档异常请重新打包。'}))
 process.exitCode=2
}
