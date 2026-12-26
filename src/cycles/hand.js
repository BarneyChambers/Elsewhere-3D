import {add,clamp,dist,dist2,dot,facing,normal,sub} from '../geo.js'
import {bodyContact} from '../body-contact.js'
import {coveredBridgeSupport} from '../levels.js'
import {cargoWeight} from '../items.js'
import {bikeBounds} from './balance.js'
import {isPedal} from './catalogue.js'
import {contactPlane,settleBike,sidecarTyre} from './contact.js'
import {ratio} from './transmission.js'
import {gripPoint} from './rig.js'

// An on-foot pickup already reserves the bike in a shared room. A real
// impact must first break that grip, then transfer the same machine to
// the striking vehicle's loose-body solver. Never retain a game in a save.
const grips=new WeakMap()
function remember(v,held){
  held.x=v.p[0];held.z=v.p[1];held.yaw=v.yaw
}
export function holdBike(g,v,b,cancel){
  if(!g.serverReplica){
    const held={g,b,cancel}
    remember(v,held)
    grips.set(v,held)
  }
}
export function stillHeld(g,v,b){
  if(!v)return false
  if(g.serverReplica)return true
  const held=grips.get(v)
  if(held?.b!==b||held.g!==g)return false
  if(v.p[0]===held.x&&v.p[1]===held.z&&v.yaw===held.yaw&&!v.rolling&&!v.fall&&!v.airborne)return true
  grips.delete(v)
  return false
}
export function strikeGrip(g,v,closing){
  const held=grips.get(v)
  if(!held||g.serverReplica||held.g.board!==held.b||held.g.vehicles[v.id]!==v||
    held.g!==g&&(!g.roadSeat||g.metroParty!==held.g.metroParty))return
  if(closing<=(isPedal(v)?.42:1.08))return
  held.cancel(held.g)
}
export function releaseGrip(g,v){
  grips.delete(v)
  v.steer=v.wheelAngle=0
  g.navVersion++
  if(g.driverOf)g.reindex()
}

const weight=kg=>clamp((kg-10)/272)
const effort=kg=>1.54+kg*.055
const reach=p=>p.seatX+.111

// Preserve room for the player's full capsule when they let go. A
// sidecar can only be wheeled from the side opposite the tub.
export function standingGrip(p,z){
  return {x:reach(p),z,tip:0,bend:.514,lift:.514,time:.514}
}
export function beside(v,p,b){
  return add(add(v.p,v.u,reach(p)),normal(v.u),b.side*b.clearance)
}
function blocked(space,v,p,q,u,y,tip){
  const {w,d,h,offset}=bikeBounds(p,tip,v.crank)
  const centre=offset?add(q,normal(u),offset):q
  return space.each(centre,Math.hypot(w,d)*.5+.27,s=>{
    if(s.entity===v.id||s.y+s.h<y+.061||s.y>y+h||coveredBridgeSupport(space,s,v.p,v.y,q))return
    return bodyContact(centre,u,s,w*.5,d*.5)
  })
}
// The steering axis is raked. Full lock can take a swept grip or bar-end
// mirror outside the straight bike's width, even before a wheel rolls.
function barContact(a,id,p,v,steer,road){
  const mirror=p.kit.mirrors
  const radius=mirror==='Bar end'?.162:mirror==='Stalk'?.106:.087
  const c=Math.cos(road.pitch),s=Math.sin(road.pitch)
  const roll=Math.sin(road.roll),up=Math.cos(road.roll)
  for(const side of [-1,1]){
    const [x,y,z]=gripPoint(p,side,steer)
    const w=z*up+y*roll
    if(side*w+radius<=(side===1?p.w:p.left))continue
    const high=y*up-z*roll
    const q=add(add(v.p,v.u,x*c-high*s),normal(v.u),w)
    if(a.solid(q,road.ground+x*s+high*c-.079,radius,mirror==='None'?.151:.296,id,v.p))return true
  }
  return false
}
export function handPlan(g,v,p){
  const kg=p.kg+cargoWeight(g,'boot/'+v.id)
  if(g.roadSeat&&v.roadKeeper&&v.roadKeeper!==g.roadSeat)return 'Another driver’s vehicle'
  if(g.board||g.rideBoard||g.passenger||g.driverOf?.(v.id)||g.passengerOf?.(v.id)||g.roadOccupied?.(v.id)||
    g.partner?.ride===v.id||g.partner?.board?.id===v.id||g.vehicles[v.id]!==v||g.roadWork||v.tow||
    v.traffic||v.getaway||v.driverHP>0||v.burnout||v.fall||v.rolling||v.airborne||Math.abs(v.spin||0)>.022||
    Math.hypot(v.v||0,v.lateral||0)>.081)return 'Wait for the bike to be free'
  if(g.air||g.stagger||g.attack||g.interaction||g.vault||g.flight||g.swimming||g.placement)return 'Get steady beside the bike'
  const need=Math.ceil((v.tip?effort(kg):.72)+1)
  if(g.stamina<need)return 'Rest first · Need '+need+' stamina'
  // The bars sweep out beyond the tyres as a downed bike comes up.
  // A shunt against a wall must not lift the handle through masonry.
  for(let i=0;i<=(v.tip?5:0);i++){
    if(blocked(g.space,v,p,v.p,v.u,v.y,(v.tip||0)*i/5))return 'Clear space beside the frame'
  }
  if(barContact(g.space,v.id,p,v,0,contactPlane(g.space,v,p)))return 'Clear the handlebars'
  return {kg,speed:0,walk:0}
}

