import {add,dist2,dot,normal,sub} from './geo.js'
import {driverMount} from './coach/plan.js'
import {carBounds} from './range.js'
import {resetCar} from './car-impact.js'

// Match the model's hip mount and YZX carRotation, including suspension.
// This also runs on a headless host, without an articulated Three rig.
export function getawayDriver(v){
  const [x,y,z]=driverMount(v),side=normal(v.u)
  const b=v.bank||0,t=v.pitch||0,h=v.y+(v.ride||0)
  const lift=a=>a*Math.cos(b)-z*Math.sin(b)
  const height=(f,a)=>h+f*Math.sin(t)+lift(a)*Math.cos(t)
  const f=x+.055,a=y+.61
  const p=add(add(v.p,v.u,f*Math.cos(t)-lift(a)*Math.sin(t)),side,a*Math.sin(b)+z*Math.cos(b))
  return {id:v.id,p,y:height(f,a),radius:.17,base:height(x,y)}
}

function occupied(g,v){
  return !!(v?.traffic&&v.getaway&&v.driverHP>0&&g.traffic.cars.get(v.id)===v)
}

export function canCarjack(g,v){
  if(!occupied(g,v)||g.dead||g.driving||g.pilot||g.helm||g.flight||g.board||g.air||
    v.hp<=0||v.fuel<=0||Math.abs(v.v)>4||Math.abs(g.y-v.y)>1.1||!g.canReachCar(v))return false
  const [x,,z]=driverMount(v),d=sub(g.p,v.p)
  return dot(d,normal(v.u))*(Math.sign(z)||1)>.35&&Math.abs(dot(d,v.u)-x)<2.15&&!!driverExit(g,v)
}

function personAt(g,p,y){
  if(dist2(g.p,p)<.72**2||g.partner?.p&&dist2(g.partner.p,p)<.72**2)return true
  if(g.coopWorld?.peer&&dist2(g.coopWorld.peer.p,p)<.72**2)return true
  if(g.metroParty?.size>1)for(const peer of g.metroParty.values()){
    if(peer!==g&&!peer.dead&&dist2(peer.p,p)<.72**2)return true
  }
  if(g.raids?.actors.size)for(const a of g.raids.actors.values()){
    if(a.hp>0&&dist2(a.p,p)<.72**2&&Math.abs(a.y-y)<1.5)return true
  }
  if(g.enemies?.some(z=>z.hp>0&&dist2(z.p,p)<.72**2&&Math.abs((z.floorY??g.space.height(z.p))-y)<1.5))return true
  return false
}

export function driverExit(g,v){
  const [x,,z]=driverMount(v),side=normal(v.u),offset=carBounds(v).d*.5+.6
  const space=g.space
  for(const sign of [Math.sign(z)||1,-Math.sign(z)||-1])for(const dx of [0,-1,1,-1.9]){
    const p=add(add(v.p,v.u,x+dx),side,sign*offset)
    if(!space.get(p))continue
    const y=space.ground(p,v.y)
    if(Math.abs(y-v.y)>.7||personAt(g,p,y)||space.water(p,y)||space.room(p,y)||space.solid(p,y,.34,1.8)||
      space.cast(v.p,v.y+1.15,p,y+1.1,.08,v.id)<.99)continue
    return {p,y}
  }
}

// A passenger action can come from a different seat on the host. Convert
// the one real car first. Only the initiating player may then board it.
export function recoverGetaway(g,v,kind,visitor=false){
  if(!occupied(g,v)||g.serverReplica)return false
  const exit=driverExit(g,v),hp=v.driverHP
  if(kind!=='dead'&&!exit||!g.traffic.recover(g,v,kind))return false
  const speed=v.v
  resetCar(v)
  if(kind==='carjack')v.signal=0
  if(kind!=='carjack'&&Math.abs(speed)>.35&&g.rolling.size<8){
    v.v=speed
    v.rolling=true
    g.rolling.set(v.id,v)
  }else v.parked=true
  g.reindex(false)
  g.getawayDriverOut?.(v,exit,kind,hp,visitor)
  return true
}

export function carjack(g,v){
  if(!canCarjack(g,v))return false
  if(g.coopWorld?.carjack?.(v))return true
  if(!recoverGetaway(g,v,'carjack'))return false
  g.drive(v)
  return g.driving===v.id
}

export function hitGetaway(g,v,power,visitor=false,source){
  if(!occupied(g,v)||!Number.isFinite(power)||power<=0)return false
  if(g.coopWorld?.getawayHit?.(v,power,source))return true
  if(g.serverReplica)return false
  const damage=Math.ceil(power)
  if(v.driverHP<=damage)return recoverGetaway(g,v,'dead',visitor)
  v.driverHP-=damage
  return true
}
