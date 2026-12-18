import {airframes,liveries} from './airframes.js'
import {add,centerBox,clamp,clip,decay,dist,dist2,facing,HALF,heading,lerp,normal,SIZE,sub,tile,tileAt,turn} from './geo.js'
import {cancelField} from './field-state.js'
import {together} from './company.js'

const parked=()=>({v:0,bank:0,pitch:0,climb:0,throttle:0,agl:0,airborne:false,taxi:null,taxiPaused:false,reverseSteps:0,waiting:false})
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)

export function restoreAircraft(g,saved){
  g.planes=new Map()
  for(const v of saved?.planes||[]){
    if(!v?.id||!Object.hasOwn(airframes,v.type)||!Number.isInteger(v.paint)||!liveries[v.paint]||!validPoint(v.p)||
      ![v.yaw,v.y,v.v,v.bank,v.pitch,v.climb,v.throttle].every(Number.isFinite))continue
    const plane={...v,u:facing(v.yaw),modified:true,waiting:false}
    plane.agl=Number.isFinite(v.agl)?Math.max(0,v.agl):0
    if(!validPoint(v.standPos))plane.standPos=v.p
    if(v.airborne||!validPoint(v.route?.end)||!Array.isArray(v.route?.points)||!v.route.points.length||!v.route.points.every(validPoint))plane.route=null
    if(plane.route?.pushback&&!['start','corner','turn','exit'].every(k=>validPoint(plane.route.pushback[k])))plane.route=null
    if(!plane.route||!Array.isArray(v.taxi)||!v.taxi.length||!v.taxi.every(validPoint))plane.taxi=null
    if(!plane.taxi||!Number.isInteger(v.reverseSteps)||v.reverseSteps<0||v.reverseSteps>plane.taxi.length)plane.reverseSteps=0
    if(!validPoint(v.takeoff?.p)||!Number.isFinite(v.takeoff?.y)||!Number.isFinite(v.takeoff?.yaw))delete plane.takeoff
    g.planes.set(v.id,plane)
  }
  if(!g.driving&&!g.flight&&g.planes.has(saved?.pilot))g.pilot=g.planes.get(saved.pilot)
}

export function integrateAircraft(g,d){
  for(const plane of d.planes||[]){
    if(g.planes.has(plane.id))continue
    g.planes.set(plane.id,{...plane,...parked(),standPos:plane.p,y:g.space.ground(plane.p)})
  }
  for(const v of g.planes.values())if(v.modified&&!v.airborne&&tileAt(v.p)===d.key)v.y=g.space.ground(v.p)
}

export function aircraftSnapshot(g,s){
  const planes=[]
  for(const v of g.planes.values())if(v.modified)planes.push(structuredClone(v))
  if(planes.length)s.planes=planes
  if(g.pilot)s.pilot=g.pilot.id
}

export function movedPlanes(g,departedOnly=false){
  const result=[]
  for(const v of g.planes.values())if(v.modified&&(!departedOnly||v===g.pilot||dist2(v.p,v.standPos)>2**2))result.push(v.id)
  return result
}

export function unloadAircraft(g,key){
  for(const [id,v] of g.planes)if(!v.modified&&(!key||tileAt(v.p)===key))g.planes.delete(id)
}

export function parkBeforeTravel(g){
  const v=g.pilot
  if(v){
    if(v.airborne&&v.takeoff)Object.assign(v,v.takeoff)
    Object.assign(v,parked())
    g.pilot=null
  }
  unloadAircraft(g)
}

export function parkedPlanes(g,list){
  for(const v of g.planes.values()){
    if(v===g.pilot||!g.space.get(v.p))continue
    const d=airframes[v.type],{p,y,id,u}=v
    list.push({p,y,id,u,w:d.length*.923,d:d.body,h:d.axis+d.body*.47},
      {p,y:y+d.wing-.087,id,u,w:d.length*.103,d:d.span*.967,h:.29})
  }
}

