import {clamp,dist2} from './geo.js'
import {pressure} from './loose-props.js'

// The road material, tyre solver and spray all use the same head of water.
// Most streets have no active leaks, including a dry deck above another road.
export const roadWetness=g=>clamp(((g.wet||0)-.25)*1.42)
export const poolRadius=(g,f)=>1.67*clamp((g.time-f.at)*.57)
export const poolWetness=(g,f)=>clamp(pressure(g,f)*4)
const rise=.45
export function poolAt(g,p,y){
  if(!g.leaks?.size||y==null)return 0
  let water=0
  for(const f of g.leaks){
    if(g.time<=f.at||Math.abs(f.y-.17-y)>rise||dist2(f.p,p)>poolRadius(g,f)**2)continue
    water=Math.max(water,poolWetness(g,f))
    if(water===1)break
  }
  return water
}

// Keep all eight triangles on the valve's own deck. On a steep kerb
// shorten a spoke instead of suspending the water at axle height. Most
// spokes need one height query, shared by the two neighbouring faces.
const axes=Array.from({length:8},(_,i)=>[Math.cos(Math.PI*.25*i)*1.14,Math.sin(Math.PI*.25*i)*1.14])
export function poolRim(space,f,radius){
  const floor=f.y-.17
  return axes.map(([x,z])=>{
    let r=radius
    for(let j=0;j<4;j++){
      const p=[f.p[0]+x*r,f.p[1]+z*r]
      const y=space.get(p)?space.height(p,floor):Infinity
      const delta=Math.abs(y-floor)
      if(delta<=rise)return [p[0],y+.017,p[1],x,z]
      r*=clamp((rise-.029)/delta,.29,.84)
    }
    return [f.p[0],floor+.017,f.p[1],x,z]
  })
}

// Atmospheric wetness is already applied once to the vehicle. A wheel
// crossing the small flooded patch loses only the remaining dry grip.
// Keep both the immutable lane and the common dry path allocation-free.
export function pooledTyre(s,pool,wet,loss){
  if(!pool)return s
  const base=s.covered?0:wet
  const ratio=(1-loss*Math.max(base,pool))/(1-loss*base)
  return {...s,pool,grip:s.grip*ratio}
}
