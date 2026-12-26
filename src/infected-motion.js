import {clamp,hash,roll,TAU} from './geo.js'

// Interpolate angular velocity between the captured walking, jogging and
// sprinting speeds, then convert it to radians per metre. A change of gait
// cannot make the legs suddenly slow down as the body accelerates.
export function strideRate(speed){
  if(speed<=.9)return 4.71
  if(speed<2.36)return (4.239+(speed-.9)*(5.7112-4.239)/1.46)/speed
  if(speed<4.36)return (5.7112+(speed-2.36)*(8.4148-5.7112)/2)/speed
  return 1.93
}
export const crawlRate=7.18,injuredRate=4.54
export function advanceStride(z,metres,low){
  const rate=low?crawlRate:z.missing?injuredRate:strideRate(z.speed)
  z.phase=(z.phase+metres*rate/z.scale)%TAU
}

// Cadence is authoritative in the simulation. Blend *stride lengths*,
// rather than velocities, to keep a loaded boot stationary as speed changes.
export const strides=[0,TAU/strideRate(.9),TAU/strideRate(2.8),TAU/strideRate(4.36)]
export function chaseBlend(speed){
  const length=TAU/strideRate(speed)
  const i=length<strides[2]?1:2
  return i+clamp((length-strides[i])/(strides[i+1]-strides[i]))
}
export const gaitSlot=(style,clip)=>style&&clip>=1&&clip<=3?7+3*(style-1)+clip-1:clip
export const strideFrames=36

export const alertTurn=15,shuffle=17,reachPair=19,lastCue=reachPair+1
export const contact=.54
// Pose families share the same normalized foot contacts. Reweight the
// choice, never the authoritative phase, distance or attack clock.
// The two build channels are the same as portrait.features (1001+26/27).
export function pursuitStyle(key,stage){
  const mass=roll(key,1027),muscle=roll(key,1028),loss=stage/5
  const heavy=.16+.32*mass+.06*muscle-.10*loss
  const uneven=.16+.35*loss+.08*(1-muscle)
  const pick=roll(key,3305)
  return pick<heavy?0:pick<heavy+uneven?1:2
}
export function motionTrack(z){
  const seed=hash(z.id)
  // A few restless bodies break up the longer slumps in a waiting crowd.
  // Keep this clock independent of movement distance and network ticks.
  const restlessness=((seed>>>11)&255)/255
  return {style:seed%3,idleRate:.171+.196*restlessness**2,seed:(seed>>>8)/16777216,clip:0,gait:0,
    from:0,fromFraction:0,dominant:0,since:-1,seen:!!z.see,detailUntil:-1,
    turn:(seed>>>4)&1,step:(seed>>>5)&1,reach:(seed>>>6)&1,attacking:false,
    cue:0,started:0,length:0,turnAt:0,stepAt:0,launch:0,readyAt:-1}
}

// The idle bank has two halves with the same boundary pose. A fresh
// gesture and hesitation each lap, chosen without keeping a timer on
// the actor. A returning observer sees the same motion as one who stayed.
export function restPhase(track,time){
  const clock=track.idleRate*time+11*track.seed
  const lap=Math.floor(clock),u=clock-lap
  const pick=roll(track.seed*16777216,lap)
  const pause=.45*(2*u-1)+.71*(pick*11%1-.5)
  const slump=pick<.31+.34*track.seed?0:1
  return .5*(slump+u+u*(1-u)*pause)
}

// Anticipation and settling can differ while start, bearing and release
// remain locked to the notice, including a delayed sound or a late join.
export function cuePhase(track,time){
  const t=clamp((time-track.started)/track.length)
  return t+t*(1-t)*.69*(track.seed-.5)
}

// All members of the nine-clip family use the same normalized support
// centres. The asymmetric style's small phase bias is baked per body.
export function gait(speed,previous){
  if(speed>(previous===3?3.17:3.59))return 3
  if(speed>(previous>=2?1.32:1.59))return 2
  return speed>(previous>=1?.082:.154)?1:0
}

export function chooseCue(z,track,time){
  track.gait=gait(z.speed,track.gait)
  const spotted=z.see&&!track.seen
  track.seen=!!z.see
  const active=z.attack>0
  if(active&&!track.attacking)track.reach^=1
  track.attacking=active
  if(active||z.missing||z.hp<=0||z.stagger>.02||z.press||z.vault||z.descent||z.ingress||z.ragdoll){
    track.cue=0
    return active&&!z.missing?reachPair+track.reach:0
  }
  if(z.notice&&z.notice.age<z.notice.duration){
    // A late first frame or a restored actor can already be mid-turn.
    // World yaw increases to the right, the odd pose looks to rig left.
    track.started=time-z.notice.age
    track.length=z.notice.duration
    track.turnAt=time+3.12
    track.cue=0
    if(z.notice.age<0)return 0
    return alertTurn+(z.notice.side>0?1:0)
  }
  if(z.speed>1.11||time>=track.started+track.length)track.cue=0
  const delay=.216+.26*track.seed
  if(z.speed<.72&&z.stuck>delay&&time>=track.stepAt){
    // A queue can meet one obstacle on the same tick. Vary which
    // foot tests the gap and how long the actor waits before retrying.
    const effort=roll(track.seed*16777216,Math.floor(z.stuck*2))
    track.step^=1;track.cue=shuffle+track.step
    track.started=time-Math.min(z.stuck-delay,.182*effort)
    track.length=.572+.283*effort
    track.stepAt=time+.927+.34*(effort*7%1)
  }else if(spotted&&z.speed<.95&&time>=track.turnAt){
    track.turn^=1;track.cue=alertTurn+track.turn
    track.started=time;track.length=.48+.12*track.seed;track.turnAt=time+3.12
  }
  return track.cue
}