function syncPilot(g,v){
  g.p=v.p;g.y=v.y;g.yaw=v.yaw
  g.speed=Math.abs(v.v)
  g.velocity=[v.u[0]*v.v,v.u[1]*v.v]
  g.room=g.prompt=null
  if(v.crew&&g.partner){
    g.partner.p=g.p.slice();g.partner.y=g.y;g.partner.speed=0
  }
}

const viewPitch=(v,pitch=v.pitch)=>v.nose?.044-pitch:.224-pitch*.49
function centerCamera(g,v){
  g.camYaw=v.yaw;g.pitch=viewPitch(v)
}

export function boardAircraft(g,v){
  if(g.pilot||g.helm||g.flight||g.driving||g.board||g.air||g.dead||g.evading||g.vault)return
  v.crew=!!together(g)
  if(v.crew)g.partner.ride=g.partner.board=g.partner.approach=null
  cancelField(g);g.melee.reset(g)
  g.glasses=g.vertical=g.immersion=g.attack=g.stagger=g.cooldown=0
  g.support=g.descent=g.shotFX=g.gesture=g.aim=null
  g.crouch=g.air=g.swimming=g.focus=g.sprint=g.vaultHint=g.torch=false
  g.pilot=v;v.modified=true;v.nose=false
  centerCamera(g,v)
  syncPilot(g,v);g.reindex()
  g.introAt=g.time-5;g.sound('carOpen')
  if(v.crew)g.message(g.partner.name+' boarded')
  g.onSave()
}

function walkOut(g,v){
  const a=g.space,d=airframes[v.type],side=normal(v.u)
  for(const x of [.272,.156,-.211,-.31])for(const s of [-1,1]){
    const p=add(add(v.p,v.u,x*d.length),side,(d.body*.5+1.13)*s)
    if(!a.get(p))continue
    const y=a.ground(p)
    if(Math.abs(y-v.y)>1.1||a.solid(p,y,.44,1.84)||a.cast(v.p,v.y+1,p,y+1,.2)<.98)continue
    return {p,y}
  }
}

export function exitAircraft(g){
  const v=g.pilot
  if(!v)return
  if(v.airborne||Math.abs(v.v)>.78){g.message('Land and stop before getting out');return}
  const spot=walkOut(g,v)
  if(!spot){g.message('Move the plane to a clear area');return}
  Object.assign(v,parked())
  if(v.route&&dist2(v.standPos,v.p)>13**2)v.route=null
  g.pilot=null;g.velocity=[0,0];g.speed=0
  g.p=spot.p;g.y=spot.y;g.aim=null
  g.camYaw=g.yaw=v.yaw;g.pitch=.13
  g.reindex()
  if(v.crew&&g.partner){
    const a=g.partner
    a.p=g.space.safeSpot(add(g.p,v.u,-1.4),.4,true,6)||g.p.slice()
    a.y=g.space.ground(a.p);a.trail=[];a.ride=a.board=a.approach=a.vault=null
    a.velocity=[0,0];a.stuck=a.speed=0
  }
  v.crew=false
  g.sound('carClose');g.updateContext();g.onSave()
}

// Round the corners of an actual airport route. The last curve aligns the
// wheels with the runway before braking. No time skips or position warps.
function taxiPath(v){
  const {points,end}=v.route
  const radius=airframes[v.type].prop?6:12
  const path=[v.p,...points],last=path.at(-1)
  const departure=heading(sub(end,last))
  path.push(add(last,facing(departure),radius*2.6))
  const result=[]
  v.reverseSteps=0
  if(v.route.pushback){
    const {start,corner,turn:end,exit}=v.route.pushback
    // Back away from the bridge, brake to a complete stop at right angles
    // to the start line, then turn forward onto the original taxi lead-in.
    for(let j=0;j<=16;j++){
      const t=j/16
      result.push(lerp(lerp(start,corner,t),lerp(corner,end,t),t))
    }
    v.reverseSteps=result.length
    for(let j=1;j<=16;j++){
      const t=j/16
      result.push(lerp(lerp(end,corner,t),lerp(corner,exit,t),t))
    }
    path[0]=exit
  }
  for(let i=1;i<path.length-1;i++){
    const a=path[i-1],b=path[i],c=path[i+1]
    const ab=dist(a,b),bc=dist(b,c)
    const r=Math.min(radius,ab*.4,bc*.4)
    if(r<.04)continue
    if(Math.abs(turn(heading(sub(b,a)),heading(sub(c,b))))<.04)continue
    const first=lerp(b,a,r/ab),final=lerp(b,c,r/bc)
    for(let j=0;j<=8;j++){
      const t=j/8
      result.push(lerp(lerp(first,b,t),lerp(b,final,t),t))
    }
  }
  result.push(path.at(-1))
  return result
}

