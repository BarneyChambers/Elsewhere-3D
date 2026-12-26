import {add,clamp,decay,dist2,facing,HALF,normal,segDist2,SIZE,tile} from './geo.js'
import {militaryRoof} from './military-roofs.js'

// v.v and slip are the components of horizontal velocity in the body
// frame. Keeping both lets the fuselage turn before the track follows.
export function rotorRest(){
  return {slip:0,spin:0,cyclic:0,hover:false,caution:null,warningUntil:0}
}

export function restoreRotor(v,d){
  v.taxi=v.route=null
  if(!v.airborne){
    Object.assign(v,rotorRest())
    v.v=v.bank=v.pitch=v.climb=v.agl=0
  }
  v.v=clamp(v.v,-d.cruise,d.cruise)
  v.climb=clamp(v.climb,-d.climb,d.climb)
  v.slip=Number.isFinite(v.slip)?clamp(v.slip,-d.cruise,d.cruise):0
  v.spin=Number.isFinite(v.spin)?clamp(v.spin,-1.3,1.3):0
  v.throttle=clamp(v.throttle)
  v.cyclic=0
  v.hover=v.hover===true
  v.caution=null;v.warningUntil=0
  if(v.takeoff)v.takeoff.u=facing(v.takeoff.yaw)
}

export function rotorWalls(v,list){
  const {p,y,id,u}=v
  // The skids, cabin and engine cowling stop walkers. Keep the high
  // tail narrow and allow people to walk beneath the rotor disc.
  list.push({p:add(p,u,.51),y,id,u,w:6.32,d:3.14,h:3.26,hull:true,rotor:true},
    {p:add(p,u,3.75),y:y+.43,id,u,w:.82,d:1.73,h:1.88},
    {p:add(p,u,-5.47),y:y+1.48,id,u,w:5.74,d:.92,h:1.51},
    {p:add(p,u,-8.31),y:y+2.34,id,u,w:1.09,d:1.16,h:2.58})
}

// Streaming can lag a low turn near a sector corner. Require terrain
// below the whole swept disc and the tail, not the empty corners of its
// square. At cruise height only the pilot's altitude sample is needed.
function unknown(space,p,u,d,r){
  const tail=add(p,u,-d.tail+.47)
  if(!space.get(tail))return tail
  const left=tile(p[0]-r),right=tile(p[0]+r),top=tile(p[1]-r),bottom=tile(p[1]+r)
  if(left===right&&top===bottom)return
  for(let i=left;i<=right;i++)for(let j=top;j<=bottom;j++){
    const mid=[i*SIZE,j*SIZE]
    if(space.get(mid))continue
    const x=Math.max(0,Math.abs(p[0]-mid[0])-HALF),z=Math.max(0,Math.abs(p[1]-mid[1])-HALF)
    if(x*x+z*z<=r*r)return mid
  }
}

function roof(space,p,ground){
  const d=space.get(p)
  // The broad, open shelters are not rooms. A vertical approach can
  // otherwise descend between their wall segments through a canvas roof.
  if(d?.garrison){
    const r=militaryRoof({p,y:ground+1},d)
    if(r)return r.top
  }
  return space.rooftop(p,1e5)?.y??-Infinity
}

// A parked rotor is too high to block walkers. Compare its swept disc
// directly with the approaching skids, cabin, boom and tail rotor.
function discContact(d,p,u,axis,dy,tilt){
  const low=dy+d.wing-.28-tilt,high=dy+d.wing+.23+tilt,r=d.span*.5
  if(high<=0||low>=d.height)return false
  if(low<3.26&&segDist2(axis,add(p,u,-1.59),add(p,u,d.nose-1.39))<(r+1.51)**2)return true
  const tail=add(p,u,-d.tail+.56)
  if(low<3&&high>1.48&&segDist2(axis,add(p,u,-2.6),tail)<(r+.55)**2)return true
  return high>2.25&&dist2(axis,tail)<(r+1.17)**2
}