// Recheck the route as the player approaches. The stepping capsule
// must stay outside the moving edge of the frame throughout the heave.
export function heave(g,v,p,b,before){
  const tip=b.pickup.tip*(1-b.rise)
  let foot=b.walk
  if(b.rise){
    foot=beside(v,p,b)
    if(tip){
      const {d,offset}=bikeBounds(p,tip,v.crank)
      const edge=d*.5+Math.abs(offset)+.372
      const z=Math.max(edge,b.clearance+(b.pickup.z-b.clearance)*(1-b.rise))
      foot=add(add(foot,normal(v.u),b.side*(z-b.clearance)),v.u,(b.pickup.x-reach(p))*(1-b.rise))
    }
  }
  const a=g.space,y=a.ground(foot,g.y)
  if(!a.get(foot)||a.water(foot,y)||Math.abs(y-v.y)>.46||a.solid(foot,y,.342,1.764,v.id)||inWay(g,foot,v)||
    tip&&blocked(a,v,p,v.p,v.u,v.y,tip))return false
  const cost=b.pickup.tip?effort(b.hand.kg):.72
  g.stamina=Math.max(0,g.stamina-cost*(b.rise-before))
  g.p=foot;g.y=y
  if(tip)v.tip=tip
  else delete v.tip
  settleBike(a,v,p)
  a.reposition(v)
  return true
}

// Wheel paths may cross a small lip, but never jump an unloaded tile,
// the bank of a canal or a different floor. Test both ends of the
// frame and the player independently on the same proposed pose.
function lane(g,v,p,trial,foot){
  const a=g.space,{u,p:q,y}=trial
  const sites=[q,add(q,u,p.front),add(q,u,p.rear),foot]
  if(p.sidecar)sites.push(sidecarTyre(p,q,u))
  for(const site of sites){
    if(!a.get(site))return 'Ground loading'
    if(a.water(site,y))return 'Water ahead'
  }
  if(!Number.isFinite(y)||!Number.isFinite(trial.floor)||Math.abs(y-v.y)>.115||Math.abs(trial.floor-g.y)>.162||
    Math.abs(trial.floor-y)>.37)return 'Step too high'
  if(a.solid(foot,trial.floor,.348,1.79,v.id)||a.solid(q,y+.063,.157,p.top-.063,v.id,v.p)||
    blocked(a,v,p,q,u,y,0))return 'Path blocked'
  if(inWay(g,foot,trial,p))return 'Someone in the way'
}
function inWay(g,foot,{p:q,u,y},p){
  const near=actor=>{
    if(!actor?.p||actor.dead||actor.hp<=0||Math.abs((actor.floorY??actor.y)-y)>1.47)return false
    if(dist2(actor.p,foot)<.576**2)return true
    if(!p)return false
    const d=sub(actor.p,q),z=dot(d,normal(u))
    return Math.abs(dot(d,u))<p.F+.278&&z<p.w+.278&&z>-p.left-.278
  }
  if(near(g.partner)||g.horde.nearest<5&&g.enemies.some(near))return true
  if(g.metroParty)for(const actor of g.metroParty.values()){
    if(actor!==g&&near(actor))return true
  }
}

