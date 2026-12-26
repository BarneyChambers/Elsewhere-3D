import {groundStep} from './ground-motion.js'
import {strideNoise} from './action-noise.js'
import {inPassage,nearbyDoors,passageObstructed,pocketPull} from './pocket-doors.js'
import {finishCare} from './livestock.js'
import {inWell} from './stairs.js'
import {add,sub,clamp,clip,dist,dist2,dot,facing,right,normal,unit,heading,turn,lerp} from './geo.js'

const ease=x=>clamp(x)**2*(3-2*clamp(x))
export const doorSwing=1.54,doorHeight=2.36
export const slideTime=.568
export function doorHandle(f,openness=0,side=1){
  if(f.pocket)return pocketPull(f,openness,side)
  // The handle on both faces of the leaf is 199 mm from its free end.
  const a=doorSwing*openness,x=(f.w-.199)*Math.cos(a)+side*.115*Math.sin(a)
  const z=side*.115*Math.cos(a)-(f.w-.199)*Math.sin(a)
  return {p:add(add(f.a||add(f.p,f.u,-f.w/2),f.u,x),f.out,z),y:f.y+1.141}
}
export function openAmount(g,f){
  return doorPhase(g,f.id,g.space.open.has(f.id))
}
export function doorPhase(g,id,open){
  const m=g.doorTimers[id],state=open?1:0
  if(!m||state!==m.to||g.time>=m.until)return state
  const t=1-(m.until-g.time)/m.length
  return m.from+(m.to-m.from)*ease(t)
}
function rollerBlocked(g,f){
  const local=p=>{
    const d=sub(p,f.p)
    return [dot(d,f.u),dot(d,f.out)]
  }
  const [x,z]=local(g.p),half=f.w*.5
  if(Math.abs((f.y??g.y)-g.y)<1.62&&Math.abs(x)<half+.34&&Math.abs(z)<.471){g.message('Step clear of the shutter');return true}
  const box=[-half-.14,-.19,half+.14,.19]
  if(g.space.each(f.p,half+.5,s=>(g.space.decks.has(s.entity)||s.coach)&&clip(local(s.a),local(s.b),box))){
    g.message('Move the vehicle clear of the shutter')
    return true
  }
  return false
}

function obstructed(g,f){
  if(f.roller&&rollerBlocked(g,f))return true
  if(!f.roller&&!f.pocket&&Math.abs((f.y??g.y)-g.y)<1.62&&dist(g.p,f.p)<.81){g.message('Step clear of the door');return true}
  if(passageObstructed(g,f)){g.message('Wait for the doorway to clear');return true}
  return false
}

export function useDoor(g,f,squad,operator=g){
  const before=openAmount(g,f)
  const open=g.space.open.has(f.id)
  if(g.space.blocked.has(f.id))return false
  if(open){
    if(obstructed(g,f))return false
    g.space.open.delete(f.id)
  }else g.space.open.add(f.id)
  const quiet=!squad&&!f.roller&&operator.crouch&&!(operator.speed>1.5)
  const rush=!squad&&!f.roller&&operator.speed>2.4
  const length=f.roller?1.186:f.pocket?slideTime:squad?.32:!quiet&&operator.speed>1?.185:.409
  g.doorTimers[f.id]={from:before,to:open?0:1,until:g.time+length,length}
  if(f.pocket){
    if(open)g.closingPanels.set(f.id,f)
    else g.closingPanels.delete(f.id)
  }
  g.sound(open?'doorShut':'door',f.p,quiet?.56:rush?1.26:1,f.y);g.navVersion++
  const cue=g.horde?.hear(f.p,f.roller?24:quiet?7:rush?18:12,.74,false,f.y,squad)
  if(cue?.p)cue.door=f.id
  g.raids?.doorChanged?.(f,!open,squad)
  g.coopWorld?.door(f.id,!open)
  return true
}

