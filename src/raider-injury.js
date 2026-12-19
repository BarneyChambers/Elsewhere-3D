import {clamp,dist2,dot,heading,right,sub} from './geo.js'
import {arms,legs,head,trunk,leftArm,rightArm,leftLeg,rightLeg,crawling} from './injury.js'
import {exitHead,exitStance,leadSide} from './driver-exit.js'
import {handling} from './fire-control.js'
import {blades} from './melee-kit.js'

// Relative metres above the contact floor. A seated casualty remains a
// target below the windowsill, with no standing head or shins to hit.
export function raiderHeight(a){
  if(crawling(a))return .78
  if(a.missing&legs)return 1.38
  const exit=a.role==='driver'&&exitStance(a.pitch)
  if(exit)return exitHead(leadSide(a.seed),exit).y
  return a.state==='aim'?1.51:1.56
}
export function raiderChest(a){
  if(crawling(a))return .45
  if(a.missing&legs)return 1.08
  const exit=a.role==='driver'&&exitStance(a.pitch)
  return 1.21-(exit?.duck||0)*.25
}

export function cuttingEdge(id){
  const family=blades[id]?.family
  return id==='sword'||family==='cut'||family==='chop'||family==='saw'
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
  const force=clamp(.17+Math.sqrt(power/170)*.71+(blast||source.vehicle?.16:melee?.08:0))
  a.hitYaw=delta[0]||delta[1]?heading(delta):heading(sub(a.p,g.p))
  a.hitPart=bit
  a.hitForce=force
  if(!(bit&(arms|legs)))return power
  // Use the same weapon-specific reach as infected hits. A cut or a
  // heavy shot can cost the use of a limb without ending the encounter.
  const reach=handling[weapon]?.injury||0
  const severe=blast?power>=62:melee?cuttingEdge(weapon)&&power>=43:
    reach>0&&(source.distance??Math.sqrt(dist2(from,a.p)))<reach
  if(!severe)return power*(bit&arms?.55:.66)
  a.missing=(a.missing||0)|bit
  if(a.missing===(arms|legs))return Math.max(power,a.hp)
  if(blast)return power
  return Math.min(bit&arms?20:25,power*.48)
}
