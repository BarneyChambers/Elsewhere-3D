import {clamp,decay,facing,TAU} from '../geo.js'
import {currentAt} from '../water-current.js'
import {sampleWaves} from '../waves.js'
import {boatPlan} from './plan.js'

export function makeBoat({id,order,p,y,yaw,site,water,boarding,depth}){
  const plan=boatPlan(order)
  if(!plan)return
  return {id,order:plan.order,plan,p:p.slice(),u:facing(yaw),yaw,y,waterY:y,site,kind:water,
    boarding,depth:depth??plan.draft+.45,v:0,drift:0,spin:0,heave:0,pitch:0,roll:0,
    rollRate:0,pitchRate:0,phase:0,trim:0,steer:0,throttle:0,distance:0,fuel:plan.fuel,hp:100,
    lights:false,first:false,crew:false,modified:false,waiting:false,grounded:false}
}

// All seat, camera and attachment positions use the same YXZ transform
// as the rendered hull. Local -Z points forward and +X to starboard.
export function boatPoint(b,[x,y,z],out=[]){
  const sr=Math.sin(b.roll),cr=Math.cos(b.roll),sp=Math.sin(b.pitch),cp=Math.cos(b.pitch)
  const side=cr*x-sr*y,up=sr*x+cr*y,aft=sp*up+cp*z
  out[0]=b.p[0]-b.u[1]*side-b.u[0]*aft
  out[1]=b.y+cp*up-sp*z
  out[2]=b.p[1]+b.u[0]*side-b.u[1]*aft
  return out
}

export function stopBoat(b){
  b.v=b.throttle=b.drift=b.spin=b.steer=0
  b.waiting=b.harbour=b.grounded=false
  b.contact=null
}

// Longitudinal drag blends a low speed viscous term with the square of
// speed. Rated thrust just balances resistance at the design speed.
function thrust(b,p,throttle,stop,slow,dt){
  const stern=b.v<0,rate=stern?p.reverse:p.speed
  const a=p.accel,ratio=Math.abs(b.v)/rate
  const drag=(stern?.61:1)*a*ratio*(.18+.82*ratio)+Math.abs(b.v*b.spin)*.14
  const push=stop?0:throttle*a*(throttle<0?.61:1)
  const coast=!throttle?.11+.044*Math.abs(b.v):0
  const brake=stop?1.21+.68*a:0
  let v=b.v+push*dt
  v-=Math.sign(v)*Math.min(Math.abs(v),(drag+coast+brake)*dt)
  // At the pier the lever governs displacement speed. Entering this mode
  // at speed still costs stopping distance.
  if(slow&&Math.abs(v)>1.85)v=Math.sign(v)*Math.max(1.85,Math.abs(b.v)-(a+1.4)*dt)
  return clamp(v,-p.reverse,p.speed)
}

// Hold station automatically beside a jetty. Release gradually over the
// first knot of way so that a stopped or unattended hull never drifts.
function hullFlow(space,p,v,drift){
  const speed=Math.hypot(v,drift)
  if(speed<=.05)return null
  const flow=currentAt(space,p)
  if(!flow||speed>=.58)return flow
  const a=(speed-.05)/.53,k=a*a*(3-2*a)
  return [k*flow[0],k*flow[1]]
}

export function hullVelocity(space,b){
  const flow=hullFlow(space,b.p,b.v,b.drift)
  return [b.u[0]*b.v-b.u[1]*b.drift+(flow?.[0]??0),
    b.u[1]*b.v+b.u[0]*b.drift+(flow?.[1]??0)]
}

function step(b,gas,turn,brake,slow,dt,clear,consume,space){
  const p=b.plan
  const steer=decay(b.steer,turn,p.tiller?8:5.6,dt)
  const available=b.fuel>0&&b.hp>0
  const lever=slow?gas*.52:gas
  const throttle=brake||!available?0:decay(b.throttle,lever,gas?4.1:7.6,dt)
  const power=Math.abs(throttle)>.002?throttle:0
  const v=thrust(b,p,power,brake,slow,dt)
  const pace=Math.abs(v),speed=(v+b.v)*.5
  // Slow boats describe an arc in boat lengths. In a fast turn the
  // available side force bounds yaw rate. Preserve lateral momentum as
  // the hull rotates, then let the keel arrest sideslip.
  const maxRate=Math.min(1.01,(p.hull==='tunnel'?7.9:6.3)/Math.max(1,pace))
  const wheel=steer*v*(p.drive==='jet'?1.22:.91)/p.length
  const spin=pace<.03?0:decay(b.spin,clamp(wheel,-maxRate,maxRate),3.1+12/p.length,dt)
  const rotation=(b.spin+spin)*.5*dt
  const yaw=(b.yaw+rotation+TAU*1.5)%TAU-Math.PI
  const side=b.drift*Math.cos(rotation)-speed*Math.sin(rotation)
  const damping=2.05+Math.min(2.8,p.draft*2.1+pace*.09)
  const drift=Math.abs(side)<.0001?0:side*Math.exp(-damping*dt)
  const cross=(b.drift+drift)*.5
  const a=b.yaw+rotation*.5,s=Math.sin(a),c=Math.cos(a)
  if(speed||cross||rotation){
    // Add stream set to velocity over ground. Propeller thrust, drag,
    // fuel and sideslip are all relative to the surrounding water.
    const flow=hullFlow(space,b.p,speed,cross)
    const east=s*speed+c*cross+(flow?.[0]??0),south=s*cross-c*speed+(flow?.[1]??0)
    const pos=[b.p[0]+east*dt,b.p[1]+south*dt]
    // Only commit a checked step. Late sectors preserve helm and fuel,
    // hard contacts leave the hull at its last valid position.
    const q=clear(pos,yaw,p)
    if(!q.ok){
      if(q.reason==='unloaded')return q
      const impact=Math.hypot(east,south,spin*p.length*.5)
      stopBoat(b)
      // Project the actual approach over ground before the hull stops.
      // A broadside collision has no reliable fore/aft escape direction.
      const along=east*s-south*c,across=east*c+south*s
      const approach=Math.abs(along)>Math.abs(across)?Math.sign(along):0
      return {...q,impact,approach}
    }
    b.waterY=q.level;b.depth=q.depth;b.kind=q.kind
    b.p=pos;b.u=facing(yaw);b.yaw=yaw
    b.distance+=Math.hypot(east,south)*dt
    b.boarding=null
  }
  b.v=v;b.drift=drift;b.spin=spin;b.steer=steer;b.throttle=power
  if(power){
    // Game consumption is stored as litres or kWh, never a percentage.
    const kWh=p.kw*power*power*dt/3600
    if(consume)b.fuel=Math.max(0,b.fuel-kWh*(p.drive==='electric'?1.08:.314))
    b.phase=(b.phase+power*113*dt)%TAU
  }
}

