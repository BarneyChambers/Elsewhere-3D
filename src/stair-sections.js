import {clamp,dot,lerp,sub} from './geo.js'
import {arc,flightList,inWell,local,turnTravel} from './stair-frame.js'

// The collision capsule follows a barrier all the way up. A sight line
// only hits the sloping guard, the edge of the slab, or the level rail.
// Evaluate the profile where the ray meets that particular segment.
export function throughBrace(wall,p,h,r){
  if(r>=.2)return false
  const {low,high,radius,top,offset}=wall.brace
  const axis=sub(wall.b,wall.a),w=Math.hypot(...axis),half=w/2-offset
  const z=Math.abs(dot(sub(p,wall.a),axis)/w-w/2),y=h-wall.y
  if(z>=half-.061-r||y>=top-.146-r)return false
  const pitch=(high-low)/(2*half)
  const delta=Math.abs(y-(low+high)/2)
  return Math.abs(delta-z*pitch)>(radius+r+.014)*Math.hypot(1,pitch)
}

export function aboveGuard(wall,p,h,r){
  const g=wall.guard
  if(!g||r>=.2)return false
  const [x,z]=sub(wall.b,wall.a)
  const k=clamp(((p[0]-wall.a[0])*x+(p[1]-wall.a[1])*z)/(x*x+z*z))
  const height=h-g.floor,i=Math.floor(height/g.rise),t=height-i*g.rise
  if(i<0||t<1.094+r)return false
  if(i>=g.levels-1)return true
  const edge=Math.max(g.a+(g.b-g.a)*k,g.c+(g.d-g.c)*k)
  return t>edge+1.127+r&&t<g.rise-.209-r
}

// Clip against the envelope of the tread noses, string and soffit. This
// also handles vertical projectiles and rays entirely inside the opening,
// where neither end ever crosses a railing. The test is independent of
// the render LOD and runs only for narrow rays near a fitted opening.
const cache=new WeakMap()
function clip(from,delta,low,high,range){
  if(Math.abs(delta)<1e-9)return from>=low&&from<=high
  const a=(low-from)/delta,b=(high-from)/delta
  range[0]=Math.max(range[0],Math.min(a,b))
  range[1]=Math.min(range[1],Math.max(a,b))
  return range[1]>=range[0]
}
export function stairTrace(s,p,y,q,z,r,limit=1){
  const x0=s.p[0]+s.u[0]*s.length*.5,x1=s.p[1]+s.u[1]*s.length*.5
  const pad=s.length*.5+s.half+r
  if(x0<Math.min(p[0],q[0])-pad||x0>Math.max(p[0],q[0])+pad||
    x1<Math.min(p[1],q[1])-pad||x1>Math.max(p[1],q[1])+pad)return limit
  const v=sub(q,p),dy=z-y,base=local(s,p),slab=[0,limit]
  const along=dot(v,s.u),across=dot(v,s.v)
  if(!clip(base[0],along,-r,s.length+r,slab)||!clip(base[1],across,-s.half-r,s.half+r,slab))return limit
  const delta=y-s.y
  const low=Math.max(0,Math.floor((Math.min(y,z)-s.y-r-.221)/s.rise))
  const high=Math.min(s.levels-2,Math.floor((Math.max(y,z)-s.y+r+.246)/s.rise))
  if(high<low)return limit
  if(s.kind==='wind'){
    const n=Math.ceil((slab[1]-slab[0])*(Math.hypot(...v)+Math.abs(dy))/.044)+1
    for(let j=0;j<=n;j++){
      const t=slab[0]+(slab[1]-slab[0])*j/n
      const a=base[0]+along*t-s.half,b=base[1]+across*t
      if(!inWell(s,lerp(p,q,t),r))continue
      const f=clamp((arc-Math.atan2(b,a))/(2*arc))
      const top=s.rise*Math.ceil(f*s.steps)/s.steps
      const bottom=s.design.frame==='stone'?s.rise*f-.085:top-.093
      const h=delta+t*dy
      if(h>=bottom-r&&h<=top+r+.006)return t
    }
    return limit
  }
  let flights=cache.get(s)
  if(!flights)cache.set(s,flights=flightList(s))
  for(const f of flights){
    const [a,b]=local(f,p),dx=dot(v,f.u),dz=dot(v,f.v)
    const bounds=slab.slice()
    if(!clip(a,dx,-r-.026,f.run+r,bounds)||!clip(b,dz,-f.half-r,f.half+r,bounds))continue
    const pitch=f.rise/f.run
    for(let level=low;level<=high;level++){
      const t=bounds.slice(),base=delta-level*s.rise-f.base
      if(clip(base-a*pitch,dy-dx*pitch,-.208-r,f.rise/f.steps+.019+r,t))limit=Math.min(limit,t[0])
    }
  }
  if(s.kind!=='straight'){
    const bounds=slab.slice()
    if(clip(base[0],along,s.run-r,s.length+r,bounds)&&
      (s.kind!=='elbow'||clip(base[1],across,s.half-s.turn-r,s.half+r,bounds))){
      if(s.winders){
        const n=Math.ceil((bounds[1]-bounds[0])*(Math.hypot(...v)+Math.abs(dy))/.029)+1
        for(let i=0;i<=n;i++){
          const t=bounds[0]+(bounds[1]-bounds[0])*i/n
          if(t>=limit)break
          const [x]=turnTravel(s,base[0]+along*t,base[1]+across*t)
          const k=Math.floor(x*s.steps/s.run)+1
          const h=delta+t*dy-s.rise*k/(2*s.steps+s.winders)
          if(h>=-.235-r&&h<=.012+r)return t
        }
      }else for(let level=low;level<=high;level++){
        const t=bounds.slice()
        if(clip(delta-(level+.5)*s.rise,dy,-.251-r,.013+r,t))limit=Math.min(limit,t[0])
      }
    }
  }
  return limit
}
