import {Euler,Matrix4,Vector2,Vector4} from 'three'
import {bounds} from './geo.js'
import {carRotation} from './driver.js'
import {cabinPlan,nearbyCover} from './weather-cover.js'

const pose=new Euler()
export function cabinUniforms(){
  return {cabLocal:{value:new Matrix4()},cabBase:{value:new Vector4()},cabCrown:{value:new Vector4()},
    cabHeights:{value:new Vector2()}}
}
// Runs after Fleet has solved the suspension. Use the same pose as the
// driver's mesh (including peer interpolation and a tipped body's slide).
export function writeCabin(u,v,origin){
  const plan=v?.u&&v.p&&cabinPlan(v)
  if(!plan){u.cabCrown.value.w=0;return}
  const slide=v.tumble?.offset||0
  u.cabLocal.value.makeRotationFromEuler(carRotation(v,pose)).setPosition(
    v.p[0]-origin[0]-v.u[1]*slide,v.y+(v.ride||0),v.p[1]-origin[1]+v.u[0]*slide).invert()
  u.cabBase.value.set(plan.rear-.028,plan.front+.028,plan.glassW+.029,plan.floor-.052)
  u.cabCrown.value.set(plan.cabEnd-.038,plan.crown+.038,plan.roofW+.041,Math.min(plan.top+.14,plan.roof+.019))
  u.cabHeights.value.set(plan.sill,1/Math.max(.1,plan.top-plan.sill))
}
export const cabinMask=`
uniform mat4 cabLocal;
uniform vec4 cabBase,cabCrown;
uniform vec2 cabHeights;
bool inCabin(vec3 p){
 if(cabCrown.w<=0.)return false;
 vec3 q=(cabLocal*vec4(p,1.)).xyz;
 if(q.y<cabBase.w||q.y>cabCrown.w)return false;
 vec3 shell=mix(cabBase.xyz,cabCrown.xyz,clamp((q.y-cabHeights.x)*cabHeights.y,0.,1.));
 return q.x>=shell.x&&q.x<=shell.y&&abs(q.z)<shell.z;
}`

// A first approach and a courtyard have no occupied room. Select one
// nearby exterior mask, using the same bounded list as open shelter.
export function approachingRoof(g){
  const row=nearbyCover(g.space,g.p)
  if(!row)return
  let best=36,selected
  const [x,z]=g.p
  for(const f of row.rooms){
    const r=f.shelter||f,b=r.box
    if(!b||!r.p||!Number.isFinite(r.top)||g.y>r.top+6||g.y<f.y-3)continue
    const dx=Math.max(b[0]-x,x-b[2],0),dz=Math.max(b[1]-z,z-b[3],0)
    const d=dx*dx+dz*dz
    if(d<best){best=d;selected=r}
  }
  return selected
}

// Pass a dry deck to the ground and public-walk materials only when
// its four edges describe a rectangle. Bent bores retain the exact
// outline for particles without painting an imaginary dry bounding box.
const frames=new WeakMap()
function deckFrame(room){
  const branch=room.cross?.[1]||room.holes?.length&&bounds(room.holes[0])
  const [a,b,c,d]=room.p
  const x=b[0]-a[0],z=b[1]-a[1],u=d[0]-a[0],v=d[1]-a[1]
  const length=Math.hypot(x,z),width=Math.hypot(u,v)
  let frame=length>.1&&width>.1&&Math.abs(x*u+z*v)<.0001&&
    Math.abs(c[0]-b[0]-u)+Math.abs(c[1]-b[1]-v)<.001&&
    {x:(a[0]+c[0])*.5,z:(a[1]+c[1])*.5,u:x/length,v:z/length,l:length*.5,w:width*.5,branch}
  if(room.cross){
    const [west,north,east,south]=room.cross[0]
    frame={x:(west+east)*.5,z:(north+south)*.5,u:1,v:0,l:(east-west)*.5,w:(south-north)*.5,branch}
  }else if(branch&&(!room.holes[0].every(([x,z])=>
    (x===branch[0]||x===branch[2])&&(z===branch[1]||z===branch[3]))||room.holes[0].length!==4))frame=false
  frames.set(room,frame)
  return frame
}
export function writeDeck(u,g,room,origin){
  const axis=u.walkAxis.value,centre=u.walkOrigin.value
  axis.w=centre.w=0
  if(g.flight||g.pilot||g.helm||g.swimming||g.room||u.wet.value<=.42&&u.powder.value<=.023&&u.rain.value<=.01)return
  centre.y=g.y
  if(g.localWeather?.sector?.isles)centre.w=1
  if(!room?.walk&&!room?.military)return
  if(!room.cross&&room.p.length!==4||room.holes?.length>1){centre.w=0;return}
  const f=frames.get(room)??deckFrame(room)
  if(!f){centre.w=0;return}
  centre.x=f.x-origin[0];centre.z=f.z-origin[1]
  axis.set(f.u,f.v,f.l,f.w)
  if(f.branch){
    const [a,b,c,d]=f.branch
    u.walkBranch.value.set(a-origin[0],b-origin[1],c-origin[0],d-origin[1])
    centre.w=room.cross?3:2
  }
}

// A crossing toggles once for the outside wall, then once more for
// each opening. Close every ring separately. Keep exact vertices for
// ordinary plans, including courtyards and the surveyed mountain bore.
export const roofLimit=48
const outlines=new WeakMap()
function compact(rings,count){
  // Very elaborate outlines are rare. Preserve the openings and remove
  // the least significant turns once, never in the per-drop loop.
  const result=rings.map(r=>r.slice())
  while(count>roofLimit){
    let area=Infinity,ring,index
    for(const r of result)if(r.length>3)for(let i=0;i<r.length;i++){
      const a=r[(i+r.length-1)%r.length],b=r[i],c=r[(i+1)%r.length]
      const turn=Math.abs((a[0]-b[0])*(c[1]-b[1])-(a[1]-b[1])*(c[0]-b[0]))
      if(turn<area){area=turn;ring=r;index=i}
    }
    if(!ring)return []
    ring.splice(index,1)
    count--
  }
  return result
}
export function writeOutline(u,room,origin){
  const [x,z]=origin,b=room.box
  u.roofBounds.value.set(b[0]-x,b[1]-z,b[2]-x,b[3]-z)
  u.roofHeight.value=room.top
  if(room.grade)u.roofGrade.value.fromArray(room.grade)
  else u.roofGrade.value.set(0,0)
  let rings=outlines.get(room)
  if(!rings){
    rings=room.holes?.length?[room.p,...room.holes]:[room.p]
    const count=rings.reduce((n,r)=>n+r.length,0)
    if(count>roofLimit)rings=compact(rings,count)
    if(!room.tunnel)outlines.set(room,rings)
  }
  let n=0
  for(const ring of rings)for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    u.roofEdges.value[n++].set(a[0]-x,a[1]-z,b[0]-x,b[1]-z)
  }
  u.roofCount.value=n
}
