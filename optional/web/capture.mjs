import fs from 'node:fs'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {check,get,hash,save,space} from '../../src/batch/limits.mjs'
import {fresh} from '../../src/batch/runner.mjs'
import {evaluate} from '../../src/rules/evaluate.mjs'
import {render,plan} from '../../src/rules/report.mjs'

// The browser never receives a selector, style, address or markup from the spec.
function fixture(mode,state){
 const css=mode==='variant'?'h1{font-size:18px;font-weight:400;color:#223344;width:210px;height:68px}span{visibility:hidden}main{gap:9px;grid-template-columns:repeat(3,1fr)}main>:last-child::after{content:"";display:block;width:2000px;height:1px}':
 mode==='boundary'?'@media(width:768px){main{grid-template-columns:1fr}h1{font-size:20px}}':''
 const extra=mode==='variant'?'h1{line-height:28px;letter-spacing:2px;font-family:serif;padding-right:128px;box-sizing:border-box}span{border-radius:3px;margin-left:10px}':'h1{line-height:32px;letter-spacing:1px}span{border-radius:6px}'
 const alt=mode==='holdout'
 return `<!doctype html><html lang="en-US"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
 <style>body{margin:0}h1{font:600 20px system-ui;color:#112233;width:200px;height:60px;font-synthesis:none}
 span{display:block;width:120px;height:25px}main{display:grid;gap:12px;grid-template-columns:1fr}
 main>*{height:36px;background:#bed4ff;min-width:0}
 @media(min-width:768px){main{grid-template-columns:1fr 1fr}h1{font-size:24px}}
 @media(min-width:1200px){main{grid-template-columns:repeat(4,1fr)}h1{font-size:28px}}
 `+css+extra+'</style><body data-state="'+state+'">'+(alt?'<section><aside>Tickets<br>Recent</aside><header>':'')+
 '<h1 data-id="title">'+(alt?'Tickets':state==='sale'?'Sale price':'New items')+'</h1><span data-id="badge">Available</span>'+
 (alt?'</header>':'')+'<main data-id="grid">'+Array.from({length:8},(_,i)=>alt?'<div><b>Route '+i+'</b></div>':'<article>Table '+i+'</article>').join('')+'</main>'
}

function measure(){
 const targets=[]
 const nodes=key=>Array.from(document.querySelectorAll('[data-id="'+key+'"]'))
 const box=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]}
 for(const title of nodes('title')){
  const s=getComputedStyle(title),rgb=s.color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
  const [, ,width,height]=box(title)
  const single=title.childNodes.length===1&&title.firstChild.nodeType===3
  const range=document.createRange()
  range.selectNodeContents(title)
  const lines=new Set(Array.from(range.getClientRects(),r=>r.top)).size
  const px=x=>x.endsWith('px')?parseFloat(x):null
  targets.push({key:'title',box:box(title),values:{width,height,...single?{
   lines:lines||null,lineHeight:px(s.lineHeight),letterSpacing:px(s.letterSpacing),fontStack:s.fontFamily,fontSize:parseFloat(s.fontSize),fontWeight:+s.fontWeight,
   color:rgb?'#'+rgb.slice(1).map(x=>(+x).toString(16).padStart(2,'0')).join(''):null
  }:{}}})
 }
 for(const e of nodes('badge')){
  const s=getComputedStyle(e),corners=[s.borderTopLeftRadius,s.borderTopRightRadius,s.borderBottomLeftRadius,s.borderBottomRightRadius]
  const radius=new Set(corners).size===1&&/^[0-9.]+px$/.test(corners[0])?parseFloat(corners[0]):null
  targets.push({key:'badge',box:box(e),corners,values:{radius,left:box(e)[0],visible:getComputedStyle(e).visibility==='visible'}})
 }
 for(const grid of nodes('grid')){
  const cells=Array.from(grid.children,box),columns=cells.filter(b=>b[1]===cells[0][1]).length
  const tracks=getComputedStyle(grid).gridTemplateColumns.split(' ').map(parseFloat)
  const valid=columns===tracks.length&&Math.max(...tracks)-Math.min(...tracks)<0.1&&cells.every((b,i)=>b[0]===cells[i%columns][0]&&b[1]===cells[i-i%columns][1])
  targets.push({key:'grid',box:box(grid),cells,tracks,scroll:[grid.scrollWidth,grid.clientWidth],
   values:{columns:valid?columns:null,gap:valid&&cells[columns]?cells[columns][1]-cells[0][1]-cells[0][3]:null,overflowX:grid.scrollWidth>grid.clientWidth}})
 }
 return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,viewport:[visualViewport.width,visualViewport.height],
  scrollbar:innerWidth-document.documentElement.clientWidth,state:document.body.dataset.state,theme:matchMedia('(prefers-color-scheme: light)').matches?'light':'dark',
  lang:navigator.language,origin:[scrollX,scrollY],scale:visualViewport.scale,targets}
}

