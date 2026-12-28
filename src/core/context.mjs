// Only search uses these hints. Measurements always use original coordinates.
function landmarks(img){
  const w=img.width,p=new Uint32Array(img.data.buffer,img.data.byteOffset,w*img.height)
  const m=new Map()
  for(let y=0;y<img.height-8;y++)for(let x=0;x<w-8;x+=8){
    const i=y*w+x
    if(Math.abs((p[i]&255)-(p[i+8]&255))<32)continue
    const key=[p[i],p[i+8],p[i+8*w],p[i+8*w+8]].join(',')
    if(m.size>=100000)return null
    m.set(key,m.has(key)?null:[x,y])
  }
  return m
}
export function contextual(left,right,a,b,tr){
  const controls=list=>list.filter(t=>t.source==='capsule'&&!t.parent&&!t.reason)
  const L=controls(left),R=controls(right)
  if(!L.length||!R.length)return
  if(L.length>20||R.length>20){tr?.cuts.push('context budget: split and repeat');return}
  const m=landmarks(a),n=landmarks(b),points=[]
  if(m&&n){
    for(const [key,p] of m){
      const q=n.get(key)
      if(p&&q&&p[0]===q[0])points.push([p[0],p[1],q[1]])
    }
  }else tr?.cuts.push('landmark budget: split and repeat; no landmark hints')
  const area=[...L,...R].reduce((n,c)=>n+a.width*c.box[3],0)
  if(area>4000000){tr?.cuts.push('search context area: split and repeat');return}
  for(const t of L){
    const [x,y,l,h]=t.box
    const votes=new Map()
    for(const [u,v,j] of points){
      if(Math.abs(v-y)>8*h||Math.abs(u-x)<2*l)continue
      const key=[u>>5,v>>5].join(':')
      if(!votes.has(key))votes.set(key,[u,v,j-v])
    }
    const all=[...votes.values()]
    const values=Object.values(Object.groupBy(all,p=>p[2])).sort((a,b)=>b.length-a.length)
    const win=values[0]
    if(win&&win.length>=3&&win.length>all.length/2&&win[0][2]!==0){
      const dy=win[0][2]
      if(y+dy>=0&&y+dy+h<=b.height)
        t.searchHint={kind:'unique patches',offset:[0,dy],votes:win.slice(0,12),support:win.length,counter:all.length-win.length}
    }
  }
}
