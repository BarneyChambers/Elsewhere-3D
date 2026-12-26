import {dist2,lerp,mix,turn} from './geo.js'
import {guns} from './field-kit.js'
import {handling,muzzleHeight} from './fire-control.js'
import {incoming} from './raider-cover.js'
import {footSurface} from './action-noise.js'
import {emittedReport} from './infected-hearing.js'

// A private guest stops running its own squad when it joins the host.
// Send one short-lived acoustic clue alongside the usual actions. Never
// insert it into the reliable inventory queue or delay a shot for a step.
const quantize=n=>Math.round(n*100)/100
const fresh=(g,e,metro=false)=>e&&!e.resumed&&!e.squad&&!e.world&&!!e.metro===metro&&e.until>g.time&&g.time-e.at<.65
const direct=id=>typeof id==='string'&&Object.hasOwn(guns,id)&&id!=='fw190'&&
  (guns[id].family!=='launcher'||id==='fw188')

// useDoor creates its own sound on the host after the door command passes
// the reach and obstruction checks. Do not announce a second predicted one.
function pendingDoor(w,e){
  return e.door!=null&&w.outbox.some(([kind,id])=>kind==='door'&&id===e.door)
}

// A firing pose can arrive after the intent. Repeat only the latest short
// line, never the acoustic event, inventory action or damage command.
function shotLine(w,ear,events){
  const g=w.g,fx=g.shotFX
  if(!fx?.point||g.time<fx.time||g.time-fx.time>.38||!g.raids.actors.size||
    fx.id!==g.equip.gun||!direct(fx.id)||fx.surface==='projectile')return
  if(ear.fx!==fx){
    if(!Array.isArray(fx.point.p)||fx.point.p.length!==2||
      ![fx.time,fx.point.y,...fx.point.p].every(Number.isFinite))return
    const fired=events.find(e=>!e.impact&&e.at===fx.time&&e.radius===handling[fx.id].noise&&
      !e.decoy&&fresh(g,e)&&!ear.seen.has(e))
    if(!fired)return
    ear.fx=fx;ear.echo=w.seen;ear.until=w.elapsed+.34;ear.attempts=0
  }
  if(w.elapsed>ear.until||ear.attempts>=3)return
  const {p,y}=fx.point
  return [w.sent+1,ear.echo,Math.round(fx.time*1000),fx.id,quantize(p[0]),quantize(y),quantize(p[1])]
}

export function privateSignals(w){
  const g=w.g,ear=w.signals??={seen:new WeakSet(),lit:false,refresh:0}
  const {events,step}=g.horde.sounds
  // Raiders remain on the surface. Infected can also be simulated by
  // the leader underground, using the same small acoustic packet.
  const metro=!!(w.following&&w.followedMetro)
  if(!w.following&&!g.raids.remote||!w.nearby||g.dead||g.flight||w.peer.paused||w.peer.dead){
    for(const e of events)ear.seen.add(e)
    if(step)ear.seen.add(step)
    ear.lit=false;ear.until=-1
    return
  }
  const light=!!g.torch,line=!metro&&shotLine(w,ear,events)
  let cue
  for(const e of events){
    if(ear.seen.has(e)||!fresh(g,e,metro))continue
    if(pendingDoor(w,e)){ear.seen.add(e);continue}
    if(!cue||e.decoy&&!cue.decoy||e.decoy===cue.decoy&&e.radius>=cue.radius)cue=e
  }
  if(!cue&&fresh(g,step,metro)&&!ear.seen.has(step))cue=step
  if(!cue&&!line&&light===ear.lit&&(!light||w.elapsed<ear.refresh))return
  const data={light}
  if(line)data.line=line
  if(cue){
    const [x,z]=cue.p
    data.noise=[quantize(x),quantize(z),quantize(cue.y),quantize(cue.radius),!!cue.decoy,!!cue.motion]
  }
  return {data,commit(){
    ear.lit=light
    ear.refresh=w.elapsed+.8
    if(line)ear.attempts++
    if(cue){
      for(const e of events)ear.seen.add(e)
      if(step)ear.seen.add(step)
    }
  }}
}

// The peer clock is independent. Match an accepted, recent firing pose,
// a recent host snapshot, and a fresh intent. The local millisecond stamp
// just identifies retries of the same shot. No shot can cause a hit here.
function hearLine(w,row){
  const {g,peer}=w
  if(!Array.isArray(row)||row.length!==7||!w.visitor||peer.air||!g.raids.actors.size)return
  const [seq,echo,stamp,id,x,y,z]=row,kit=peer.kit
  if(seq!==w.seen||!Number.isSafeInteger(echo)||echo<1||echo>w.sent||w.sent-echo>5||
    !Number.isSafeInteger(stamp)||stamp<0||stamp>1e12||!direct(id)||!Array.isArray(kit)||
    kit[0]!==id||typeof kit[2]!=='boolean'||kit[3]!=='shot'||
    ![x,y,z,peer.yaw,kit[1],kit[4]].every(Number.isFinite)||kit[4]<0||kit[4]>.5)return
  // Keep the last accepted pass across brief interruptions in pose updates.
  const previous=w.heardLine
  if(previous&&(previous.stamp>=stamp||w.elapsed-previous.at<.08))return
  const p=peer.p,h=peer.y+(peer.crouch?.97:1.37),dx=x-p[0],dz=z-p[1]
  const length=Math.hypot(dx,dz),distance=Math.hypot(length,y-h)
  if(length<.5||distance>232||!g.space.get(p)||g.space.metro(p,peer.y,true)||
    Math.abs(turn(peer.yaw,Math.atan2(dx,-dz)))>.48+Math.atan2(1,length)||
    Math.abs(kit[1]-Math.atan2(h-y,length))>.48+Math.atan2(1.5,length))return
  w.heardLine={stamp,at:w.elapsed}
  // The host owns the muzzle, cover, ground and weapon reach. Guards
  // beyond 56 m ignore the pass, even behind a magnified shot.
  const t=Math.min(1,57/length,(handling[id].range??Infinity)/distance)
  const q=lerp(p,[x,z],t),end=mix(h,y,t)
  const stop=g.space.project(p,h,q,end,.031,true)
  let through=0
  for(let d=.48;through<stop;d+=.48){
    const f=Math.min(stop,d/(length*t)),point=lerp(p,q,f)
    if(!g.space.get(point)||g.space.height(point)>mix(h,end,f))break
    through=f
  }
  if(through)incoming(g,{p,y:h},{p:lerp(p,q,through),y:mix(h,end,through)})
}