function rotorContact(g,v,d,p,y,u,tilt){
  // Only other helicopters in resident sectors have indexed hulls.
  if(!g.space.rotors?.size)return false
  for(const id of g.space.rotors.keys()){
    const other=g.planes.get(id)
    if(!other||id===v.id)continue
    const dy=other.y-y,square=dist2(other.p,p)
    if(Math.abs(dy)>d.wing+d.span*.5+.3||square>(d.span*.5+d.tail+1.17)**2)continue
    const lean=d.span*.5*Math.hypot(Math.sin(other.bank),Math.sin(other.pitch))
    if(square<d.span**2&&Math.abs(dy)<.55+tilt+lean)return true
    if(discContact(d,p,u,other.p,dy,lean)||discContact(d,other.p,other.u,p,-dy,tilt))return true
  }
  return false
}

function blocked(space,v,d,p,y,u,tilt,ground){
  const r=d.span*.5
  // Bound the advancing and retreating blade heights over a full turn.
  // Sweeping the disc also catches wires, light poles and narrow masts.
  if(space.solid(p,y+d.wing-.28-tilt,r,.51+2*tilt,v.id))return true
  // The cabin sweep is above the skids. Test their footprint too so
  // a vertical descent cannot bury the gear in a broad solid roof.
  if(space.solid(p,y+(y-ground>1.35?-.025:.014),1.48,1.58,v.id))return true
  const nose=add(p,u,d.nose-1.39),aft=add(p,u,-1.59),tail=add(p,u,-d.tail+.56)
  if(space.cast(aft,y+1.57,nose,y+1.57,1.51,v.id)<1||
     space.cast(aft,y+1.94,tail,y+2.69,.55,v.id)<1||
     space.solid(tail,y+2.25,1.17,2.77,v.id))return true
  if(y-ground>560)return false
  if(y<roof(space,p,ground)+.16)return true
  if(y-ground>28)return false
  // A ridge can hit the tail ahead of the height sample at the mast.
  // The gentle pad grade is handled separately by the skid checks.
  return space.ground(tail)>y+1.34||space.ground(nose)>y+.48
}

function landingSite(space,v,p,ground,u){
  if(space.water(p))return 'Water'
  if(space.solid(p,ground+.02,2.2,2.36,v.id))return 'Obstruction'
  // Check both ends of both skids, and the dry ground beside the door.
  const right=normal(u)
  for(const side of [-1,1])for(const offset of [-2.32,2.18]){
    const foot=add(add(p,u,offset),right,side*1.5)
    if(space.water(foot))return 'Water'
    if(Math.abs(ground-space.ground(foot))>.37)return 'Slope'
    if(space.solid(foot,ground+.02,.46,1.62,v.id))return 'Obstruction'
  }
  return null
}

// Sample the surface under the shaft at instrument rate. Collision and
// final touchdown run at the physics rate and always use fresh geometry.
const surveys=new WeakMap()
export function landingSurvey(g,v,d){
  if(!v.airborne||v.agl>45||v.waiting||!g?.space)return
  const known=surveys.get(v)
  if(known&&known.time<=g.time&&g.time-known.time<.18)return known.label
  const {space}=g,{p,u}=v
  if(!space.get(p)||unknown(space,p,u,d,d.span*.5))return 'Loading'
  const ground=space.ground(p)
  let label=landingSite(space,v,p,ground,u)
  if(!label&&(blocked(space,v,d,p,ground,u,0,ground)||rotorContact(g,v,d,p,ground,u,0)||
     space.solid(p,ground+d.wing-.28,d.span*.5,.51+v.agl,v.id)))label='Obstruction'
  label??='Clear'
  surveys.set(v,{time:g.time,label})
  return label
}

const quiet=value=>Math.abs(value)<.006?0:value
const approach=(v,target,rate,dt)=>v+clamp(target-v,-rate*dt,rate*dt)

