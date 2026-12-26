import {add,clamp,dist2,normal} from './geo.js'
import {tipPose} from './cycles/balance.js'
import {roadContact} from './road-grip.js'
import {roadWetness,poolAt} from './road-water.js'

// Contact observations belong to a single loaded space. They never attach
// to a vehicle, save, network frame or prediction. A fast simulation may
// have already retired a loose body by the time the camera sees the fall.
const contacts=new WeakMap()
export const contactLimit=16
export const roadHits=g=>contacts.get(g.space)
function record(g,event){
  const events=roadHits(g)||[]
  if(!events.length)contacts.set(g.space,events)
  event.time=g.time;event.clock=g.clock
  event.index=(events.at(-1)?.index||0)+1
  events.push(event)
  if(events.length>contactLimit)events.shift()
}

// A parked car or wreck can strike the next vehicle or a wall. Its
// existing bump cooldown suppresses repeat sparks at a pinned bumper.
// A bike already emits at the struck frame from its own contact below.
export function looseStrike(g,v,c,p,out,speed,intensity){
  if(!v.rolling||c.other?.pushedBy===v.id||g.serverReplica||g.benchmark||!g.space||!g.p||dist2(p,g.p)>56**2)return
  record(g,{kind:'bump',source:v.id,p,out,speed,intensity,level:v.y,
    y:v.y+clamp(c.height??.59,.15,.59),tree:!!c.span?.tree})
}

// Reconstruct the contact on the struck body's support face. With a
// trailer, the towing car can be many metres from the actual contact.
export function frameStrike(g,v,other,c,closing,plan){
  if(g.serverReplica||g.benchmark||!g.space?.decks||!g.p||!Number.isFinite(c.depth)||dist2(v.p,g.p)>56**2)return
  const deck=g.space.decks.get(v.id)
  if(!deck)return
  const {forward,side,lever}=c,right=normal(v.u)
  const n=add([forward*v.u[0],forward*v.u[1]],right,side)
  const depth=(Math.abs(forward)*deck.w+Math.abs(side)*deck.d)*.5+.05-c.depth
  const p=add(add(add(v.p,right,deck.offset||0),n,depth),normal(n),-lever)
  const intensity=clamp((closing-2.15)*Math.sqrt(plan.kg/181)/21,.07,1)
  record(g,{kind:'strike',source:other.id,p,level:v.y,y:v.y+Math.min(.51,deck.h*.56),
    out:[-n[0],-n[1]],speed:closing,intensity,pedal:plan.pedal})
}

// The end of the pendulum step is already past its first contact. Sample
// the rest angle at that instant and include spin at the point of support.
export function pegMotion(v,plan,angle=v.tip){
  const {along,across}=tipPose(plan,angle,v.crank)
  if(along==null)return
  const right=normal(v.u),spin=v.spin||0
  const p=add(add(v.p,v.u,along),right,across)
  const velocity=add(add([0,0],v.u,(v.v||0)-spin*across),right,(v.lateral||0)+spin*along)
  return {p,along,across,velocity}
}
export function frameLanding(g,v,plan,angle,rate){
  if(g.serverReplica||g.benchmark||!g.space||!g.p||dist2(v.p,g.p)>56**2)return
  const peg=pegMotion(v,plan,angle)
  if(!peg)return
  const speed=Math.abs(peg.across*rate)
  const intensity=clamp(speed*Math.sqrt(plan.kg/181)/3.1,.08,1)
  record(g,{kind:'land',p:peg.p,level:v.y,axis:v.u.slice(),velocity:peg.velocity,speed,intensity,pedal:plan.pedal})
}

export {poolRadius,poolWetness} from './road-water.js'

// Resolve weather against the actual deck under each wheel or peg.
// A broken hydrant wets just its own short-lived pool at the same height.
export function roadBed(g,p,level){
  const space=g.space
  if(!space.get(p))return
  const y=space.height(p,level)
  const rain=roadWetness(g),pool=poolAt(g,p,y)
  const lane=roadContact(space,p,g.packSnow>.48,rain>.66||pool>.66,y)
  const flooded=!!space.water(p,y)
  const wet=flooded?1:Math.max(pool,lane.covered?0:rain)
  return {y,wet,pool,flooded,covered:!!lane.covered,name:flooded?'asphalt':lane.name,label:lane.label}
}

// Sample a short distance along the actual throw. Do this once at
// emission. Avoid per-frame ground rays or connecting different decks.
export function groundRate(space,p,y,speed,length){
  if(length<.12)return 0
  const dt=Math.min(.34,.85/length),q=add(p,speed,dt)
  if(!space.get(q))return 0
  const rise=space.height(q,y)-y
  return Math.abs(rise)<.5?rise/dt:0
}
