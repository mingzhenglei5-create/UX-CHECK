import {isDeepStrictEqual as same} from 'node:util'
const valid=s=>typeof s==='string'&&/^[\p{L}\p{N}_.-]{1,96}$/u.test(s)
export function compare(items,old,child,map){
 const t=child?.retest
 const env=map?.original
 let reason=''
 if(!child||!t)reason='没有本页子报告'
 else if(t.replay)reason='实际截图重放'
 else if(!t.compatible)reason=t.reasons.join('、')
 else if(!old.inputs.actual.scale||!old.inputs.design.scale)reason='倍率未知'
 else if(!same(env,map.updated)||!env||!['locale','origin','content','viewport','project'].every(k=>valid(env[k])))reason='缺少一致的环境声明'
 const outcomes=items.map(x=>{
  const {component,property,instanceId:id}=x
  const key=map?.components[id]
  const result=(status,reason)=>({component,property,id,status,reason})
  if(reason)return result('无法复验',reason)
  if(!valid(key)||Object.values(map.components).filter(k=>k===key).length!==1)return result('无法复验','请明确唯一组件与属性映射')
  if(x.source!=='机器'||x.memberIds.length!==1||x.targets.length!==1)return result('仍待核','观察或复合目标不能凭消失结案')
  const previous=x.memberIds[0],finding=old.findings.find(f=>f.id===previous)
  if(!finding||finding.status!=='deviation'||finding.measurementIds.length!==1)return result('仍待核','缺少唯一机器测量')
  if(t.persisting.some(f=>f.previous===previous))return result('仍存在','查看修后原始差值')
  if(t.resolved.some(f=>f.previous===previous))return result('实测已回到范围 · 待确认','原始差值与残差均在容差内')
  return result('仍待核','未获得可靠的同对象复测')
 })
 for(const f of child?.findings||[]){
  if(!['review','deviation','unassessed'].includes(f.status))continue
  const fresh=!reason&&t.new.some(i=>i.current===f.id)
  outcomes.push({component:'本轮全页',property:f.kind,id:f.id,status:fresh?'新发现':'本轮发现',reason:f.reason})
 }
 return outcomes
}