// A gait can cross two speed thresholds before its fade out of a blocked
// step or idle finishes. Keep the destination while both texture samples
// are busy, then ease its stride towards the measured speed.
export function launchGait(track,z,time,lod){
  const gait=track.gait
  if(!gait||z.missing||lod===2)return gait
  const foot=track.foot
  // Support can stop moving before the filtered speed decays. Settle
  // onto both heels instead of hanging mid-stride against an obstacle.
  if(!lod&&foot?.brake>.133)return 0
  if(!track.launch){
    if(track.clip===0&&track.source>=1&&track.left>.2)return track.source
    // The pursuit filter trails the first step out of a standstill.
    // Choose the stride that will bear weight as the new pose lands.
    if(!lod&&foot?.speed>1.5&&(track.clip===0||track.clip>=4))
      return Math.max(gait,Math.round(chaseBlend(.37*z.speed+.63*foot.speed)))
    return gait
  }
  if(time<track.readyAt)return track.launch
  if(lod>0||time>=track.readyAt+.117){
    track.launch=0
    return gait
  }
  const t=(time-track.readyAt)/.117
  track.stride=track.launch+(chaseBlend(z.speed)-track.launch)*t*t*(3-2*t)
  return clamp(gait,Math.floor(track.stride),Math.ceil(track.stride))
}

// Reserve a departing runner's second sample until its stride settles
// onto one clip. Promotions wait for that slot before blending in.
export function matchStride(track,allowed,near,time){
  const dt=time-track.matchAt
  if(!allowed)track.match=0
  else if(track.last===undefined||dt>.28||dt<0)track.match=near?1:0
  else track.match=clamp(track.match+dt*(near?8:-8))
  track.matchAt=time
}

export function changePose(track,clip,altered,time){
  const moving=clip>=1&&clip<=3&&!altered
  const timed=track.paired?!moving:track.left&&(!moving||!track.clip||track.clip>=4||track.source<=0)
  const reverse=timed&&!track.paired&&!track.altered&&!altered&&clip<4&&track.source===clip
  const keep=timed&&!reverse&&track.blend>.5
  // If both samples are in use, finish on the stronger one before
  // entering the new action. This takes at most 53 ms, less on a hit.
  track.exit=0
  if(timed&&!reverse&&track.match){
    const share=keep?1-track.blend:track.blend
    if(share>.055){
      track.exit=share*(clip===5?.048:.106)
      track.remainder=share
      track.oldRow=keep?track.last:track.from
      track.oldFraction=keep?track.fraction:track.fromFraction
    }
  }
  if(!keep){
    const shift=moving?0:track.dominant
    track.from=track.last+shift*(strideFrames+1)
    track.fromFraction=track.fraction
    track.source=track.clip<4&&!track.altered?track.clip+shift:-1
    track.sourceStart=track.start+shift*(strideFrames+1)
  }
  if(keep||track.exit)track.source=-1
  const stopping=track.source>0&&!altered&&(!clip||clip===shuffle||clip===shuffle+1)
  track.duration=stopping?.207+.032*track.seed:clip===5?.072:clip>=4?.104:
    moving&&track.foot?.speed>1.5&&track.source<=0?.108+.018*track.seed:.149
  // Reversing a stop keeps both rows and swaps their weights exactly.
  track.since=time+(reverse?-track.duration*track.left:track.exit)
  if(track.source===0)track.idle=(track.f+1-(time-track.since)*track.idleRate*.5)%1
  if(!moving)track.launch=0
  else if(track.source<=0||track.source===clip){
    track.launch=track.stride=clip
    track.readyAt=track.since+track.duration
  }
}

// Advance the source in the same support phase as the destination while
// changing gaits. Pose numbers include a subframe for exactly one blend.
// Recovery and interrupted actions keep their authoritative contact pose.
export function transitionPose(track,z,time,lod){
  const left=lod<2&&track.since>-1?clamp(1-(time-track.since)/track.duration):0
  track.left=left;track.paired=false
  track.blend=left*left*(3-2*left)
  track.dominant=0
  if(lod<2&&track.exit&&time<track.since){
    const q=clamp((track.since-time)/track.exit)
    track.last=track.oldRow;track.fraction=track.oldFraction
    track.blend=1-track.remainder*q*q*(3-2*q)
    return
  }
  let start=track.sourceStart,phase=(z.blendPose?.stride??z.phase)/TAU
  // Spend the second texture lookup on matched stride length only for
  // nearby runners. Keep the same pair of poses across the hysteresis
  // boundary, swapping which one is primary. Actions own both channels.
  if(lod===0&&track.clip>=1&&track.clip<=3&&!track.altered&&
    (!left||track.source>=1&&Math.abs(track.source-track.clip)===1)){
    track.paired=true
    const stride=track.launch&&time>=track.readyAt?track.stride:chaseBlend(z.speed)
    const value=track.match??1,weight=value*value*(3-2*value)
    // A runner can change gaits while leaving detail range. Fade into
    // the ordinary timed transition at its current point.
    const before=left?(track.source-track.clip)*track.blend:0
    const delta=clamp(stride-track.clip,-1,1)*weight+before*(1-weight)
    track.blend=Math.abs(delta)
    if(!track.blend)return
    if(track.blend>.5)track.dominant=Math.sign(delta)
    start=track.start+Math.sign(delta)*(strideFrames+1)
    phase=track.f%1
  }else{
    if(!left||track.source<0)return
    if(track.source===0)phase=(track.idle+(time-track.since)*track.idleRate*.5)%1
  }
  const source=Math.fround(start+phase*strideFrames)
  track.from=Math.floor(source)
  track.fromFraction=source-track.from
}
