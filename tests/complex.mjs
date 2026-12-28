import {PNG} from 'pngjs'
// All layout annotations live outside the input tree.
export function fixture(n,hold=false,mode='main'){
  const seed=(hold?3719:2309)+n,w=hold?940:820,h=[2,3,5,8].includes(n)?6100:760
  const shift=hold?76:0,top=hold?85:45,items=[],roots=[],pairs=[],exceptions=[]
  let extra=0
  function obj(id,x,y,l,k,change=[],opt={}){
    const a=[x,y,l,k],b=a.map((v,i)=>v+(change[i]||0))
    const o={id,design:a,actual:b,type:k===1?'line':'block',parent:null,relation:'pair',critical:false,fill:65+(items.length*27)%130,...opt}
    items.push(o);return o
  }
  const problem=(property,delta,ids,critical=true)=>roots.push({property,delta,ids:ids.split(','),critical})
  function row(prefix,y,dy){
    for(let i=0;i<3;i++){
      const j=hold?2-i:i
      obj(prefix+i,50+shift+i*234,y,126+32*j,54+9*j,[0,dy])
    }
    problem('y',dy,prefix+'0,'+prefix+'1,'+prefix+'2')
  }
  for(let i=0;i<5;i++){
    let j=hold?(i+2)%5:i
    obj('ref'+i,17+shift+i*145,top,48+j*13,20+j*3)
  }
  if(n===1){
    const focus=mode==='main'
    obj('action',hold?470:107,hold?309:196,hold?182:146,54,[0,0,26],{
      round:focus||mode==='curve',ink:focus||mode==='ink',shadow:focus||mode==='shadow',fill:mode==='contrast'?41:202,critical:true})
    problem('width',26,'action')
  }
  if(n===2){
    obj('panel',28+shift,560+top,638,210,[0,0,0,36])
    problem('height',36,'panel')
    row('unit',hold?4630:3210,36)
  }
  if(n===3){
    row('early',hold?1350:820,30);row('late',hold?5080:4190,57)
    obj('free',102+shift,2220+top,202,81,[25,0,21]);problem('x',25,'free');problem('width',21,'free')
    obj('left',110+shift,2680,108,46,[-5]);obj('right',340+shift,2680,162,53,[5])
    problem('gap0',10,'right,left')
  }
  if(n===4){
    for(let i=0;i<2;i++){
      const x=45+i*363+shift
      obj('card'+i,x,158,314,145,[],{fill:84})
      obj('button'+i,x+(hold?158:44),216,108,39,[i===1?14:0],{parent:'card'+i,fill:220})
    }
    problem('x',14,'button1')
    for(let i=0;i<4;i++){
      const y=368+i*89
      obj('tie'+i,shift+270,y,94,32,[91],{relation:'ambiguous',fill:158})
      obj('other'+i,shift+452,y,94,32,[],{relation:'ambiguous',actual:null,fill:158})
    }
  }
  if(n===5){
    extra=113
    if(mode!=='tail'){
      const a=obj('insert',shift+89,hold?2751:1911,316,63,[],{design:null,relation:'added'})
      problem('added',1,a.id)
      row('after',hold?4666:3840,113)
    }else obj('still',shift+80,3110,234,102)
  }
  if(n===6){
    const a=obj('panel',shift+54,top+142,452,234,mode==='wider'?[0,0,23]:[],{art:true})
    obj('child',shift+348,top+287,109,42,[],{parent:'panel',fill:211,...mode==='cover'?{actual:null,relation:'missing'}:{}})
    if(mode!=='main'){
      pairs.push({id:'art',design:[10,160,w-20,500],actual:[10,160,w-20,500]})
      exceptions.push({id:'decoration',pairId:'art',state:'ready',approved:true,field:'content',insetBox:[shift+60,top,206,105],reason:'art'})
      if(mode==='wider')problem('width',23,'panel')
      if(mode==='cover')problem('missing',1,'child')
    }
  }
  if(n===7){
    const main=mode==='main'
    for(const [i,key] of ['missing','move','low','line','noise'].entries()){
      const on=main||mode===key
      const gone=on&&(i===0||i===3)
      const d=hold?4-i:i
      obj(key,shift+45+53*d,165+112*d,104+i*37,i===3?1:41,on&&i===1?[98]:[],{
        ...(gone?{actual:null,relation:'missing'}:{}),fill:i===2?42:120+i*15,noise:on&&i===4,
        round:i===1,ink:i===1})
      if(gone)problem('missing',1,key)
      if(on&&i===1)problem('x',98,key)
    }
  }
  if(n===8){
    extra=95
    obj('first',88+shift,240,205,63,mode==='repair'?[0,0,0,23]:[0,0,28])
    problem(mode==='repair'?'height':'width',mode==='repair'?23:28,'first')
    obj('swapA',52+shift,443,41,71,[421])
    obj('swapB',473+shift,443,242,42,[-421])
    problem('x',421,'swapA',false);problem('x',-421,'swapB',false)
    for(let i=0;i<200;i++)obj('dense'+i,31+shift+i%6*119,840+Math.floor(i/6)*140,61,30,[],{fill:115})
  }
  function draw(side){
    const b=side==='actual',height=h+(b?extra:0),p=new PNG({width:w,height})
    const dot=(x,y,v)=>p.data.writeUInt32BE((v*0x1010100+255)>>>0,(y*w+x)*4)
    for(let y=0;y<height;y++)for(let x=0;x<w;x++)
      dot(x,y,20+((n===1&&['main','texture'].includes(mode)||n===8)?(x*7+y*13+seed)%11:0))
    for(const t of items){
      if(!t[side])continue
      const [x,y,l,k]=t[side],r=t.round?Math.floor(k/2):0
      if(t.shadow)for(let j=6;j<k+6;j++)for(let i=5;i<l+5;i++)dot(x+i,y+j,13)
      for(let j=0;j<k;j++)for(let i=0;i<l;i++){
        if(Math.hypot(Math.max(0,r-.5-i,i-l+.5+r),Math.max(0,r-.5-j,j-k+.5+r))>r)continue
        const mark=t.ink&&Math.abs(i-l/2)<24&&Math.abs(j-k/2)<9&&(i+j*3)%7<3
        const art=t.art&&i>35&&i<174&&j>40&&j<100
        dot(x+i,y+j,mark?45:art?99+((i+j+Number(b)*7)%23):t.fill)
      }
      if(b&&t.noise)for(let i=0;i<l;i++)dot(x+i,y-1,24)
    }
    return PNG.sync.write(p)
  }
  const spec=file=>({file,theme:'light',state:'ready',scale:1})
  return {seed,items,roots,design:draw('design'),actual:draw('actual'),
    task:{schema:'ux-check/task@1',design:spec('a.png'),actual:spec('b.png'),scope:'fullPage',pairs,exceptions}}
}
