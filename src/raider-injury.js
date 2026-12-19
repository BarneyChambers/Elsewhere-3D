import {clamp,decay,dist2,dot,heading,mix,right,sub} from './geo.js'
import {arms,legs,head,trunk,leftArm,rightArm,leftLeg,rightLeg,crawling} from './injury.js'
import {exitHead,exitStance,leadSide} from './driver-exit.js'
import {handling} from './fire-control.js'
import {blades} from './melee-kit.js'

// Match the deterministic fitting used in the crowd renderer without
// importing any display assets into the simulation or the server.
const shortRig=a=>a.role!=='driver'&&a.seed%4===1
export const raiderReloadTime=a=>a.missing&arms?2:1.7

// Pose and collision sample the same clock, independent of render rate.
// A new arrival or a checkpoint has only the settled stance. A reversal
// starts at the fraction already reached, not at the old endpoint.
export function raiderDuck(a,now,lowered=a.crouched){
  if(a.missing&legs)return 0
  const target=lowered?1:0
  if(a.crouchAt==null||!Number.isFinite(now)||now-a.crouchAt>=.4)return target
  return decay(a.crouchFrom,target,24,Math.max(0,now-a.crouchAt))
}

export function changeCrouch(a,lowered,now){
  if(!!lowered===!!a.crouched)return
  a.crouchFrom=raiderDuck(a,now,!!lowered)
  a.crouchAt=now
}

// The same local kick drives both the fitted skeleton and the shot pose,
// including when the room samples an earlier frame. Resolve the incoming
// heading against the current facing. A new impact replaces the last one.
// X points to the fitted body's left, Z is forward, angles are in radians.
export function raiderImpulse(a,now,out={},at=a.hitAt,weight=1){
  const part=out.part=a.hitPart||trunk
  const t=(now-(at??-Infinity))/(part&legs?.62:part===head?.36:.48)
  const pulse=t>=0&&t<1?Math.sin(Math.PI*Math.sqrt(t))*(1-t)*1.21:0
  const f=out.power=pulse*(.42+.66*(a.hitForce??.73))*weight
  const dir=(a.hitYaw??(a.yaw+Math.PI))-a.yaw
  const x=out.x=-Math.sin(dir)*f,z=out.z=Math.cos(dir)*f
  const hand=out.hand=part===leftArm?1:part===rightArm?-1:0
  const knee=out.knee=part===leftLeg?1:part===rightLeg?-1:0
  out.kick=hand?-.37*f:knee?.19*f:-.24*f
  out.drop=f*(knee?.152:hand?.029:.052)
  out.hipX=x*.061-.047*knee*f
  out.hipZ=.055*z
  const bend=part===trunk?.28:knee?.15:.19
  out.spinePitch=bend*z+.074*f
  out.spineRoll=-bend*x+.12*hand*f
  out.chestPitch=hand?-.14*f:.073*z
  out.chestRoll=-.13*x+.14*hand*f
  out.sway=-.17*hand*f
  out.releaseX=.29*f+.14*x
  out.releaseY=-.21*f
  out.releaseZ=.16*z
  return out
}

// Losing the second leg is immediate. The head, chest and remaining hands
// still have a short way to fall. A later hit must not restart that descent.
// Saved and newly streamed casualties without a start time are at rest.
export function raiderDescent(a,now){
  if(!crawling(a))return 0
  if(!Number.isFinite(a.groundedAt)||!Number.isFinite(now))return 1
  const t=clamp((now-a.groundedAt)/.4)**1.54
  return t*t*(3-2*t)
}

// Relative metres above the contact floor. A seated casualty remains a
// target below the windowsill, with no standing head or shins to hit.
export function raiderHeight(a,now,duck=raiderDuck(a,now)){
  const short=shortRig(a)
  if(crawling(a))return mix(short?1.22:1.38,short?.7:.78,raiderDescent(a,now))
  if(a.missing&legs)return short?1.22:1.38
  const exit=a.role==='driver'&&exitStance(a.pitch)
  if(exit)return exitHead(leadSide(a.seed),exit).y
  const upright=(a.state==='aim'?1.51:1.56)-(short?.16:0)
  return mix(upright,short?1.06:1.14,duck)
}
export function raiderChest(a,now,duck=raiderDuck(a,now)){
  const short=shortRig(a)
  if(crawling(a))return mix(short?.94:1.08,short?.39:.45,raiderDescent(a,now))
  if(a.missing&legs)return short?.94:1.08
  const exit=a.role==='driver'&&exitStance(a.pitch)
  return mix(short?1.07:1.21,short?.76:.83,duck)-(exit?.duck||0)*.25
}

export function cuttingEdge(id){
  const style=blades[id]
  // Swing families also contain blunt implements. The machete sweeps
  // like a bat and the sledgehammer uses the same wind-up as an axe.
  return id==='sword'||style?.family==='saw'||style?.category==='Axe'||
    style?.category==='Blade'&&style.family!=='stab'&&style.power>=70
}

// Pick the side exposed to a blast or sweep in the actor's coordinates.
// At a square-on approach the direction of the swing breaks the tie.
export function exposedLimb(a,from,low,hand=1){
  const side=dot(sub(from,a.p),right(a.yaw))
  const positive=Math.abs(side)>.06?side>0:hand>0
  const bit=low?positive?rightLeg:leftLeg:positive?rightArm:leftArm
  return a.missing&bit?trunk:bit
}

// Called by the authority on a resolved contact. Direction and strength
// describe the incoming impulse, independent of subsequent AI movement.
export function woundRaider(g,a,power,source={}){
  const {weapon,blast,melee}=source,from=source.from||g.p
  const delta=sub(a.p,from)
  const part=source.part
  let bit=part==='head'||part===head?head:
    part===leftArm||part===rightArm||part===leftLeg||part===rightLeg?part:trunk
  if(blast&&power>=62)bit=exposedLimb(a,from,source.blastY<a.y+.75)
  if(a.missing&bit)return 0
  const extra=blast||source.vehicle ? .16 : melee ? .08 : 0
  a.hitYaw=delta[0]||delta[1]?heading(delta):heading(sub(a.p,g.p))
  a.hitPart=bit
  a.hitForce=clamp(.17+Math.sqrt(power/170)*.71+extra)
  if(!(bit&(arms|legs)))return power
  // Use the same weapon-specific reach as infected hits. A cut or a
  // heavy shot can cost the use of a limb without ending the encounter.
  const reach=handling[weapon]?.injury||0
  const severe=blast?power>=62:melee?cuttingEdge(weapon)&&power>=43:
    reach>0&&(source.distance??Math.sqrt(dist2(from,a.p)))<reach
  if(!severe)return Math.min(bit&arms?18:22,power*(bit&arms?.24:.29))
  a.missing=(a.missing||0)|bit
  if(bit&legs&&crawling(a))a.groundedAt=g.time
  if(a.missing===(arms|legs))return Math.max(power,a.hp)
  if(blast)return power
  return Math.min(bit&arms?20:25,power*.48)
}