export function aircraftKey(g,key,yoke){
  const v=g.pilot
  if(!v)return
  if(v.airborne&&(key==='Equal'||key==='NumpadAdd'))yoke?.trimPower(1)
  if(v.airborne&&(key==='Minus'||key==='NumpadSubtract'))yoke?.trimPower(-1)
  if(key==='KeyE')exitAircraft(g)
  if(key==='KeyV'){
    v.nose=!v.nose
    centerCamera(g,v)
  }
  if(key==='KeyT'){
    if(v.taxi){v.taxiPaused=!v.taxiPaused;return}
    if(!v.route?.points.length||v.airborne||Math.abs(v.v)>2.5){g.message('Taxi assist is available at the stand');return}
    yoke?.center()
    v.taxi=taxiPath(v);v.taxiPaused=false
    g.message('Following taxiway to '+v.route.ref+'  ·  Steer to take over')
  }
  if(key==='KeyR'){yoke?.center();centerCamera(g,v)}
}

function assistedTaxi(v,d,dt){
  const points=v.taxi,reverse=v.reverseSteps>0,count=reverse?v.reverseSteps:points.length
  const limit=reverse?6:d.prop?10:16,brake=2*d.brake*.81
  // Once this much taxiway is left the speed cap wins. Distant curves
  // cannot affect braking yet, and a paused pilot needs no lookahead.
  let desired=0
  if(!v.taxiPaused){
    let left=0,previous=v.p
    for(let i=0;i<count;i++){
      const point=points[i]
      left+=dist(previous,point);previous=point
      if(brake*left>=limit*limit)break
    }
    desired=Math.min(limit,Math.sqrt(brake*left))
  }
  const current=Math.abs(v.v),pace=Math.max(0,current+clamp(desired-current,-d.brake*dt,d.thrust*dt*.64))
  let p=v.p,travel=pace*dt,yaw=v.yaw,used=0
  while(used<count&&travel>0){
    const target=points[used],span=dist(p,target)
    if(span>.00001)yaw=heading(reverse?sub(p,target):sub(target,p))
    if(span>travel){p=lerp(p,target,travel/span);break}
    p=target;used++;travel-=span
  }
  return {p,speed:used===count?0:reverse?-pace:pace,yaw,used}
}
// The same nose, tail and wing extents drive both streaming and contact.
// On a turn the tips may reach a neighbouring sector before the pilot.
const wingRadius=.18
function bodySweep(v,d,p,u,speed){
  const fore=d.length*(speed<0?-.478:.477),arm=d.span*.49,side=normal(u)
  return {front:add(v.p,v.u,fore),next:add(p,u,fore),r:Math.min(.79,d.body*.49),
    left:add(p,side,-arm),right:add(p,side,arm),roll:Math.sin(v.bank)*arm}
}

function missingContact(space,from,p,s){
  const {front,next,r,left,right}=s
  const lo=k=>tile(Math.min(Math.min(from[k],p[k],front[k],next[k])-r,Math.min(left[k],right[k])-wingRadius))
  const hi=k=>tile(Math.max(Math.max(from[k],p[k],front[k],next[k])+r,Math.max(left[k],right[k])+wingRadius))
  const x0=lo(0),x1=hi(0),z0=lo(1),z1=hi(1)
  if(x0===x1&&z0===z1)return
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
    const centre=[x*SIZE,z*SIZE]
    if(space.get(centre))continue
    // A corner of the bounding box can be outside the swept paths.
    const hull=centerBox(centre,HALF+r)
    if(clip(from,p,hull)||clip(front,next,hull)||clip(left,right,centerBox(centre,HALF+wingRadius)))return centre
  }
}