// Host coordinates and time are authoritative. Reject stale, remote,
// implausible and cross-deck sounds. Steps, a placed alarm and distant
// impacts have different possible offsets from the last accepted pose.
export function hearVisitor(w,data,metro=false){
  const {g,peer}=w
  if(!data||peer.paused||peer.dead||g.dead||g.mode!=='survival')return
  if(data.line&&!metro)hearLine(w,data.line)
  if(typeof data.light==='boolean'){
    w.litUntil=data.light?w.elapsed+1.7:0
    if(w.visitorPose)w.visitorPose.torch=data.light
  }
  const row=data.noise
  if(!Array.isArray(row)||row.length!==6||w.heardAt>w.elapsed-.08)return
  const [x,z,y,radius,decoy,motion]=row
  // Slowest creep, trainers, maximum stealth, fresh snow. Lower only
  // the footstep floor. Vehicles and explicit reports retain their caps.
  const minimum=motion&&!peer.car ? .66 : 1.4
  if(![x,z,y,radius].every(Number.isFinite)||typeof decoy!=='boolean'||typeof motion!=='boolean'||
    decoy&&motion||radius<minimum||radius>(motion?peer.car?128:28:202))return
  // Only an actual throw reaches 16 m minus the 51 cm landing clearance.
  // Allow one footstep update of movement beyond that, and retest cover.
  const lure=decoy&&radius===47
  const p=[x,z],gap=motion?peer.car?17:4:lure?15.5+4:decoy?8:25
  if(dist2(p,peer.p)>gap*gap||Math.abs(peer.y-y)>(motion?1.4:5)||!g.space.get(p)||!!g.space.metro(p,y,true)!==metro)return
  if(lure){
    // The private pose can name a vehicle parked elsewhere in the
    // host's copy. Exempt only a matching hull at the accepted seat.
    const car=peer.car&&!peer.car.board&&Object.hasOwn(g.vehicles||{},peer.car.id)&&g.vehicles[peer.car.id]
    const ride=car?.p&&car.id!==g.driving&&dist2(car.p,peer.p)<1.5**2&&Math.abs(car.y-peer.y)<1&&car.id
    if(g.space.cast(peer.p,peer.y+1.12,p,y+.55,.08,ride)<.999)return
  }
  w.heardAt=w.elapsed
  const s=g.horde.sounds
  if(motion){
    const surface=!peer.car&&footSurface(g,p,undefined,{p,y})
    const event=s.otherStep(g,p,y,radius,peer.car?.id,surface?.covered)
    if(surface&&dist2(g.p,p)<Math.min(32,6+radius)**2&&!(w.footAt>w.elapsed)){
      w.footAt=w.elapsed+.165
      g.sound(peer.immersion>.28?'swim':surface.type,p,Math.min(.76,.1+radius*.035),y,event)
    }
    return
  }
  const event=s.emit(g,p,radius,decoy?8:1.4,decoy,y)
  // The host may be in a different vehicle beside the guest.
  event.vehicle=lure?undefined:peer.car?.id
  if(event.vehicle)event.seat='visitor'
  event.world=true
  const mounted=event.vehicle&&y>peer.y+1.1
  const speaker=!decoy&&dist2(p,peer.p)<4**2?w.visitor:null
  let height=mounted?y:undefined
  if(speaker&&!event.vehicle&&Math.abs(peer.y-y)<.35&&Array.isArray(peer.kit)){
    const [id,,focus,phase]=peer.kit
    // An intent can precede the firing pose. Without the shot, exclude
    // quiet contacts and the 74 m call which can share a weapon radius.
    if((phase==='shot'||phase==='idle'&&radius>28&&radius!==74)&&typeof focus==='boolean'&&
      typeof peer.crouch==='boolean'&&typeof id==='string'&&Object.hasOwn(handling,id)&&handling[id].noise===radius)
      height=muzzleHeight(id,y,peer.crouch,focus)
  }
  emittedReport(event,speaker,height,mounted?g.space.height(p,peer.y):undefined)
  if(lure){
    // A visitor's alarm can ring locally without becoming our inventory,
    // saved lure or fresh action to send back through the private relay.
    s.visitorLure=event
    g.sound('lure',event.p,1,event.y)
  }
}
