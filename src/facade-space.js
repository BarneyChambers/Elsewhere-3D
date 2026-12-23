import {buildingHeight} from '../Elsewhere/src/grade.js'
import {add,area,clamp,dist,dot,normal,ringsIntersect,sub,unit} from './geo.js'

// Work in the wall's local frame. Check the full projection and its end
// returns, including small corners which a row of point samples misses.
// A neighbour behind the wall must not suppress its exposed street face.
// The broad phase also accepts the longer building list used by the horizon.
export function facadeSpace(f,{q,u,out,len},blocks,depth=1.6,returnWidth=0){
  const left=-returnWidth,right=len+returnWidth
  const a=q(left),b=q(right),c=q(left,depth),d=q(right,depth)
  const x0=Math.min(a[0],b[0],c[0],d[0]),x1=Math.max(a[0],b[0],c[0],d[0])
  const z0=Math.min(a[1],b[1],c[1],d[1]),z1=Math.max(a[1],b[1],c[1],d[1])
  const p=q(0)
  let gap=depth,rise=0
  for(const g of blocks||[]){
    if(g.kind!=='area'||!g.tags.building||g.id===f.id)continue
    if(g.box[2]<x0||g.box[0]>x1||g.box[3]<z0||g.box[1]>z1)continue
    let lo=Infinity,hi=-Infinity,near=Infinity,far=-Infinity
    for(const point of g.p){
      const v=sub(point,p),x=dot(v,u),z=dot(v,out)
      lo=Math.min(lo,x);hi=Math.max(hi,x)
      near=Math.min(near,z);far=Math.max(far,z)
    }
    if(hi<=left||lo>=right||far<=.001||near>=depth)continue
    gap=Math.min(gap,Math.max(0,near))
    // Allow a storey of clearance for a change of grade or neighbouring roof.
    rise=Math.max(rise,buildingHeight(g.tags)+3.18)
  }
  return {gap,rise}
}

// A folded or L-shaped frontage can face its own return. Test the actual
// apron rather than the centre of a wall before projecting beyond it.
export function projection(f,w,blocks){
  const {q,len}=w
  let {gap}=facadeSpace(f,w,blocks,2.15)
  if(f.p.length>4&&gap>.12){
    for(const depth of [gap,.86,.38]){
      if(depth>gap)continue
      const zone=[q(.06,.012),q(len-.06,.012),q(len-.06,depth),q(.06,depth)]
      if(!ringsIntersect(zone,f.p))return depth
    }
    return 0
  }
  return gap
}

// Use the same outward wall frame in metres as the walkable building.
// Keep the phase tied to the wall index through changes of origin.
export function outsideWall(f,index,levels,blocks){
  const a=f.p[index],b=f.p[(index+1)%f.p.length]
  const len=dist(a,b)
  if(len<2.62)return
  const flip=area(f.p)>0?-1:1,u=unit(sub(b,a)),out=normal(u).map(x=>x*flip)
  const cols=clamp(Math.floor(len/2.7),1,28)
  const q=(x,d=0)=>add(add(a,u,x),out,d)
  const w={q,len,u,out,index,cols,levels}
  w.gap=projection(f,w,blocks)
  return w
}
