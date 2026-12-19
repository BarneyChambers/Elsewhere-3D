import {letGo} from './cycles/parking.js'
import {isBike} from './cycles/catalogue.js'
import {clamp,heading} from './geo.js'
import {carSpec} from './range.js'
import {shedCargo} from './mantle.js'
import {cargoWeight} from './items.js'

// SAT in the moving car's frame. Treat the whole bumper as a face, so
// that a straight rear impact is centred even if one corner is seen first.
export function carPair(v,deck,tune){
  const b=deck.v
  const dx=b.p[0]-v.p[0]-b.u[1]*(deck.offset||0),dz=b.p[1]-v.p[1]+b.u[0]*(deck.offset||0)
  const x=dx*v.u[0]+dz*v.u[1],z=dz*v.u[0]-dx*v.u[1]
  const c=v.u[0]*b.u[0]+v.u[1]*b.u[1],s=v.u[0]*b.u[1]-v.u[1]*b.u[0]
  const l=tune.halfLength||2.164,w=v.tumble?.width||tune.halfWidth
  const L=deck.wreck?2.205:(deck.w||4.46)*.5,W=b.tumble?.width||(deck.wreck?.935:(deck.d||1.93)*.5)
  if(dx*dx+dz*dz>(Math.hypot(l,w)+Math.hypot(L,W)+.08)**2)return
  let nx=0,nz=0,depth=Infinity
  for(let i=0;i<4;i++){
    const a=i===0?1:i===1?0:i===2?c:-s
    const d=i===0?0:i===1?1:i===2?s:c
    const h=x*a+z*d
    const overlap=l*Math.abs(a)+w*Math.abs(d)+L*Math.abs(a*c+d*s)+W*Math.abs(d*c-a*s)+.05-Math.abs(h)
    if(overlap<=0)return
    if(overlap<depth){
      depth=overlap
      const sign=h>0?-1:1
      nx=a*sign;nz=d*sign
    }
  }
  const h=l*Math.abs(nx)+w*Math.abs(nz)
  // Intersect the two support faces along the contact tangent. At an
  // oblique angle one face collapses to the leading corner of the box.
  const projection=(a,b,len,wid,offset)=>{
    const along=Math.abs(a)<.012,across=Math.abs(b)<.012
    const mid=offset+(along?0:-len*Math.sign(a)*b)+(across?0:wid*Math.sign(b)*a)
    const radius=(along?len:0)+(across?wid:0)
    return [mid-radius,mid+radius]
  }
  const a=projection(nx,nz,l,w,0)
  const q=nx*c+nz*s,r=nz*c-nx*s
  const offset=x*nz-z*nx
  const bSide=projection(q,r,L,W,0)
  const low=Math.max(a[0],offset-bSide[1]),high=Math.min(a[1],offset-bSide[0])
  const arm=clamp((low+high)*.5,a[0],a[1])
  return {nx,nz,depth,arm,x:-h*nx+nz*arm,z:-h*nz-nx*arm,entity:b.id,
    other:b,lever:arm-offset,forward:q,side:r,wreck:deck.wreck}
}

function wake(g,b,wreck){
  if(isBike(b)||b.traffic&&(g.serverReplica||g.coopWorld?.projectedCar?.(b)))return false
  // An occupied car already has a physics owner. Apply the collision
  // impulse without zeroing its motion or integrating it a second time.
  if(g.driverOf?.(b.id))return true
  if(b.rolling)return true
  if(b.tow||g.rolling.size>=8)return false
  const incoming=b.traffic?b.v:0
  if(b.traffic&&!g.traffic.recover(g,b,'collision'))return false
  shedCargo(g,b)
  b.rolling=true;b.modified=true;b.yaw??=heading(b.u)
  b.v=incoming;b.lateral=b.spin=0
  g.rolling.set(b.id,b)
  if(wreck){
    b.wreck=true
    g.space.detachWreck(b)
    g.wreckage[b.id]=b
    g.reindex(false)
  }
  return true
}

// Impulse per kg of the striker. The other body's translational and
// rotational inverse masses enter the same constraint as the striker's.
// A parked vehicle resists a parking nudge. A moving one remains free.
export function exchange(g,v,tune,c,closing,sliding){
  const {other:b,lever,forward,side}=c
  const self=1+c.arm*c.arm/tune.inertia
  let ratio=0,other
  if(b){
    closing+=(b.v||0)*forward+(b.lateral||0)*side+(b.spin||0)*lever
    sliding-=(b.v||0)*side-(b.lateral||0)*forward
    if(closing>1.08&&isBike(b)&&!b.tip)letGo(g,b,0,-side*closing)
    if(closing>0&&(b.rolling||closing>(c.wreck?3.15:1.83))&&wake(g,b,c.wreck)){
      other=carSpec(b)
      const mass=(car,spec)=>car.wreck?spec.kg*1.26:spec.kg+(car.rack?24:0)+cargoWeight(g,'boot/'+car.id)+(car.id===g.driving?g.load:0)
      ratio=mass(v,tune)/mass(b,other)
    }
  }
  if(closing<.001)return
  const rebound=clamp((closing-1.12)*.029,0,b?.108:.176)
  const denominator=self+(ratio?ratio*(1+lever*lever/other.inertia):0)
  const impulse=closing*(1+rebound)/denominator
  const friction=clamp(sliding/(1+ratio),-impulse*.216,impulse*.216)
  if(ratio){
    b.v-=ratio*(impulse*forward-friction*side)
    b.lateral-=ratio*(impulse*side+friction*forward)
    b.spin=clamp(b.spin-ratio*impulse*lever/other.inertia,-2.76,2.76)
  }
  return {closing,sliding,impulse,friction}
}
