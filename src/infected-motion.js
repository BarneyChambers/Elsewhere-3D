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
export function advanceStride(z,metres,low){
  const rate=low?7.18:z.missing?4.54:strideRate(z.speed)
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
    cue:0,started:0,length:0,turnAt:0,stepAt:0}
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
  if(z.speed<.72&&z.stuck>.29&&time>=track.stepAt){
    track.step^=1;track.cue=shuffle+track.step
    track.started=time;track.length=.72+.14*track.seed;track.stepAt=time+1.06+.15*track.seed
  }else if(spotted&&z.speed<.95&&time>=track.turnAt){
    track.turn^=1;track.cue=alertTurn+track.turn
    track.started=time;track.length=.48+.12*track.seed;track.turnAt=time+3.12
  }
  return track.cue
}

// Advance the source in the same support phase as the destination while
// changing gaits. Pose numbers include a subframe for exactly one blend.
// Recovery and interrupted actions keep their authoritative contact pose.
export function transitionPose(track,z,time,lod){
  const left=lod<2&&track.since>=0?clamp(1-(time-track.since)/track.duration):0
  track.blend=left*left*(3-2*left)
  track.dominant=0
  let start=track.sourceStart,phase=z.phase/TAU
  // Spend the second texture lookup on matched stride length only for
  // nearby runners. Keep the same pair of poses across the hysteresis
  // boundary, swapping which one is primary. Actions own both channels.
  if(lod===0&&track.clip>=1&&track.clip<=3&&!track.altered&&
    (!left||track.source>=1&&Math.abs(track.source-track.clip)===1)){
    const delta=clamp(chaseBlend(z.speed)-track.clip,-1,1)
    track.blend=Math.abs(delta)
    if(!track.blend)return
    if(track.blend>.5)track.dominant=Math.sign(delta)
    start=track.start+Math.sign(delta)*(strideFrames+1)
    phase=track.f%1
  }else{
    if(!left||track.source<0)return
    if(track.source===0)phase=(phase+time*track.idleRate)%1
  }
  const source=Math.fround(start+phase*strideFrames)
  track.from=Math.floor(source)
  track.fromFraction=source-track.from
}
