import {letGo} from './cycles/parking.js'
import {strikeGrip} from './cycles/hand.js'
import {parkSide,restAngle} from './cycles/balance.js'
import {isBike} from './cycles/catalogue.js'
import {coachPlan} from './coach/plan.js'
import {clamp,heading} from './geo.js'
import {carSpec} from './range.js'
import {shedCargo} from './mantle.js'
import {cargoWeight} from './items.js'
import {frameStrike} from './road-plume.js'
import {recordKnock,recordStrike} from './crash/record.js'

// SAT in the moving car's frame. Treat the whole bumper as a face, so
// that a straight rear impact is centred even if one corner is seen first.
export function carPair(v,deck,tune,oldP,oldU){
  const b=deck.v
  const dx=b.p[0]-v.p[0]-b.u[1]*(deck.offset||0),dz=b.p[1]-v.p[1]+b.u[0]*(deck.offset||0)
  const x=dx*v.u[0]+dz*v.u[1],z=dz*v.u[0]-dx*v.u[1]
  const c=v.u[0]*b.u[0]+v.u[1]*b.u[1],s=v.u[0]*b.u[1]-v.u[1]*b.u[0]
  const l=tune.halfLength||2.164,w=v.tumble?.width||tune.halfWidth
  const L=deck.wreck?2.205:(deck.w||4.46)*.5,W=b.tumble?.width||(deck.wreck?.935:(deck.d||1.93)*.5)
  if(dx*dx+dz*dz>(Math.hypot(l,w)+Math.hypot(L,W)+.08)**2)return
  // A bumper can advance farther in one step than the width of a
  // grazing overlap. The shallowest face at the end is then the flank,
  // even if only the front crossed the frame. For a parked bike use the
  // separating axis that closed last. Existing contacts keep the usual
  // minimum penetration response. Include the change in heading.
  let nx=0,nz=0,depth=Infinity,entry=-1,x0,z0,ca,sa
  if(oldP){
    const ax=v.p[0]-oldP[0],az=v.p[1]-oldP[1]
    x0=x+ax*v.u[0]+az*v.u[1]
    z0=z+az*v.u[0]-ax*v.u[1]
    ca=v.u[0]*oldU[0]+v.u[1]*oldU[1]
    sa=v.u[0]*oldU[1]-v.u[1]*oldU[0]
  }
  for(let i=0;i<4;i++){
    const a=i===0?1:i===1?0:i===2?c:-s
    const d=i===0?0:i===1?1:i===2?s:c
    const h=x*a+z*d
    const radius=L*Math.abs(a*c+d*s)+W*Math.abs(d*c-a*s)
    const overlap=l*Math.abs(a)+w*Math.abs(d)+radius+.05-Math.abs(h)
    if(overlap<=0)return
    let fraction=-1
    if(oldP){
      const gap=Math.abs(x0*a+z0*d)-l*Math.abs(a*ca+d*sa)-w*Math.abs(d*ca-a*sa)-radius
      // The safety skin alone cannot catch a parallel pass.
      if(overlap<=.05&&Math.abs(gap+overlap-.05)<1e-6)return
      if(gap>=.05)fraction=(gap-.05)/(gap-.05+overlap)
    }
    if(fraction>entry||fraction===entry&&overlap<depth){
      entry=fraction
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

export function looseBike(g,b){
  // A replay owns private vehicle copies. An ordinary network replica
  // must leave the server's bike and any rider picking it up alone.
  return isBike(b)&&b.id!==g.driving&&b.id!==g.board?.id&&b.id!==g.passenger&&b.id!==g.partner?.ride&&
    !g.driverOf?.(b.id)&&!g.passengerOf?.(b.id)&&
    (!g.serverReplica||!!g.driveLoads)
}
function wake(g,b,wreck,bike){
  if(!bike&&isBike(b)||b.traffic&&(g.serverReplica||g.coopWorld?.projectedCar?.(b)))return false
  // An occupied car already has a physics owner. Apply the collision
  // impulse without zeroing its motion or integrating it a second time.
  if(g.driverOf?.(b.id))return true
  if(b.rolling)return true
  if(b.tow||!bike&&g.rolling.size>=8)return false
  const incoming=b.traffic?b.v:0
  if(b.traffic&&!g.traffic.recover(g,b,'collision'))return false
  if(!bike)shedCargo(g,b)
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

// A sidecar pinned against a wall can stop and wake again in adjacent
// substeps. Charge one impact while the bumper remains in contact. This
// short-lived contact history belongs to the body, never to its save ID.
const contacts=new WeakMap()
function damageFrame(g,b,v,closing,c,plan){
  const last=contacts.get(b)
  const continuing=last&&last.id===v.id&&(b.pushedBy===v.id||g.time-last.time<.22)
  if(continuing)last.time=g.time
  else contacts.set(b,{id:v.id,time:g.time})
  if(!continuing&&closing>2.15){
    b.hp=Math.max(0,b.hp-(closing-2.15)**1.39*.345)
    frameStrike(g,b,v,c,closing,plan)
  }
}

function mass(g,car,spec){
  if(car.wreck)return spec.kg*1.26
  return spec.totalKg??(spec.kg+(car.rack?24:0)+cargoWeight(g,'boot/'+car.id)+(car.id===g.driving?g.load:0))
}

function deflect(c,b,closing){
  // An off-centre strike turns the machine around the contact point.
  // On the centreline a rear wheel slips towards the fall. A crosswise
  // machine slides along its fork. Allow for oblique normals which
  // already send the bike away from the car's path.
  const lean=b.fall?.side||Math.sign(b.tip||0)
  const offset=c.arm-c.lever
  let steer
  if(Math.abs(c.lever)>.36)steer=-Math.sign(c.lever)
  else if(Math.abs(offset)>.12)steer=Math.sign(offset)
  else steer=Math.abs(c.forward)>.8?-lean*Math.sign(c.forward):Math.sign(c.side)
  const speed=clamp((closing-1.4)/6)
  const rake=.236+.092*Math.abs(c.side)+.115*clamp(Math.abs(c.lever))
  return steer*Math.max(0,Math.max(Math.min(Math.abs(offset)*.38,.32),speed*rake)-Math.abs(c.nz)*.9)
}

// Impulse per kg of the striker. The other body's translational and
// rotational inverse masses enter the same constraint as the striker's.
// A parked vehicle resists a parking nudge. A moving one remains free.
export function exchange(g,v,tune,c,closing,sliding){
  const {other:b,lever,forward,side}=c
  const self=1+c.arm*c.arm/tune.inertia
  let ratio=0,other,frame
  if(b){
    closing+=(b.v||0)*forward+(b.lateral||0)*side+(b.spin||0)*lever
    sliding-=(b.v||0)*side-(b.lateral||0)*forward
    if(closing>.4)strikeGrip(g,b,closing)
    const unattended=looseBike(g,b)
    const free=unattended&&(tune.totalKg??tune.kg)>0
    const parked=free&&!b.rolling&&!b.fall&&v.id===g.driving&&tune.kg
    const knock=free&&!b.rolling&&!b.fall&&v.id!==g.driving&&tune.totalKg
    if(unattended&&!free&&closing>1.08&&!b.tip)letGo(g,b,0,-side*closing)
    if(closing>=.001&&(free||b.rolling||closing>(c.wreck?3.15:1.83))&&wake(g,b,c.wreck,free)){
      if(free){
        // A bike's model number also indexes the car catalogue. Use
        // the actual frame mass and rectangular yaw inertia per kg.
        frame=coachPlan(b)
        const width=frame.sidecar?frame.left+frame.w:2*frame.w
        other={kg:frame.kg,inertia:(frame.L*frame.L+width*width)/12}
        if(parked)recordStrike(g,v,b,c,mass(g,b,other),closing)
        else if(knock)recordKnock(g,v,b,mass(g,b,other),closing)
        damageFrame(g,b,v,closing,c,frame)
        b.pushedBy=v.id
        const across=Math.abs(side)>.25?-side:Math.abs(lever-c.arm)>.025?
          Math.sign((lever-c.arm)*forward):parkSide(b,true)
        // A frame left leaning against a wall can fall the rest of
        // the way if a second impact frees it.
        if(closing>(frame.pedal?.42:1.08)&&!frame.sidecar&&!b.fall&&
          (!b.tip||Math.abs(b.tip)<Math.abs(restAngle(frame,Math.sign(b.tip),b.crank))-.001)){
          letGo(g,b,0,closing*across)
        }
      }else other=carSpec(b)
      ratio=mass(g,v,tune)/mass(g,b,other)
    }
  }
  if(closing<.001)return
  const rebound=clamp((closing-1.12)*.029,0,b?.108:.176)
  const denominator=self+(ratio?ratio*(1+lever*lever/other.inertia):0)
  // The frame buckles and slips under the bumper. A hit near the end
  // of the bumper deflects it outwards, with equal recoil on the car.
  // An outrigger supports a sidecar at bumper height even at rest, so
  // it must separate like a rigid body instead of folding underneath.
  const folds=!!frame&&!frame.sidecar
  const transfer=folds?(frame.pedal?Math.min(26,closing*.84):Math.min(23,closing*.74)):closing*(1+rebound)
  // Split the bumper impulse without adding energy on a diagonal.
  const deflection=folds?deflect(c,b,closing):0
  const impulse=transfer/denominator/Math.sqrt(1+deflection*deflection)
  const friction=clamp(sliding/(1+ratio),-impulse*.216,impulse*.216)+impulse*deflection
  if(ratio){
    b.v-=ratio*(impulse*forward-friction*side)
    b.lateral-=ratio*(impulse*side+friction*forward)
    const limit=frame?(frame.pedal?7.8:frame.sidecar?3.4:5.4):2.76
    b.spin=clamp(b.spin-ratio*impulse*lever/other.inertia,-limit,limit)
  }
  return {closing,sliding,impulse,friction,bike:!!frame,folds}
}

// While a heavy frame is folding, the bumper can catch up with the
// rotating bars. Resolve just the remaining closing speed against the
// rounded face. Give the car equal recoil and charge no new hit.
export function carryBike(g,b,plan,u,c){
  if(!b.fall||Math.abs(b.tip)<.43||b.pushedBy!==g.driving)return
  const a=g.vehicles[b.pushedBy]
  if(!a||isBike(a)||a.tumble||Math.abs(a.v)<4)return
  const forward=a.u[0]*u[0]+a.u[1]*u[1],side=a.u[0]*u[1]-a.u[1]*u[0]
  const sign=Math.sign(a.v)
  if(sign*(c.nx*forward-c.nz*side)<.6)return
  const across=(b.p[1]-a.p[1])*a.u[0]-(b.p[0]-a.p[0])*a.u[1]
  const drift=side*b.v+forward*b.lateral-a.lateral
  const edge=Math.sign(across+drift*.18)*.46
  const speed=sign*(a.v-forward*b.v+side*b.lateral)-edge*drift
  if(speed<2||Math.abs(drift)>=3.2)return
  const ratio=mass(g,b,plan)/mass(g,a,carSpec(a))
  const push=speed*.73*(1-Math.abs(drift)/3.2)/((1+edge*edge)*(1+ratio))
  b.v+=push*(forward*sign+side*edge)
  b.lateral+=push*(-side*sign+forward*edge)
  a.v-=sign*push*ratio
  a.lateral-=edge*push*ratio
}

// A loose machine can catch the next bike before the bumper gets there.
// Continue solving in one direction while the frames are touching. The
// reverse pair belongs to the same contact. Limit secondary wake-ups.
export function shuntBike(g,v,plan,centre,u,w,d,id){
  const deck=g.space.decks.get(id)
  if(!deck?.plan?.cycle||!looseBike(g,deck.v))return false
  const following=deck.v.rolling&&(deck.v.pushedBy===v.id||plan.sidecar&&!deck.plan.sidecar)
  if(!following&&(deck.v.rolling||g.rolling.size>=8))return false
  const tune={halfLength:w*.5,halfWidth:d*.5,inertia:(w*w+d*d)/12,
    totalKg:plan.kg+cargoWeight(g,'boot/'+v.id)}
  const c=carPair({p:centre,u},deck,tune)
  if(!c)return false
  const {nx,nz,arm}=c
  const close=-(v.v*nx+v.lateral*nz+v.spin*arm)
  if(!following&&close<.44)return false
  const hit=exchange(g,v,tune,c,close,v.v*nz-v.lateral*nx)
  if(!hit?.bike)return following
  v.v+=hit.impulse*nx-hit.friction*nz
  v.lateral+=hit.impulse*nz+hit.friction*nx
  v.spin=clamp(v.spin+hit.impulse*arm/tune.inertia,-5.4,5.4)
  return true
}

// Rider and trailer steering constrain yaw and lateral travel. Keep their
// own narrow contact shapes, transferring only longitudinal recoil to the
// rider or tow car. A zero return means this contact was already handled.
export function brushBike(g,v,deck,totalKg,p,u,halfLength,halfWidth){
  if(!deck?.plan?.cycle||!looseBike(g,deck.v))return
  if(deck.v.pushedBy===v.id)return 0
  const c=carPair({p,u},deck,{halfLength,halfWidth})
  if(!c||c.depth>.36)return 0
  const {nx,nz,arm}=c,lateral=v.lateral||0
  const close=-(v.v*nx+lateral*nz+(v.spin||0)*arm)
  if(close<.001)return 0
  const hit=exchange(g,v,{totalKg,inertia:Infinity},c,close,v.v*nz-lateral*nx)
  return hit?hit.impulse*nx-hit.friction*nz:0
}
