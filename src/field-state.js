import {guns,gunIds} from './field-kit.js'
import {binding} from './action-bar.js'
import {clamp} from './geo.js'

// The pouch owns every unit, including the ones assigned to the
// quick slots. This keeps the existing weight, transfers, old saves and
// stack counts consistent without a second copy of any item.
export function restoreLoads(g,saved,expanded=false){
  g.loaded={}
  const defaults=Object.fromEntries(gunIds.map(id=>[id,guns[id].size]))
  reconcileLoads(g,saved===undefined?defaults:saved)
  // Migrating the playtest kit may assign spare units to new slots only.
  // Prior allocations and the inventory total belong to the existing save.
  if(expanded&&saved)for(const id of gunIds){
    if(g.bag[id]&&!Object.hasOwn(saved,id))g.loaded[id]=Math.min(defaults[id],reserve(g))
  }
}
function allocation(g,id,available,previous){
  if(!g.bag[id])return 0
  const capacity=guns[id].size
  const requested=previous?.[id]
  return Number.isSafeInteger(requested)?Math.max(0,Math.min(requested,capacity,available)):0
}
export function reconcileLoads(g,previous=g.loaded){
  let available=g.bag.ammo||0
  const first=g.equip.gun
  if(gunIds.includes(first)){
    g.loaded[first]=allocation(g,first,available,previous)
    available-=g.loaded[first]
  }
  for(const id of gunIds)if(id!==first){
    g.loaded[id]=allocation(g,id,available,previous)
    available-=g.loaded[id]
  }
  return available
}
export const reserve=g=>Math.max(0,(g.bag.ammo||0)-gunIds.reduce((sum,id)=>sum+(g.loaded?.[id]||0),0))
export const heldProp=g=>!!g.equip.gun&&!g.dead&&!g.flight&&!g.driving&&!g.board&&!g.swimming&&!g.vault&&!g.seat&&!g.evading&&!g.attack&&!g.effects?.toss
export const fieldReady=g=>heldProp(g)&&!!g.bag[g.equip.gun]&&!g.interaction&&!g.air&&g.stagger<=0&&!(g.handBusy>g.time)
export const holdThreshold=192

function focus(g,on,first=false){
  if(!!g.focus!==on&&g.equip.gun)g.sound(on?'aimIn':'aimOut')
  g.focus=on
  g.firstPerson=on&&first
}
export function releaseFocus(g){
  g.focus=g.firstPerson=false
  g.aimPress=null
}
export function cancelField(g){
  releaseFocus(g)
  g.reload=g.shotFX=null
  g.emptyUntil=0;g.dryAt=-1
}
// Start moving to the shoulder as soon as the button goes down. A short
// release carries on to the eye. Resolve taps on release so an overloaded
// render frame can never convert a long hold into a toggle.
export function pressFocus(g,source,now){
  if(g.flight||g.dead||g.seat||g.driving||g.board||g.aimPress)return
  if(!g.equip.gun){
    g.focus=source==='mouse'||!g.focus
    return
  }
  if(!fieldReady(g))return
  g.aimPress={source,since:now,id:g.equip.gun,first:!!g.firstPerson}
  focus(g,true,!!g.firstPerson)
}
export function holdFocus(g,now){
  const press=g.aimPress
  if(press?.first&&now-press.since>=holdThreshold)g.firstPerson=false
}
export function liftFocus(g,source,now){
  const press=g.aimPress
  if(!press){
    if(source==='mouse'&&!g.equip.gun)g.focus=false
    return
  }
  if(press.source!==source)return
  g.aimPress=null
  const toggle=!press.first&&now-press.since<holdThreshold&&fieldReady(g)&&g.equip.gun===press.id
  focus(g,toggle,toggle)
}
function empty(g,text){
  if(g.emptyUntil>g.time)return
  g.emptyUntil=g.time+.59;g.dryAt=g.time
  g.sound('empty');g.message(text,1.45)
}
function noReserve(g){
  const alternate=gunIds.find(id=>id!==g.equip.gun&&g.loaded[id]>0)
  return !alternate?'Out of ammo':'No spare ammo · switch with '+(binding(g,alternate)||'Tab')
}
export function reloadField(g){
  const id=g.equip.gun,style=guns[id]
  if(!style||g.reload||!fieldReady(g))return false
  const available=reconcileLoads(g)
  if(g.loaded[id]===style.size){g.message('Already full',1.3);return false}
  if(!available){empty(g,noReserve(g));return false}
  g.reload={id,elapsed:0,length:style.reload,progress:0}
  g.sound('reload')
  g.emptyUntil=0
  return true
}
export function updateField(g,dt,input){
  if(g.gesture&&g.gesture!==g.lastHandGesture){
    g.lastHandGesture=g.gesture
    g.handBusy=g.time+g.gesture.length
  }
  if(!g.equip.gun&&!g.reload&&!g.firstPerson&&!g.aimPress)return
  if(!fieldReady(g)||!g.focus&&(g.aimPress||g.firstPerson)){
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
  if(before<.54&&r.progress>=.54)g.sound('refill')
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
  if(!fieldReady(g)||g.reload||g.cooldown>0)return false
  const available=reconcileLoads(g)
  if(!g.bag.ammo){
    cancelField(g)
    empty(g,'Out of ammo · returning to hands')
    delete g.equip.gun
    return false
  }
  if(!g.loaded[id]){
    empty(g,available?'Empty · R to reload':noReserve(g))
    return false
  }
  g.loaded[id]--
  if(!g.give('ammo',-1)){g.loaded[id]++;return false}
  g.emptyUntil=0
  return true
}
