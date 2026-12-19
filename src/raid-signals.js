import {dist2} from './geo.js'

// A private guest stops running its own squad when it joins the host.
// Send one short-lived acoustic clue alongside the usual actions. Never
// insert it into the reliable inventory queue or delay a shot for a step.
const quantize=n=>Math.round(n*100)/100
const fresh=(g,e)=>e&&!e.squad&&!e.metro&&e.until>g.time&&g.time-e.at<.65
export function privateSignals(w){
  const g=w.g,ear=w.signals??={seen:new WeakSet(),lit:false,refresh:0}
  const {events,step}=g.horde.sounds
  if(!g.raids.remote||!w.nearby||g.dead||g.flight||w.peer.paused||w.peer.dead){
    for(const e of events)ear.seen.add(e)
    if(step)ear.seen.add(step)
    ear.lit=false
    return
  }
  const light=!!g.torch
  let cue
  for(const e of events){
    if(ear.seen.has(e)||!fresh(g,e))continue
    if(!cue||e.decoy&&!cue.decoy||e.decoy===cue.decoy&&e.radius>=cue.radius)cue=e
  }
  if(!cue&&fresh(g,step)&&!ear.seen.has(step))cue=step
  if(!cue&&light===ear.lit&&(!light||w.elapsed<ear.refresh))return
  const data={light}
  if(cue){
    const [x,z]=cue.p
    data.noise=[quantize(x),quantize(z),quantize(cue.y),quantize(cue.radius),!!cue.decoy,!!cue.motion]
  }
  return {data,commit(){
    ear.lit=light
    ear.refresh=w.elapsed+.8
    if(cue){
      for(const e of events)ear.seen.add(e)
      if(step)ear.seen.add(step)
    }
  }}
}

// Host coordinates and time are authoritative. Reject stale, remote,
// implausible and cross-deck sounds. Steps, a placed alarm and distant
// impacts have different possible offsets from the last accepted pose.
export function hearVisitor(w,data){
  const {g,peer}=w
  if(!data||peer.paused||peer.dead||g.dead||g.mode!=='survival')return
  if(typeof data.light==='boolean'){
    w.litUntil=data.light?w.elapsed+1.7:0
    if(w.visitorPose)w.visitorPose.torch=data.light
  }
  const row=data.noise
  if(!Array.isArray(row)||row.length!==6||w.heardAt>w.elapsed-.08)return
  const [x,z,y,radius,decoy,motion]=row
  if(![x,z,y,radius].every(Number.isFinite)||typeof decoy!=='boolean'||typeof motion!=='boolean'||
    decoy&&motion||radius<1.4||radius>(motion?peer.car?128:28:202))return
  const p=[x,z],gap=motion?peer.car?17:4:decoy?8:25
  if(dist2(p,peer.p)>gap*gap||Math.abs(peer.y-y)>(motion?1.4:5)||!g.space.get(p)||g.space.metro(p,y,true))return
  w.heardAt=w.elapsed
  const event=g.horde.sounds.emit(g,p,radius,motion?.74:decoy?8:1.4,decoy,y)
  if(motion)event.motion=true
}
