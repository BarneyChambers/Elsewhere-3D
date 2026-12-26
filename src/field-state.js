import {guns,starterIds,weapons,loanSize} from './field-kit.js'
import {armory} from './armory.js'
import {bindAction,actionKeys} from './action-bar.js'
import {ordnance} from './ordnance.js'
import {clamp} from './geo.js'
import {updateBreath} from './field-motion.js'
import {tapTimes} from './effort.js'
import {impactNoise} from './impact-noise.js'
import {cancelInteraction,reachBusy} from './interaction.js'

// The pouch owns every unit, including the ones assigned to the
// quick slots. This keeps the existing weight, transfers, old saves and
// stack counts consistent without a second copy of any item.
// Keep the original six keys for older saves. Additional allocations live
// only as long as their matching item. The HUD and each shot stay independent
// of the size of the catalogue.
export function restoreLoads(g,saved,expanded=false){
  const defaults={}
  for(const id of starterIds)defaults[id]=guns[id].size
  for(const id in g.bag)if(Object.hasOwn(armory,id))defaults[id]=guns[id].size
  g.loaded={...defaults}
  reconcileLoads(g,saved===undefined?defaults:saved)
  // Migrating the playtest kit may assign spare units to new slots only.
  if(expanded&&saved)for(const id of starterIds){
    if(g.bag[id]&&!Object.hasOwn(saved,id))g.loaded[id]=Math.min(defaults[id],reserve(g))
  }
}
function allocation(g,id,available,previous){
  if(!g.bag[id])return 0
  const requested=previous?.[id]
  return Number.isSafeInteger(requested)?Math.max(0,Math.min(requested,guns[id].size,available)):0
}
export function reconcileLoads(g,previous=g.loaded){
  let available=g.bag.ammo||0
  const first=g.equip.gun
  if(Object.hasOwn(guns,first)){
    g.loaded[first]=allocation(g,first,available,previous)
    available-=g.loaded[first]
  }
  for(const id in g.loaded)if(id!==first){
    if(!g.bag[id]&&!starterIds.includes(id)){delete g.loaded[id];continue}
    g.loaded[id]=allocation(g,id,available,previous)
    available-=g.loaded[id]
  }
  return available
}
export function reserve(g){
  let remaining=g.bag.ammo||0
  for(const id in g.loaded)remaining-=g.loaded[id]
  return Math.max(0,remaining)
}
export function alternateGun(g){
  for(const id in g.loaded)if(id!==g.equip.gun&&g.loaded[id]>0&&g.bag[id])return id
}

// Only a playtest survivor may borrow equipment. Swap the previous loan
// before allocating spare ammo. Owned copies stay in the bag and keep their
// key. A throwable selected in the armoury goes on G without firing.
const throwKey=actionKeys.indexOf('KeyG')
export function returnLoan(g,next=null){
  const id=g.loan
  if(!id||!g.give(id,-g.loanCount))return false
  delete g.loan
  delete g.loanCount
  if(g.bag[id])return true
  const slot=g.actionBar.indexOf(id)
  if(slot>=0){
    const restore=slot===throwKey&&Object.hasOwn(ordnance,id)
    const replacement=restore?(g.bag.grenade?'grenade':null):next
    g.actionBar[slot]=g.actionBar.includes(replacement)?null:replacement
  }
  return true
}
export function selectGun(g,id){
  if(typeof id!=='string'||(!Object.hasOwn(weapons,id)&&!Object.hasOwn(guns,id))||
     g.dead||g.health<=0||g.driving||g.board||g.flight||g.pilot||g.helm||g.trainTrip||g.swimming||g.vault||g.effects?.toss)return false
  const throwing=Object.hasOwn(ordnance,id)
  if(!g.bag[id]){
    if(!g.testKit||!Object.hasOwn(weapons,id))return false
    if(g.loan&&!returnLoan(g,throwing?null:id))return false
    g.loan=id
    g.loanCount=g.bag[id]=loanSize(id)
    if(guns[id])g.loaded[id]=Math.min(guns[id].size,reserve(g))
  }
  if(throwing){
    if(!bindAction(g,throwKey,id))return false
    g.message('Slot 13 · '+ordnance[id].name)
    return true
  }
  return g.equip.gun===id||g.equip.blade===id||g.use(id)
}

export const heldProp=g=>!!g.equip.gun&&!g.dead&&!g.flight&&!g.driving&&!g.board&&!g.swimming&&!g.vault&&!g.seat&&!g.evading&&!g.attack&&!g.effects?.toss
const readyWithHands=(g,busy)=>heldProp(g)&&!!g.bag[g.equip.gun]&&!g.air&&g.stagger<=0&&!(busy>g.time)
export const fieldReady=g=>!g.interaction&&readyWithHands(g,g.handBusy)
// Only a successful spend or reload may interrupt a reach. Aiming and
// ordinary readiness checks still wait for both hands to become free.
export function fieldInterruptible(g){
  const f=g.interaction
  if(f&&(!f.markers||g.gesture&&g.gesture!==f.gesture))return false
  return readyWithHands(g,reachBusy(g))
}
export const holdThreshold=tapTimes[0]