function bodyBlocked(space,v,d,p,y,sweep){
  // A low runway lamp is safe under the raised wing.
  const {front,next,r,left,right,roll}=sweep,h=Math.min(d.axis,1.41)
  if(space.cast(front,v.y+h,next,y+h,r,v.id)<.998||
    space.cast(v.p,v.y+h,p,y+h,r,v.id)<.998)return true
  return space.cast(left,y+d.wing+roll,right,y+d.wing-roll,wingRadius,v.id)<.998
}

function shock(g,v,severity){
  if((v.impact||0)>g.time)return
  v.impact=g.time+1.4
  g.sound('crash')
  g.damage=Math.max(g.damage,Math.min(1,severity))
  if(g.mode!=='explore')g.health-=Math.max(0,severity-.35)*27
}

// Simplified coordinated turns. Airspeed pays for climb and bank, lift
// falls away near stall speed, and the wheels must be on the ground to
// steer on the rudder or use the brakes. Gear stays down for short hops.
export function aircraftStep(g,i,dt){
  const v=g.pilot,d=airframes[v.type]
  i.yoke?.override(v,i)
  const steer=i.a||i.d?Number(!!i.d)-Number(!!i.a):i.yoke?.bank||0
  const elevator=i.rise?1:i.sink?-1:i.yoke?.pitch||0
  if(v.taxi&&(i.w||i.s||steer||i.slow)){v.taxi=null;v.taxiPaused=false}
  const taxi=v.taxi&&assistedTaxi(v,d,dt)
  const idle=v.airborne?(i.yoke?.power??.5):0
  // S + C on short final eases off the airbrake at approach speed.
  // Pulling up or braking at height still lets the plane stall.
  const final=v.airborne&&i.s&&elevator<0?
    clamp((d.rotate*1.09-v.v)/(d.rotate*.13))*clamp((d.rotate*2-v.agl)/(d.rotate*.6)):0
  const target=taxi?.speed?clamp(Math.abs(taxi.speed)/d.cruise+.079):i.s?final*.4:i.w?1:idle
  const throttle=decay(v.throttle,target,i.s?7:3.4,dt)
  let speed=v.v,yaw=v.yaw,bank=v.bank,pitch=v.pitch,climb=v.climb
  if(taxi){
    speed=taxi.speed;yaw=taxi.yaw
  }else if(!v.airborne){
    const drag=.59+Math.max(0,speed)*.011
    const acceleration=i.s?0:i.w?d.thrust*throttle:i.slow?-2.41:0
    const brake=i.s?d.brake:drag
    speed+=acceleration*dt
    speed-=Math.sign(speed)*Math.min(Math.abs(speed),brake*dt)
    speed=clamp(speed,-3.2,d.rotate*1.47)
    yaw+=steer*clamp(speed*.26,-1,1)*Math.min(1.11,6.8/Math.max(1,speed))*dt
    pitch=decay(pitch,Math.max(0,elevator)*clamp(speed/d.rotate-.76)*.36,5,dt)
    bank=decay(bank,0,8,dt)
  }else{
    const speedRatio=speed/d.cruise
    const stall=clamp((d.rotate*.89-speed)/(d.rotate*.38))
    const bankLimit=.811*clamp((v.agl-.33)/(d.span*.5))
    bank=decay(bank,steer*bankLimit,3*d.roll,dt)
    yaw+=9.81*Math.tan(bank)/Math.max(speed,13)*dt
    // Ease the nose up on a normal final approach. A stalled or steeply
    // banked aircraft can still hit hard, even with this landing assist.
    const approach=.051+.225*clamp(v.agl/(d.rotate*.5))
    pitch=decay(pitch,elevator*(elevator>=0?.352:approach)-stall*.24,2.38,dt)
    const accel=d.thrust*(throttle-.89*speedRatio**2)-7.4*Math.sin(pitch)-Math.abs(bank)*.71-.31
    speed=clamp(speed+(accel-(i.s?d.brake*.52*(1-final):0))*dt,d.rotate*.48,d.cruise*1.1)
    const lift=clamp(speed*Math.sin(pitch),-d.climb,d.climb)-stall*8.7
    climb=decay(climb,lift,2.29,dt)
    if(elevator<0&&speed>d.rotate*.77&&speed<d.rotate*1.46)climb=Math.max(climb,-2.52-v.agl*.86)
  }
  const u=facing(yaw),p=taxi?.p||add(v.p,u,Math.cos(pitch)*speed*dt)
  if(!g.space.get(p)){
    // Streamer is catching up. Stay over the last known ground instead of
    // sampling a missing tile as sea level, and preserve momentum.
    g.waitingTerrain=p
    v.waiting=true
    return
  }
  const ground=g.space.ground(p),liftOff=!v.airborne&&speed>=d.rotate&&elevator>.12&&!taxi
  if(liftOff)climb=2.1
  let y=v.airborne||liftOff?Math.min(4200,v.y+climb*dt):ground
  const sweep=y<ground+550&&bodySweep(v,d,p,u,speed)
  if(sweep&&(dist2(v.p,p)>1e-14||dist2(v.u,u)>1e-14)){
    const missing=missingContact(g.space,v.p,p,sweep)
    if(missing){
      g.waitingTerrain=missing
      v.waiting=true
      return
    }
  }
  v.waiting=false
  if(liftOff)v.takeoff={p:v.p.slice(),y:v.y,yaw:v.yaw,u:v.u}
  let airborne=(v.airborne||liftOff)&&y>ground+.002
  if(v.airborne&&!airborne){
    if(climb<-5.9||Math.abs(bank)>.43){shock(g,v,Math.min(1.6,Math.abs(climb)*.103));g.message('Hard landing')}
    else g.message('Touchdown  ·  Hold the brake')
    bank=pitch=climb=0;y=ground
  }
  const wet=!airborne&&g.space.water(p)
  const blocked=sweep&&bodyBlocked(g.space,v,d,p,y,sweep)
  if(blocked||wet&&!v.floats){
    if(speed>5.6)shock(g,v,Math.min(1.81,speed/28))
    v.taxi=null;v.v=v.throttle=0
    if(v.airborne){v.climb=Math.min(-2,climb);v.y=Math.max(g.space.ground(v.p),v.y+v.climb*dt);v.airborne=v.y>g.space.ground(v.p)+.005}
    syncPilot(g,v)
    return
  }
  // Commit only after the next tile is loaded and the path is clear.
  if(taxi?.used){
    v.taxi=v.taxi.slice(taxi.used)
    v.reverseSteps=Math.max(0,v.reverseSteps-taxi.used)
  }
  if(taxi&&!v.taxi.length){
    v.taxi=null;v.route=null;speed=0
    g.message('Lined up  ·  Apply full power and pitch up',4)
  }else if(!taxi&&v.route){
    v.standPos??=v.p
    if(dist2(v.standPos,p)>13**2||airborne)v.route=null
  }
  if(v.airborne&&!airborne)i.yoke?.center()
  // Follow the new attitude on this frame. Only a deliberate free-look
  // offset eases back to centre, identically in the nose and chase views.
  const keep=i.looking?1:Math.exp(-12*dt)
  g.camYaw=yaw+turn(v.yaw,g.camYaw)*keep
  g.pitch=viewPitch(v,pitch)+(g.pitch-viewPitch(v))*keep
  Object.assign(v,{p,y,v:speed,u,yaw,bank,pitch,climb,throttle,airborne,agl:Math.max(0,y-ground)})
  syncPilot(g,v)
}