// Use closed-loop hover and a governed collective. The engine can spool
// on the skids. Horizontal cyclic and pedal inputs require lift first.
export function rotorStep(g,v,d,i,dt,shock){
  const space=g.space
  const pedal=i.a||i.d?Number(!!i.d)-Number(!!i.a):i.yoke?.bank||0
  const lift=i.rise?1:i.sink?-1:i.yoke?.pitch||0
  // T may be pressed while flying forward. Ignore that held key until
  // release, but let a fresh command immediately interrupt auto landing.
  const stick=Number(!!i.w)-Number(!!i.s)
  const cyclic=v.hover&&v.cyclic===stick?0:stick
  v.cyclic=stick
  const hover=v.hover&&!lift&&!pedal&&!cyclic&&!i.slow
  const brake=i.slow||hover
  const speed=Math.hypot(v.v,v.slip)
  const drive=v.airborne?.75+Math.abs(cyclic)*.063+Math.max(0,lift)*.17:lift>0?.92:.63
  const throttle=approach(v.throttle,drive,.85,dt)
  if(!v.airborne&&(throttle<.71||lift<=0)){
    v.throttle=throttle;v.waiting=false;v.caution=null;v.warningUntil=0
    return
  }
  const turn=pedal*1.26/(1+speed*.139)
  const spin=quiet(decay(v.spin,turn,5.3,dt)),angle=spin*dt
  const yaw=v.yaw+angle,u=facing(yaw)
  const forward=v.v*Math.cos(angle)+v.slip*Math.sin(angle)
  const slip=quiet(decay(v.slip*Math.cos(angle)-v.v*Math.sin(angle),0,brake?5:2.67,dt))
  const clean=clamp((v.agl-.1)/2.8)
  const limit=Math.min(d.cruise*(.5+.5*(i.yoke?.power??.5)),4+v.agl*3.6)
  const target=brake?0:cyclic*clean*(cyclic<0?Math.min(13,limit):limit)
  const rate=brake?d.brake:!cyclic?6.4:d.thrust
  const pace=quiet(approach(forward,target,rate,dt))
  const pitch=decay(v.pitch,clean*(-.19*clamp((target-forward)*.25,-1,1)-pace*.0024),4.3,dt)
  const bank=decay(v.bank,clean*clamp(Math.atan2(spin*forward,9.81)+.045*pedal,-.54,.54),4.6,dt)
  const p=add(add(v.p,u,pace*dt),normal(u),slip*dt)
  const ground=space.get(p)?space.ground(p):null
  const wait=ground==null?p:v.y-ground<560&&unknown(space,p,u,d,d.span*.5)
  if(wait){
    g.waitingTerrain=wait
    v.waiting=true
    return
  }
  v.waiting=false
  // Land assist first bleeds off travel. Both hand-flown and assisted
  // descents ease the collective near the ground for a soft touchdown.
  const lever=hover?(speed<.6?-1:0):lift
  const sink=Math.min(7.6,.94+v.agl*.57)
  let climb=quiet(decay(v.climb,lever*(lever<0?sink:d.climb),3.1,dt))
  if(v.y>=4200&&climb>0)climb=0
  const nextY=Math.min(4200,v.y+climb*dt)
  let y=nextY,airborne=true,caution=null
  if(nextY-ground<1.35&&v.airborne&&climb<=0){
    caution=landingSite(space,v,p,ground,u)
    if(!caution&&speed>2.3)caution='Too fast'
    if(caution){
      // Never snap up a cliff, slide across water or burrow into a hill.
      y=Math.max(nextY,Math.min(v.y,ground+1.34))
      climb=0
    }else if(nextY<=ground+.004&&(lever<0||climb<0)){
      y=ground;airborne=false
    }
  }
  const tilt=d.span*.5*Math.hypot(Math.sin(bank),Math.sin(pitch))
  if(y<ground-.01||rotorContact(g,v,d,p,y,u,tilt)||y-ground<560&&blocked(space,v,d,p,y,u,tilt,ground)){
    if(speed>5.6)shock(g,v,Math.min(1.81,speed/24))
    Object.assign(v,{v:0,slip:0,spin:0,climb:0,pitch:0,bank:0,hover:false,caution:'Obstruction',warningUntil:g.time+1})
    i.yoke?.center()
    return
  }
  if(!v.airborne)v.takeoff={p:v.p.slice(),y:v.y,yaw:v.yaw,u:v.u}
  // Retain the last refusal over tiny oscillations at the skid check.
  if(caution)v.warningUntil=g.time+.45
  Object.assign(v,{p,y,v:pace,slip,spin,u,yaw,bank,pitch,climb,throttle,airborne,hover:hover&&!caution,
    agl:Math.max(0,y-ground),caution:caution||(v.warningUntil>g.time?v.caution:null)})
  if(!airborne){
    Object.assign(v,rotorRest(),{v:0,climb:0,pitch:0,bank:0})
    i.yoke?.center()
    g.message('Touchdown  ·  Skids down')
  }
}