const approach=(a,b,d)=>a+clamp(b-a,-d,d)
function advance(g,v,p,b,motion,turn,dt){
  const h=b.hand,load=weight(h.kg)
  const angle=(p.pedal?.572:p.sidecar?.347:.409)*turn
  const previous=v.wheelAngle||0
  let steer=approach(previous,angle,dt*(1.89-load*.66))
  if(h.stop)delete h.stop
  if(!motion&&!h.speed&&previous===steer)return
  const road=contactPlane(g.space,v,p)
  if(steer!==previous&&barContact(g.space,v.id,p,v,steer,road)){
    // A parked mirror can catch on a post while straightening too.
    // Keep the last clear angle so rolling away remains possible.
    h.stop='Handlebars blocked';steer=previous
    if(!motion){h.speed=0;return}
  }
  v.wheelAngle=steer
  // A person on the outside of a tight bend travels farther than the
  // wheel. Cap the walking pace there too, especially on short bicycles.
  const curve=Math.tan((previous+steer)*.5*Math.cos(p.rake))/p.base
  const pace=Math.max(1,Math.hypot(1-curve*b.side*b.clearance,curve*(reach(p)-p.rear)))
  const force=h.kg*9.81*Math.sin(road.pitch)*Math.sign(motion||h.speed)
  const rate=motion<0?.687:1
  const limit=(1.57-.826*load)*rate*clamp(1-Math.max(0,force)/444,.268,1)/pace
  const speed=approach(h.speed,limit*motion,dt*(motion*h.speed<0||!motion?4.73:2.89-load*1.47))
  const step=(h.speed+speed)*dt*.5
  h.speed=speed
  if(!step)return
  // Pivot the front wheel around a rolling rear tyre. For reverse the
  // same steering angle sends the rear contact along the opposite arc.
  const delta=step*curve
  const yaw=v.yaw+delta,u=facing(yaw),mid=facing(v.yaw+delta*.5)
  const q=add(add(v.p,mid,step),normal(mid),-p.rear*delta)
  const trial={p:q,yaw,u,y:g.space.height(q,v.y)}
  const foot=beside(trial,p,b)
  trial.floor=g.space.ground(foot,g.y)
  const next=contactPlane(g.space,trial,p)
  const tooSteep=Math.abs(next.pitch)>.314||Math.abs(next.roll)>.238||Math.abs(next.ground-road.ground)>.11||
    Math.abs(next.pitch-road.pitch)*p.base>.147||Math.abs(next.roll-road.roll)>.103||force>356||force< -466
  // Parking centres the fork. Retain room for that pose throughout.
  const reason=tooSteep?'Slope too steep':lane(g,v,p,trial,foot)||
    (barContact(g.space,v.id,p,trial,steer,next)||steer&&barContact(g.space,v.id,p,trial,0,next))&&'Handlebars blocked'
  if(reason){h.stop=reason;h.speed=0;return}
  const distance=dist(g.p,foot)
  const cost=Math.abs(step)*(1.48*pace+4.78*load+Math.abs(force)*(force>0?.032:.009))
  if(cost>g.stamina){g.stamina=0;return}
  g.stamina-=cost
  g.stats.distance+=distance
  h.walk+=distance*Math.sign(step)
  v.p=q;v.y=trial.y;v.u=u;v.yaw=yaw
  v.travel=(v.travel||0)+step
  if(p.pedal&&(step<0||p.fixed)){
    // A freewheel ratchets going forward. In reverse the chain turns,
    // using the selected gear's distance per revolution at 108 rpm.
    const rpm=108*3.6/(p.max*ratio(p,v.gear||1))
    v.crank=((v.crank||0)+step*rpm*Math.PI/30)%(2*Math.PI)
  }
  settleBike(g.space,v,p,next)
  g.space.reposition(v)
  g.p=foot;g.y=trial.floor
}
export function wheelBike(g,v,p,b,input,dt){
  const motion=(Number(!!input.w)-Number(!!input.s))*(input.slow?.47:1)
  const turn=Number(!!input.d)-Number(!!input.a)
  const count=Math.ceil(dt*60)
  for(let i=0;i<count&&g.stamina>0;i++)advance(g,v,p,b,motion,turn,dt/count)
  if(!g.serverReplica)remember(v,grips.get(v))
  b.walk=g.p
  b.direction=g.yaw=v.yaw-b.side*.717
}