function focus(g,on,first=false){
  if(!!g.focus!==on&&g.equip.gun)g.sound(on?'aimIn':'aimOut')
  if(!on){releaseFocus(g);return}
  g.focus=on
  g.firstPerson=on&&first
}
export function releaseFocus(g){
  g.focus=g.firstPerson=false
  g.aimPress=g.guardPress=null
  g.holdingBreath=false
  g.breathAmount=0
}
export function cancelField(g){
  releaseFocus(g)
  g.reload=g.shotFX=null
  g.emptyUntil=0;g.dryAt=-1
}
export function toggleAim(g,first){
  if(!fieldReady(g))return
  g.aimPress=null
  focus(g,!g.focus||!!g.firstPerson!==first,first)
}
// Start moving to the shoulder as soon as the button goes down. A short
// release carries on to the eye. Resolve taps on release so an overloaded
// render frame can never convert a long hold into a toggle.
export function pressFocus(g,source,now,settings={}){
  if(g.flight||g.dead||g.seat||g.driving||g.board||g.aimPress)return
  if(!g.equip.gun){
    const hold=settings.guardMode===2||!settings.guardMode&&source==='mouse'
    if(g.guardPress&&hold)return
    g.guardPress=hold?source:null
    g.focus=hold||!g.focus
    return
  }
  if(!fieldReady(g))return
  if(settings.aimMode===1||settings.aimMode===2){toggleAim(g,settings.aimMode===2);return}
  const hold=settings.aimMode===3,first=!!g.firstPerson&&!hold
  g.aimPress={source,since:now,id:g.equip.gun,first,hold,threshold:tapTimes[settings.aimTiming]??holdThreshold}
  focus(g,true,first)
}
export function holdFocus(g,now){
  const press=g.aimPress
  if(press?.first&&now-press.since>=press.threshold)g.firstPerson=false
}
export function liftFocus(g,source,now){
  const press=g.aimPress
  if(!press){
    if(g.guardPress===source&&!g.equip.gun){g.guardPress=null;g.focus=false}
    return
  }
  if(press.source!==source)return
  g.aimPress=null
  const toggle=!press.hold&&!press.first&&now-press.since<press.threshold&&fieldReady(g)&&g.equip.gun===press.id
  focus(g,toggle,toggle)
}
function empty(g,text){
  if(g.emptyUntil>g.time)return
  g.emptyUntil=g.time+.59;g.dryAt=g.time
  g.sound('empty');g.message(text,1.45)
}
function noReserve(g){
  const alternate=alternateGun(g)
  return !alternate?'Out of ammo':'No spare ammo · Switch to '+guns[alternate].name
}
export function reloadField(g){
  const id=g.equip.gun,style=guns[id],reach=g.interaction
  // A legal reload can take over a reaching hand, never another gesture.
  // Validate the weapon and reserve before releasing any commitment.
  if(!style||g.reload||!fieldInterruptible(g))return false
  const available=reconcileLoads(g)
  if(g.loaded[id]===style.size){g.message('Already full',1.3);return false}
  if(!available){empty(g,noReserve(g));return false}
  if(reach)cancelInteraction(g)
  g.reload={id,elapsed:0,length:style.reload,progress:0}
  g.holdingBreath=false
  g.breathAmount=0
  g.sound('reload')
  g.emptyUntil=0
  return true
}
export function updateField(g,dt,input){
  if(g.gesture&&g.gesture!==g.lastHandGesture){
    g.lastHandGesture=g.gesture
    g.handBusy=g.time+g.gesture.length
  }
  const ready=fieldReady(g)
  updateBreath(g,dt,input.run,ready&&g.focus&&!g.reload&&!input.jump)
  if(!g.equip.gun&&!g.reload&&!g.firstPerson&&!g.aimPress)return
  if(!ready||!g.focus&&(g.aimPress||g.firstPerson)){
    cancelField(g)
    return
  }
  const r=g.reload
  if(!r)return
  if(r.id!==g.equip.gun){cancelField(g);return}
  const running=!g.focus&&input.run&&(input.a||input.w||input.s||input.d)
  if(input.jump||running||input.tap&&g.loaded[r.id]){
    g.reload=null
    return
  }
  const before=r.progress
  r.elapsed+=dt
  r.progress=clamp(r.elapsed/r.length)
  if(before<.54&&r.progress>=.54){
    g.sound('refill')
    impactNoise(g,g.p,g.y,4)
  }
  if(r.progress>=1){
    g.reload=null
    const n=Math.min(guns[r.id].size-g.loaded[r.id],reserve(g))
    if(n>0){
      g.loaded[r.id]+=n
      g.sound('reloadDone')
    }else empty(g,noReserve(g))
  }
}
export function spendField(g){
  const id=g.equip.gun
  if(!fieldInterruptible(g)||g.reload||g.cooldown>0)return false
  const available=reconcileLoads(g)
  if(!g.bag.ammo){
    if(g.interaction)return false
    cancelField(g)
    empty(g,'Out of ammo · returning to hands')
    delete g.equip.gun
    return false
  }
  if(!g.loaded[id]){
    empty(g,available?'Empty · Reload to refill':noReserve(g))
    return false
  }
  g.loaded[id]--
  if(!g.give('ammo',-1)){g.loaded[id]++;return false}
  if(g.interaction)cancelInteraction(g)
  g.emptyUntil=0
  return true
}