// A second actor can enter after hand contact. Reverse at the last
// collision-tested position before the next tick advances the leaf.
export function guardPassages(g){
  for(const [id,f] of g.closingPanels){
    const motion=g.doorTimers[id]
    if(!motion||motion.to||motion.until<=g.time||g.space.open.has(id))g.closingPanels.delete(id)
    else if(passageObstructed(g,f))useDoor(g,f)
  }
}
// Fractions of the authored clips. The state change, container sound and
// hand share one contact marker. Hold through a missed 50 ms display frame.
export const reachMarkers={
  Fixing_Kneeling:{length:1.18,approach:.068,contact:.345,hold:.462,release:.66},
  Chest_Open:{length:.91,approach:.076,contact:.511,hold:.638,release:.815},
  PickUp_Table:{length:.746,approach:.047,contact:.322,hold:.464,release:.654},
  Interact:{length:.656,approach:.044,contact:.322,hold:.466,release:.651}
}
// Only a pending reach can release its own hand clock. A separate item
// gesture, including one playing before the reach began, keeps its cost.
export function reachBusy(g){
  const f=g.interaction
  return f?.gesture&&g.gesture===f.gesture&&g.lastHandGesture===f.gesture?f.previousBusy:g.handBusy
}
export function cancelInteraction(g){
  const f=g.interaction
  if(!f)return
  if(f.gesture&&g.gesture===f.gesture){
    g.handBusy=reachBusy(g)
    g.gesture=null
  }
  g.interaction=null
  g.speed=g.volume=0
}
function changed(g){
  cancelInteraction(g)
  g.message('Target changed · Choose again',1.8)
  g.updateContext()
  return false
}
function contact(g,f){
  const {obj}=f
  if(f.door){
    const handle=doorHandle(obj,openAmount(g,obj),f.side)
    if(Math.abs(g.y-obj.y)>1.58||!nearbyDoors(g.space,g,5.6).includes(obj))return
    if(g.space.cast(g.p,g.y+1.33,handle.p,handle.y,.012,obj.pocket?obj.id:obj)>.995)return obj
    return
  }
  if(obj.feedTarget){
    const a=obj.feedTarget
    if(Math.abs(g.y-a.y)<1.2&&g.space.cast(g.p,g.y+1.2,a.p,obj.y,.012,a.id)>.985)return obj
    return
  }
  return g.searchAtContact(f)
}
function finish(g,f){
  if(f.done)return
  // Instant actions were checked at key-down. A delayed action must
  // still reach the original source, even after a panel or peer moved.
  if(f.from){
    const live=contact(g,f)
    if(!live)return changed(g)
    f.obj=live
  }
  f.done=true
  if(f.door)useDoor(g,f.obj,null,f.operator)
  else if(f.obj.feedTarget)finishCare(g,f.obj.feedTarget,f.obj.care)
  else{
    g.openLoot(f.obj)
    if(!f.obj.pickup){
      g.lastSearch={id:f.obj.id,p:g.p.slice(),yaw:g.camYaw,pitch:g.pitch}
      g.updateContext()
    }
  }
}
function handleSide(g,f,open){
  const p=sub(g.p,open?f.a:f.p)
  return dot(p,open?f.u:f.out)<0?-1:1
}
function findApproach(g,obj,door,side,wasOpen,contact,clip){
  const space=g.space
  const inward=door?heading((wasOpen?obj.u:obj.out).map(x=>-side*x)):heading(unit(sub(contact.p,g.p)))
  const reach=g.outfit==='female-mechanic'?.422:.496
  const short=g.outfit==='female-mechanic'
  const distance=clip==='Fixing_Kneeling'?(short?.456:.535):clip==='PickUp_Table'?.62:
    clip==='Chest_Open'?(short?.498:.584):reach
  const shift=clip==='PickUp_Table'?.058:.188
  let spot,score=Infinity
  for(const angle of [0,.28,-.28,.61,-.61,.88,-.88,1.03,-1.03,1.18,-1.18,1.36,-1.36,2,-2,Math.PI]){
    if(door&&(wasOpen&&Math.abs(angle)>.75||Math.abs(angle)>1.2))continue
    const yaw=inward+angle
    const pos=add(add(contact.p,facing(yaw),-distance),right(yaw),shift)
    if(dist2(g.p,pos)>2.67**2)continue
    const point=space.move(g.p,sub(pos,g.p),g.y,.337)
    // Reaching for a parked panel must not walk the actor into the path
    // of the leaf and cancel their own close at the contact marker.
    if(door&&obj.pocket&&inPassage(obj,point,g.y))continue
    const error=dist(point,pos)
    if(error>(door?.16:.94)||space.water(point)||!space.get(point))continue
    const y=space.ground(point,g.y)
    if(Math.abs(y-g.y)>.45||space.cast(g.p,g.y+.49,point,y+.49,.269)<.993)continue
    if(!door&&g.room?.id!==space.room(point,y)?.id)continue
    const travel=dist(g.p,point),outside=Math.abs(dot(sub(point,obj.p),obj.u||[1,0]))
    // Leave space between the survivor and the jamb so W crosses the
    // threshold after the latch motion, including on wide shop entrances.
    const clearance=door&&!wasOpen?Math.max(0,outside-obj.w/2+.464)*7.68:0
    const cost=travel+Math.abs(angle)*.75+error*1.41+clearance
    if(cost<score){score=cost;spot={point,yaw,distance,travel}}
  }
  return spot
}
export function startInteraction(g,obj,door,label){
  if(g.interaction||g.driving||g.vault||g.evading)return
  const wasOpen=door&&g.space.open.has(obj.id)
  if(door&&obj.roller){
    if(useDoor(g,obj)&&!g.swimming&&!g.attack)g.gesture={name:'Interact',length:.656}
    return
  }
  if(wasOpen&&obstructed(g,obj))return
  const height=obj.y-g.y
  const name=door?'Interact':height<.43?'Fixing_Kneeling':height<.79?'Chest_Open':height<1.16?'PickUp_Table':'Interact'
  const markers=reachMarkers[name]
  const f={obj,door,name,markers,length:markers.length,wasOpen,time:0,contactAt:markers.contact}
  // The reaching pose stands up to turn the handle. Keep the way the
  // survivor approached it, even if a later pose has already straightened.
  if(door)f.operator={crouch:g.crouch,speed:g.speed}
  const length=f.length
  // Don't pull the survivor off a stair tread to line up the latch animation.
  const onSteps=door&&g.room?.stairs&&inWell(g.room.stairs,g.p,.3)
  if(onSteps||g.air||g.swimming||g.stagger||g.speed>1.2||g.attack||g.horde.nearest<2.16||door&&!obj.a){
    finish(g,f)
    if(door&&!g.swimming&&!g.attack)g.gesture={name,length}
    return
  }
  const side=door?handleSide(g,obj,wasOpen&&!obj.pocket):1
  const target=door?doorHandle(obj,wasOpen?1:0,side):{p:obj.p,y:Math.max(obj.y,g.y+.328)}
  // Approach the nearest part of the display case. A point along the
  // centre ray can leave the palm in mid-air beside a long counter.
  const lid=obj.counter&&g.room&&obj.room===g.room.id&&g.room.fittings?.find(f=>f.counter&&f.type==='displayCase')
  if(lid){
    const v=normal(lid.u),q=sub(g.p,lid.p),inset=.025
    const x=clamp(dot(q,lid.u),inset-lid.w/2,lid.w/2-inset)
    const z=clamp(dot(q,v),inset-lid.d/2,lid.d/2-inset)
    target.p=add(add(lid.p,lid.u,x),v,z)
  }
  const spot=findApproach(g,obj,door,side,wasOpen&&!obj.pocket,target,name)
  if(!spot){
    finish(g,f)
    if(door)g.gesture={name,length}
    return
  }
  if(!door&&!lid){
    // Bring the selected point onto the near edge of a counter or wide bin.
    const arm=add(spot.point,right(spot.yaw),-.165)
    const delta=sub(target.p,arm),d=dist(arm,target.p)
    if(d>spot.distance)target.p=add(arm,unit(delta),spot.distance)
  }
  const step=spot.travel>.18?heading(sub(spot.point,g.p)):spot.yaw
  const duration=Math.max(.03,spot.travel/2.13,Math.abs(turn(g.yaw,spot.yaw))*.112)
  if(!door&&!obj.feedTarget)Object.assign(f,{label,id:obj.id,source:obj.p.slice(),height:obj.y??g.space.height(obj.p),
    drop:g.drops.includes(obj),known:Object.hasOwn(g.cache,obj.id)})
  g.interaction=Object.assign(f,{from:g.p.slice(),to:spot.point,duration,step,startYaw:g.yaw,yaw:spot.yaw,
    progress:0,weight:0,side,target,position:g.p.slice(),floor:g.y})
  g.velocity=[0,0];g.sprint=g.focus=g.crouch=false
  g.gesture=null
  g.vaultHint=false
}
export function interactionStep(g,input,dt){
  const f=g.interaction
  if(!f)return false
  const moving=input.w||input.s||input.a||input.d
  // A confirmed hotbar action, such as taking a drink, has already
  // committed. Keep its new gesture and let go of the unfinished reach.
  const occupied=g.gesture&&g.gesture!==f.gesture
  const danger=g.stagger>0||input.jump||g.dead||g.evading||g.air||g.swimming||occupied
  const displaced=dist2(g.p,f.position)>.14**2||Math.abs(g.y-f.floor)>.19
  // The request was Open or Close, never Toggle. Respect a peer, crew
  // member or infected that moved the leaf while the hand was travelling.
  if(f.door&&!f.done&&(g.space.open.has(f.obj.id)!==f.wasOpen||g.space.blocked.has(f.obj.id)))return changed(g)
  if(moving||danger||displaced){
    // Walking through a closed door remains quick. Retreating, moving
    // sideways or dodging must not operate it or make a latch sound.
    if(!danger&&!displaced&&!input.hit&&!input.tap&&!f.done&&f.door&&!f.wasOpen&&input.w&&!input.s&&
      dot(facing(g.camYaw),unit(sub(f.obj.p,g.p)))>.24)finish(g,f)
    cancelInteraction(g)
    return false
  }
  f.time+=dt
  if(!f.gesture){
    // Test the very last stride too. A new obstacle must never be
    // crossed by snapping to a previously planned approach point.
    const t=Math.min(1,f.time/f.duration)
    const q=lerp(f.from,f.to,t)
    const next=g.space.move(g.p,sub(q,g.p),g.y,.33)
    const y=g.space.ground(next,g.y)
    if(dist2(next,q)>.01||Math.abs(y-g.y)>.45||!g.space.get(next)||g.space.water(next,y)){
      cancelInteraction(g)
      return false
    }
    groundStep(g,g.p,next,sub(q,g.p))
    g.speed=dist(g.p,next)/dt;g.p=next;g.y=f.floor=y
    f.position[0]=next[0];f.position[1]=next[1]
    if(t<1){
      g.volume=strideNoise(g,true)
      const step=f.startYaw+turn(f.startYaw,f.step)*ease(t*2.7)
      g.yaw=step+turn(step,f.yaw)*ease((t-.41)/.59)
      return true
    }
    g.yaw=f.yaw;g.speed=0;g.volume=0
    f.previousBusy=g.handBusy??0
    f.gesture=g.gesture={name:f.name,length:f.length,reach:true}
  }
  const t=f.progress=clamp((f.time-f.duration)/f.length)
  if(t>=f.contactAt&&!f.done&&finish(g,f)===false)return false
  const {approach,contact,hold,release}=f.markers
  f.weight=ease((t-approach)/(contact-approach-.016))*ease((release-t)/(release-hold))
  if(f.door){
    const edge=openAmount(g,f.obj)
    f.target=doorHandle(f.obj,edge,f.side)
    f.weight*=1-ease(Math.abs(edge-(f.wasOpen?1:0))/.19)
  }
  if(t>=1)cancelInteraction(g)
  return true
}