async function collect(browser,mode,env,dir,state){
 const {width,dpr,id}=env,start=Date.now()
 const ctx=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:dpr,offline:true,serviceWorkers:'block',acceptDownloads:false,locale:'en-US',colorScheme:'light'})
 let requests=0
 try{
  await ctx.route('**/*',route=>{requests++;return route.abort()})
  const p=await ctx.newPage()
  p.setDefaultTimeout(3000)
  await p.setContent(fixture(mode,state))
  await p.waitForSelector('body[data-state="'+state+'"]')
  await p.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,i=>i.decode()))})
  const samples=[],sample=async()=>samples.push({at:Date.now(),value:await p.evaluate(measure)})
  await sample()
  for(let i=0;i<2;i++){await p.waitForTimeout(160);await sample()}
  const png=await p.screenshot({type:'png',scale:'device'})
  await sample()
  const a=samples[0].value
  check(!requests&&ctx.pages().length===1&&p.url()==='about:blank'&&png.length<=25e6&&png.readUInt32BE(16)===width*dpr&&png.readUInt32BE(20)===900*dpr)
  const stable=samples.every(s=>JSON.stringify(s.value)===JSON.stringify(a))&&samples[2].at-samples[0].at>=300
  const ready=a.width===width&&a.height===900&&a.dpr===dpr&&a.origin.join()==='0,0'&&a.scale===1&&a.lang==='en-US'&&a.state===state&&a.theme==='light'
  save(dir+'/'+id+'.png',png)
  return {...a,id,ready,authorized:true,executed:true,page:'catalog',samples,requests,image:hash(png),elapsed:Date.now()-start,
   targets:a.targets.map(t=>({...t,stable}))}
 }finally{await ctx.close()}
}

process.umask(0o077)
try{
 const [auth,mode,input,out,...rest]=process.argv.slice(2)
 check(auth==='--allow-original'&&['baseline','variant','holdout','boundary'].includes(mode)&&!rest.length,'ONLY_OFFLINE_SAMPLE')
 const spec=get(input),state=spec.state
 evaluate(spec,{})
 check(spec.page==='catalog'&&spec.theme==='light'&&['ready','sale'].includes(spec.state),'SCOPE')
 const dir=fileURLToPath(new URL('./',import.meta.url))
 for(const name of ['playwright','playwright-core']){
  const file=dir+'node_modules/'+name+'/package.json'
  check(fs.realpathSync(file)===file&&get(file).version==='1.62.1','PLAYWRIGHT_VERSION')
 }
 const {chromium}=await import('./node_modules/playwright/index.mjs')
 await fresh(out,async tmp=>{
  space(tmp,400e6)
  const home=fs.mkdtempSync(tmp+'/home-'),start=Date.now()
  const browser=await chromium.launch({channel:'chrome',chromiumSandbox:true,timeout:10000,env:{HOME:home,TMPDIR:home,PATH:process.env.PATH}})
  const frames=[]
  try{
   check(browser.version()==='159.0.8154.113','BROWSER_VERSION')
   for(const env of plan){
    let timer
    try{
     const ms=Math.min(30000,300000-(Date.now()-start))
     check(ms>0)
     const stop=new Promise((_,reject)=>{timer=setTimeout(()=>{browser.close().catch(()=>{});reject(Error())},ms)})
     frames.push(await Promise.race([collect(browser,mode,env,tmp,state),stop]))
    }catch{frames.push({...env,executed:false,authorized:true})}
    finally{clearTimeout(timer)}
   }
  }finally{await browser.close();fs.rmSync(home,{recursive:true,force:true})}
  const run={mode,spec,frames,browser:browser.version(),system:os.type()+' '+os.release(),build:hash(fixture(mode,state)),font:'system-ui',strategy:'viewport device px'}
  const receipt=render(tmp,run)
  console.log(JSON.stringify(receipt))
  if(frames.some(f=>!f.executed||!f.ready))process.exitCode=3
 })
}catch(e){console.error('仅限授权原创样本；检查环境、独立依赖和规则。',e.reason||e.code||'INVALID');process.exitCode=2}
