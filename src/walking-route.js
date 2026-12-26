import {add,dist,dist2} from './geo.js'

// A short, conservative route test on already loaded sectors. Each centre
// and midpoint has to support a full-height walking survivor. No jumps,
// swimming, breaking a window, opening a gate or loading another tile.
export const walkingStep=.82
const directions=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]
export function walkStep(s,from,p,y,radius=.33,rise=.4,ignore){
  if(!s.get(p))return
  const h=s.ground(p,y)
  if(!Number.isFinite(h)||Math.abs(y-h)>rise||s.water(p,h)||s.solid(p,h,radius+.008,1.74,ignore))return
  const hit=s.move(from,[p[0]-from[0],p[1]-from[1]],y,radius,1.74,ignore)
  if(dist2(hit,p)>1e-6)return
  return h
}

export function walkingRoute(s,from,y,to,reach,limit=8000,cross=walkStep){
  const fromCell={p:from,x:0,z:0,y,previous:null,steps:0}
  const buckets=[],seen=new Set([0])
  let minimum=0
  buckets[0]=[fromCell]
  let visits=0
  while(visits<limit){
    while(minimum<buckets.length&&!buckets[minimum]?.length)minimum++
    if(minimum===buckets.length)break
    const current=buckets[minimum].pop()
    visits++
    if(dist2(current.p,to)<3.5**2&&reach(current.p,current.y)){
      const points=[]
      for(let v=current;v;v=v.previous)points.push(v.p)
      return {points:points.reverse(),visits,y:current.y,p:current.p}
    }
    for(const [i,j] of directions){
      const x=current.x+i,z=current.z+j,key=x+z*2048
      if(Math.abs(x)>224||Math.abs(z)>224||seen.has(key))continue
      const p=add(from,[x,z],walkingStep)
      const mid=[(current.p[0]+p[0])*.5,(current.p[1]+p[1])*.5]
      const h=cross(s,current.p,mid,current.y)
      if(h===undefined)continue
      const next=cross(s,mid,p,h)
      if(next===undefined)continue
      seen.add(key)
      const steps=current.steps+(i&&j?1.4142:1),index=Math.floor(dist(p,to)*2+steps*.58)
      const bucket=buckets[index]??=[]
      bucket.push({x,z,p,y:next,steps,previous:current})
      minimum=Math.min(minimum,index)
    }
  }
  return {visits}
}