export function advanceHull(b,input,dt,clear,consume,space){
  const gas=clamp((+!!input.w-+!!input.s)||input.gas||input.pad?.gas||0,-1,1)
  const steer=clamp((+!!input.d-+!!input.a)||input.steer||input.pad?.steer||0,-1,1)
  const brake=input.jump||input.pad?.lock||input.pad?.opposed||input.w&&input.s
  // Bound the movement of the furthest end through a steering sweep.
  const sector=space?.get?.(b.p)
  const stream=sector?.waterCurrent||sector?.riverFlow?1.25:0
  const travel=stream+Math.hypot(b.v,b.drift)+(Math.abs(b.spin)+.36)*b.plan.length*.55+b.plan.accel*dt
  const count=Math.max(1,Math.ceil(dt*60-1e-8),Math.ceil(travel*dt/.29))
  const slow=!!(input.slow||input.pad?.slow)
  let hit
  for(let i=0;i<count;i++){
    hit=step(b,gas,steer,brake,slow,dt/count,clear,consume,space)
    if(hit)break
  }
  b.harbour=slow
  b.waiting=hit?.reason==='unloaded'
  // Tiny checked steps towards a wall can alternate with rejected ones.
  // Keep the advice stable until we pull away or travel a full substep.
  if(hit)b.contact=b.waiting?null:{approach:hit.approach,reason:hit.reason,at:b.distance}
  else if(b.contact&&(b.v*b.contact.approach<0||b.distance-b.contact.at>.3))b.contact=null
  b.grounded=!!b.contact
  return hit
}

// Analytic, critically damped response for a shifted equilibrium. Keeps
// the waterline stable under a variable frame rate and long pauses.
function suspension(b,field,velocity,target,w,dt,reset){
  if(reset){b[field]=target;b[velocity]=0;return}
  const x=b[field]-target,r=b[velocity],d=(r+w*x)*dt,a=Math.exp(-w*dt)
  b[field]=target+(x+d)*a
  b[velocity]=(r-w*d)*a
}

const probe=[0,0],wave={}
function surface(g,b,along,across){
  const u=b.u
  probe[0]=b.p[0]+u[0]*along-u[1]*across
  probe[1]=b.p[1]+u[1]*along+u[0]*across
  return sampleWaves(g,probe,b.depth,b.kind,wave).height
}

export function floatBoat(g,b,dt,reset=false){
  const p=b.plan,l=p.length*.36,w=p.beam*.41
  const centre=surface(g,b,0,0),fore=surface(g,b,l,0),aft=surface(g,b,-l,0)
  const left=surface(g,b,0,-w),right=surface(g,b,0,w)
  const h=(centre*4+fore+aft+left+right)/8
  // Lift builds with speed relative to waterline length. Light planing
  // hulls trim through the hump, then settle flatter at cruise.
  const froude=Math.max(0,b.v)/Math.sqrt(9.81*p.length)
  const lift=clamp((froude-.35)/.97)
  const trim=lift*(1-.56*clamp((froude-1.22)/1.4))
  const roll=Math.atan2(right-left,w*2)-Math.atan2(b.v*b.spin,9.81)*.49
  const pitch=Math.atan2(fore-aft,l*2)+trim*.107
  const y=b.waterY+h+p.draft*.28*lift
  const response=clamp(Math.sqrt(9810*p.length*p.beam*.57/p.kg),3.4,9.6)
  suspension(b,'y','heave',y,response*1.28,dt,reset)
  suspension(b,'pitch','pitchRate',clamp(pitch,-.49,.55),response,dt,reset)
  suspension(b,'roll','rollRate',clamp(roll,-.67,.67),response*.91,dt,reset)
  b.trim=trim
}
