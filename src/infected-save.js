import {isWearable} from './infected-gear.js'
import {knockdownSnapshot,validKnockdown} from './ragdoll-save.js'
import {nightSprintDistance} from './night-watch.js'

// A live actor can own a physics body, a spatial bin and a prediction.
// Project in both directions so a new runtime property cannot leak into a
// checkpoint or enter the resumed actor through an older save.
const words=s=>s.split(' ')
const vectors=words('p home memory seenVelocity strideClue rally search peek push')
const numbers=words('pursuit speed stagger attack swingSpeed fall wind phase wander sight alert wait stuck floorY radius memoryY rallyY searchUntil slowUntil tryAt vertical deadTime observedAt paneSight runMetres')
const flags=words('see force dormant reroute decoy onFriend air dropped')
const details={
  notice:words('bearing side duration age'),
  focus:words('p y at amount id interrupted'),
  doorClue:words('p id'),
  resident:words('id out'),
  press:words('phase drive reach'),
  reaction:words('at pause length side push'),
  flight:words('id sign i side'),
  vault:words('kind start land u y floor heading length front back step high ledge top duration progress support fromCab prop'),
  descent:words('start land y floor retain vertical duration progress'),
  ingress:words('id room outside inside out sill y start startY duration progress')
}
for(const k of Object.keys(details))details[k]=new Set(details[k])
const travellers=new Set(words('id outfit hp missing attire'))
const durable=new Set([...travellers,...words('gear model scale yaw pace group chasing metro support'),...vectors,...numbers,...flags,...Object.keys(details)])
const transient=words('predictedReaction blendPose netAt targetSeat ragdoll runX runZ')
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const finite=Number.isFinite
const sign=v=>v===1||v===-1
const timed=v=>finite(v.duration)&&v.duration>0&&finite(v.progress)&&v.progress>=0&&v.progress<=1

function select(source,keys){
  const row={}
  // Keep the same property order as a newly spawned actor.
  for(const k in source){
    if(!keys.has(k)||!Object.hasOwn(source,k))continue
    const v=source[k]
    if(v===undefined)continue
    if(Array.isArray(v))row[k]=v.slice()
    else if(record(v)&&Object.hasOwn(details,k))row[k]=select(v,details[k])
    else row[k]=v
  }
  return row
}
export function infectedSnapshot(z){
  // Relocation saves just the identity and wounds of each surviving actor.
  if(z.home===undefined)return select(z,travellers)
  const row=select(z,durable)
  if(row.swingSpeed!=null&&!row.attack)delete row.swingSpeed
  if(z.ragdoll)knockdownSnapshot(z,row)
  return row
}

export function validTraveller(z){
  return Object.keys(z).every(k=>travellers.has(k))
}

// Crew members and infected follow the same traversal plans.
export function validVault(v,point,id){
  if(!timed(v)||!point(v.start)||!point(v.land)||!point(v.ledge)||!point(v.u)||
     Math.abs(Math.hypot(...v.u)-1)>.01||!finite(v.length)||v.length<=0||
     ![v.heading,v.y,v.floor,v.front,v.step,v.high,v.top].every(finite))return false
  if(v.kind==='mantle')return v.back===undefined&&
    (v.prop===true?v.support===undefined:id(v.support))&&
    (v.fromCab===undefined||typeof v.fromCab==='boolean')
  return (v.kind==='vault'||v.kind==='fence')&&finite(v.back)&&v.support===undefined&&
    v.prop===undefined&&v.fromCab===undefined
}

export function validDescent(v,point){
  return timed(v)&&point(v.start)&&point(v.land)&&typeof v.retain==='boolean'&&
    finite(v.vertical)&&finite(v.y)&&finite(v.floor)
}

// The outer survivor contract checks identity, appearance, coordinates and
// the numeric actor core. Older saves can carry obsolete i/j bin numbers.
// They are harmless on input and are rebuilt by Horde on the next tick.
export function validInfectedState(z,point,id){
  for(const k of transient)if(Object.hasOwn(z,k))return false
  if(z.knockdown!==undefined&&!validKnockdown(z))return false
  for(const k of vectors)if(z[k]!=null&&!point(z[k]))return false
  if(z.strideClue&&(Math.hypot(...z.strideClue)>7.5||z.seenVelocity||!z.memory))return false
  if(z.peek&&(!z.search||!z.memory||z.observedAt==null||
    Math.hypot(z.peek[0]-z.search[0],z.peek[1]-z.search[1])>3))return false
  for(const k of numbers)if(z[k]!=null&&!finite(z[k]))return false
  if(z.runMetres!=null&&(z.runMetres<0||z.runMetres>nightSprintDistance))return false
  if(z.swingSpeed!=null&&(!(z.attack>0)||z.swingSpeed<=0||z.swingSpeed>7.5))return false
  for(const k of flags)if(z[k]!=null&&typeof z[k]!=='boolean')return false
  for(const k in details)if(z[k]!=null&&(!record(z[k])||!Object.keys(z[k]).every(name=>details[k].has(name))))return false
  if(z.gear!=null&&!isWearable(z.gear)||z.group!=null&&!id(z.group)||z.support!=null&&!id(z.support)||
    z.metro!=null&&typeof z.metro!=='boolean'&&!id(z.metro))return false
  if(z.chasing!=null&&(!id(z.chasing)||!/^chase\/street\/[1-9]\d{0,14}$/.test(z.chasing)))return false
  if(z.missing!==undefined&&(!Number.isInteger(z.missing)||z.missing<0||z.missing>(z.hp>0?15:31)))return false
  const {notice,focus,resident,press,reaction,flight,vault,descent,ingress}=z
  if(focus&&(!point(focus.p)||!finite(focus.y)||!id(focus.id)||!finite(focus.at)||
    focus.interrupted!==undefined&&focus.interrupted!==true||
    !finite(focus.amount)||focus.amount<0||focus.amount>=1))return false
  if(z.paneSight!=null&&(!z.memory||z.see||z.decoy))return false
  if(z.doorClue&&(!point(z.doorClue.p)||!id(z.doorClue.id)||!z.memory||z.observedAt==null))return false
  if(notice&&(!finite(notice.bearing)||!sign(notice.side)||!finite(notice.duration)||notice.duration<=0||
     notice.duration>1||!finite(notice.age)||notice.age<-.24||notice.age>notice.duration+.72))return false
  if(resident&&(!id(resident.id)||!point(resident.out)))return false
  if(press&&![press.phase,press.drive,press.reach].every(finite))return false
  if(reaction&&(![reaction.at,reaction.pause,reaction.length,reaction.side,reaction.push].every(finite)||
    reaction.length<=0||!point(z.push)))return false
  if(+!!flight+!!vault+!!descent+!!ingress>1)return false
  // Stair saves before forked flights have no side. The lane selector
  // already defaults to the original left branch.
  if(flight&&(!id(flight.id)||!Number.isSafeInteger(flight.i)||flight.i<0||
    !sign(flight.sign)||flight.side!==undefined&&!sign(flight.side)))return false
  if(vault&&!validVault(vault,point,id))return false
  if(descent&&!validDescent(descent,point))return false
  if(ingress&&(!timed(ingress)||!id(ingress.id)||!id(ingress.room)||!point(ingress.start)||
    !point(ingress.outside)||!point(ingress.inside)||!point(ingress.out)||
    !finite(ingress.sill)||!finite(ingress.startY)||!finite(ingress.y)))return false
  return true
}
