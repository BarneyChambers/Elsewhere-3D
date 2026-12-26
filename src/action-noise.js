import {clamp} from './geo.js'
import {crouchNoise} from './skills.js'
import {issued} from './wardrobe/ratings.js'
import {streetCover} from './weather-cover.js'
import {deckHeight} from './weather-walks.js'

// The mix, prints and hearing share the surface. The renderer checks the
// planted boot, while the simulation checks the actor once per stride.
// These factors scale open-air reach in metres, not the mixer gain.
const carry={grass:.84,snow:.74,pave:1,floor:1.06,wet:1.1,roof:1.12}
export function footSurface(g,p=g.p,tread,actor=g){
  if(actor.support)return {type:'roof',material:'roof'}
  const space=g.space,y=actor.y
  if(space?.metro?.(actor.p,y))return {type:'step',material:'pave',metro:true,covered:true}
  const room=actor===g?g.room:space?.room?.(p,y)
  if(room||tread==='floor'){
    const tile=room?.store||room?.hall==='gallery'
    return {type:'floor',material:tile?'pave':'floor',covered:true}
  }
  const road=tread?null:space?.road?.(p)
  const source=actor===g?g:{space,p,y}
  const deck=space&&deckHeight(source,p)
  const pavement=tread==='step'||deck!==undefined||road&&road.d<6.2
  const wet=g.packSnow>.32||g.wet>.61
  const covered=(wet||g.rain>.5)&&!!streetCover(source,p,y)
  const type=wet&&covered?'step':g.packSnow>(pavement?.78:.32)?'snow':pavement?(g.wet>.61?'splash':'step'):'grass'
  const material=type==='splash'?'wet':type==='step'?'pave':type
  return {type,material,covered,road,deck}
}

export function strideNoise(g,slow=false){
  if(g.speed<.15)return 0
  const quiet=slow&&!g.sprint&&g.speed<(g.crouch?.86:1.66)
  const radius=g.crouch?(g.sprint?7:quiet?1.88:2.7):g.sprint?25:quiet?5.4:10
  const sole=issued[g.equip?.feet]?.audibility??1
  return radius*sole*(g.crouch?crouchNoise(g.skill('stealth')):1)
}

export function stepReach(radius,surface){
  return Math.min(28,radius*carry[surface.material])
}

// The first few centimetres can be a weight transfer with no heel
// strike. Wait for actual travel before advertising a full running step.
// A released tap gets one light scuff. Coasting out of it cannot turn
// into a louder step and repeated taps still accumulate real travel.
export function walkingNoise(g,slow,pressed){
  const t=g.groundTravel
  if(!t.last){t.start=t.transfer=undefined;return 0}
  t.start??=t.distance-t.last
  const length=t.distance-t.start
  if(pressed)t.transfer=length<(g.crouch?.06:.15)?strideNoise(g,slow):undefined
  if(t.transfer===undefined)return strideNoise(g,slow)
  if(!pressed&&t.transfer>0){
    const s=g.horde.sounds
    if(length>.002&&g.time>=s.nextStep){
      const surface=footSurface(g)
      const radius=stepReach(Math.min(t.transfer,1.5+length*21),surface)
      s.contact(g,g.p,g.y,radius,.22,null,surface.covered)
      g.sound(surface.type,g.p,Math.min(.46,.12+radius*.067),g.y)
    }
    t.transfer=0
  }
  return 0
}

// A push, a catch on the lip and a landing are distinct contacts. Keep
// them in the local movement slot, leaving the report budget for gunfire,
// alarms and remote impacts. Do not stack a walking stride on touchdown.
export function footImpact(g,radius){
  const surface=footSurface(g)
  const sole=issued[g.equip?.feet]?.audibility??1
  const reach=stepReach(radius*(.5+.5*sole),surface)
  g.horde?.sounds?.contact(g,g.p,g.y,reach,.23,null,surface.covered)
}

export function splash(g,y,radius,cue='splash'){
  g.sound(cue,g.p,clamp(radius/13,.51,1.36),y)
  g.horde?.sounds?.contact(g,g.p,y,radius,.23)
}

// A follower uses their own measured travel, floor and position. Match
// the leader's care while creeping, even when catching up around a turn.
// Keep a single ally slot and leave space for urgent reports. An animation
// preview or a pose drawn twice cannot produce another sound for the AI.
export function companionStep(g,a,landing=false){
  const s=g.horde?.sounds,water=a.immersion>.28
  if(!s||g.serverReplica)return
  if(!landing&&(a.speed<.15||!water&&!a.groundTravel?.last||g.time<s.nextAlly))return
  const low=a.follow&&g.crouch,fast=low?g.sprint:a.speed>4
  const surface=water?null:footSurface(g,a.p,null,a)
  const reach=landing?14:low?(fast?5.8:Math.min(g.volume||1.72,2.3)):fast?18:a.speed>1.66?8:4
  const radius=water?10:stepReach(reach,surface),y=a.y+(water?a.immersion*.89:0)
  if(water||landing)g.sound(water?'swim':surface.type,a.p,landing?.58:.38,y)
  s.nextAlly=g.time+(water?.62:fast?.31:.48)
  if(g.coopWorld?.following)return
  s.otherStep(g,a.p,y,radius,null,surface?.covered,true)
}
