import {dist} from './compare.mjs'
import {rgb,parentOf} from './regions.mjs'

// Supplement, never replace, scanline candidates. Trace one opaque connected
// component at a time. The two varying sides must fit the same capsule.
export function capsules(img,side,context,policy,coverage,items,tr){
  const {width:w,height:h,data}=img, pixels=new Uint32Array(data.buffer,data.byteOffset,w*h)
  const visited=new Uint8Array(w*h),queue=new Uint32Array(Math.min(w*h,131072))
  const counter=coverage[side].block
  const outer=rgb(img,0,0)
  for(let y=1;y<h-1;y++)for(let x=1;x+12<w;x++){
    const idx=y*w+x
    if(visited[idx]||pixels[idx-1]===pixels[idx]||data[idx*4+3]!==255||pixels[idx+11]!==pixels[idx])continue
    const fill=rgb(img,x,y)
    if(dist(fill,outer)<16)continue
    let k=1
    while(k<12&&pixels[idx+k]===pixels[idx])k++
    if(k<12)continue
    let count=1,minX=x,maxX=x,minY=y,maxY=y,clipped=false
    queue[0]=idx;visited[idx]=1
    for(let j=0;j<count;j++){
      const i=queue[j],u=i%w,v=Math.floor(i/w)
      minX=Math.min(u,minX);maxX=Math.max(u,maxX);minY=Math.min(v,minY);maxY=Math.max(v,maxY)
      if(!u||!v||u===w-1||v===h-1){clipped=true;continue}
      for(const next of [i-1,i+1,i-w,i+w])if(pixels[next]===pixels[idx]&&!visited[next]){
        if(count===queue.length){clipped=true;tr?.limit('component above capsule size domain');continue}
        visited[next]=1;queue[count++]=next
      }
    }
    const l=maxX-minX+1,b=maxY-minY+1,box=[minX,minY,l,b]
    if(clipped||b<12||l<1.75*b||count<.56*b*l||count>.96*b*l){
      tr?.event(side,minY,clipped?'componentBoundaryOrLimit':'notCapsule',box)
      continue
    }
    const left=new Int32Array(b).fill(l),right=new Int32Array(b).fill(-1)
    for(let j=0;j<count;j++){
      const u=queue[j]%w-minX,v=Math.floor(queue[j]/w)-minY
      left[v]=Math.min(left[v],u);right[v]=Math.max(right[v],u)
    }
    let fit=0,contrast=0
    for(let j=0;j<b;j++){
      // Distance normal to the arc, not horizontal error at a vertical tangent.
      const error=x=>Math.abs(Math.hypot(b/2-x-.5,b/2-j-.5)-b/2)
      if(Math.max(error(left[j]),error(l-1-right[j]))<=2)fit++
      const y0=minY+j
      if(Math.min(dist(rgb(img,Math.max(0,minX+left[j]-3),y0),fill),
        dist(rgb(img,Math.min(w-1,minX+right[j]+3),y0),fill))>=24)contrast++
    }
    const quality=Math.min(fit,contrast)/b
    if(quality<.95||Math.min(left[0],left[b-1])<2||
        items.some(t=>t.box.every((v,i)=>Math.abs(v-box[i])<=2))){
      tr?.event(side,minY,'fitOrDuplicate',box,{fit,contrast});continue
    }
    if(items.length>=policy.budget.objects){
      coverage.gaps.push({reason:'budget',side,box:[0,0,w,h],next:'分区补检圆角控件'})
      return
    }
    let n=0,same=0,spread=0
    for(let j=0;j<b;j+=Math.ceil(b/24))for(let i=0;i<l;i+=Math.ceil(l/24)){
      const delta=dist(rgb(img,minX+i,minY+j),fill)
      n++;same+=Number(delta===0);spread=Math.max(spread,delta)
    }
    tr?.event(side,minY,'curve',box,{fit,contrast})
    counter.proposed++
    items.push({type:'block',source:'capsule',box,quality,parent:parentOf(box,context.pairs,side),fill,
      sample:{box,n,share:same/n,spread,method:'外接框网格，非实心不推断填色'}})
  }
}
