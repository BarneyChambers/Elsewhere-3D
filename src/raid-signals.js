import {dist2,lerp,mix,turn} from './geo.js'
import {guns} from './field-kit.js'
import {handling} from './fire-control.js'
import {incoming} from './raider-cover.js'

// A private guest stops running its own squad when it joins the host.
// Send one short-lived acoustic clue alongside the usual actions. Never
// insert it into the reliable inventory queue or delay a shot for a step.
const quantize=n=>Math.round(n*100)/100
const fresh=(g,e)=>e&&!e.resumed&&!e.squad&&!e.metro&&e.until>g.time&&g.time-e.at<.65
const direct=id=>typeof id==='string'&&Object.hasOwn(guns,id)&&id!=='fw190'&&
  (guns[id].family!=='launcher'||id==='fw188')

// useDoor creates its own sound on the host after the door command passes
// the reach and obstruction checks. Do not announce a second predicted one.
function pendingDoor(w,e){
  if(e.radius!==12&&e.radius!==24)return false
  return w.outbox.some(([kind,id])=>{
    const t=kind==='door'&&w.g.doorTimers[id]
    return t&&Math.abs(t.until-t.length-e.at)<1e-6&&Math.abs(e.until-e.at-.74)<1e-6
  })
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
    const fired=events.find(e=>e.at===fx.time&&e.radius===handling[fx.id].noise&&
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
  if(!g.raids.remote||!w.nearby||g.dead||g.flight||w.peer.paused||w.peer.dead){
    for(const e of events)ear.seen.add(e)
    if(step)ear.seen.add(step)
    ear.lit=false;ear.until=-1
    return
  }
  const light=!!g.torch,line=shotLine(w,ear,events)
  let cue
  for(const e of events){
    if(ear.seen.has(e)||!fresh(g,e))continue
    if(pendingDoor(w,e)){ear.seen.add(e);continue}
    if(!cue||e.decoy&&!cue.decoy||e.decoy===cue.decoy&&e.radius>=cue.radius)cue=e
  }
  if(!cue&&fresh(g,step)&&!ear.seen.has(step))cue=step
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
export function hearVisitor(w,data){
  const {g,peer}=w
  if(!data||peer.paused||peer.dead||g.dead||g.mode!=='survival')return
  if(data.line)hearLine(w,data.line)
  if(typeof data.light==='boolean'){
    w.litUntil=data.light?w.elapsed+1.7:0
    if(w.visitorPose)w.visitorPose.torch=data.light
  }
  const row=data.noise
  if(!Array.isArray(row)||row.length!==6||w.heardAt>w.elapsed-.08)return
  const [x,z,y,radius,decoy,motion]=row
  if(![x,z,y,radius].every(Number.isFinite)||typeof decoy!=='boolean'||typeof motion!=='boolean'||
    decoy&&motion||radius<1.4||radius>(motion?peer.car?128:28:202))return
  // Only an actual throw reaches 16 m minus the 51 cm landing clearance.
  // Allow one footstep update of movement beyond that, and retest cover.
  const lure=decoy&&radius===47
  const p=[x,z],gap=motion?peer.car?17:4:lure?15.5+4:decoy?8:25
  if(dist2(p,peer.p)>gap*gap||Math.abs(peer.y-y)>(motion?1.4:5)||!g.space.get(p)||g.space.metro(p,y,true))return
  if(lure&&g.space.cast(peer.p,peer.y+1.12,p,y+.55,.08)<.999)return
  w.heardAt=w.elapsed
  const event=g.horde.sounds.emit(g,p,radius,motion?.74:decoy?8:1.4,decoy,y)
  if(motion)event.motion=true
}
