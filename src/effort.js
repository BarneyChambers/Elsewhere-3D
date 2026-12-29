import {isPedal} from './cycles/catalogue.js'
import {phrase} from './message-format.js'

// These preferences and latches belong to a local input device. A host
// still receives ordinary movement, stamina, guard and dodge commands.
export const tapTimes=[192,350,600]
export const dodgeTimes=[245,400,600,0]
export const effortDefaults=Object.freeze({
  aimMode:0,guardMode:0,aimTiming:0,dodgeTiming:0,dodgeMode:0,shortcutMode:0,helmMode:0,dockMode:0,dockTiming:1,
  toggleForward:false,toggleSprint:false,toggleWalk:false,toggleBreath:false,toggleBrake:false,toggleRear:false
})
export function loadEffort(saved){
  const result={...effortDefaults}
  for(const key of Object.keys(result)){
    const v=saved?.[key]
    if(typeof result[key]==='boolean')result[key]=v===true
    else if(Number.isInteger(v)&&v>=0&&v<=(['aimMode','dodgeTiming','shortcutMode'].includes(key)?3:2))result[key]=v
  }
  return result
}

export function doubleDodge(taps,key,now,settings){
  const threshold=dodgeTimes[settings.dodgeTiming??0]
  if(!threshold||settings.toggleForward&&key==='KeyW')return false
  const previous=taps[key]
  if(previous!=null&&now-previous<threshold&&now-previous>47){
    delete taps[key]
    return true
  }
  taps[key]=now
  return false
}
const directions={
  KeyA:()=>phrase('dodge.statusLeft','Dodge left'),KeyD:()=>phrase('dodge.statusRight','Dodge right'),
  KeyW:()=>phrase('dodge.statusForward','Dodge forward'),KeyS:()=>phrase('dodge.statusBack','Dodge back')
}
const steps=Object.keys(directions)
function heldDirection(held){
  return steps.find(code=>held.has(code))
}
export function dodgeDirection(held,previous){
  return heldDirection(held)||(Object.hasOwn(directions,previous)?previous:'KeyS')
}
export function dodgeChoice(held,mode,previous){
  if(mode===2)return heldDirection(held)
  return dodgeDirection(held,mode===1&&previous)
}

// Choosing a direction never queues a dodge. Only the confirming key
// reaches this branch again with a direction. The game and host still
// decide whether the survivor can move now and what it costs.
export function requestDodge(app,event){
  const {game:g,keys,input,settings}=app
  const chosen=event.shortcut&&Object.hasOwn(directions,event.direction)&&event.direction
  const k=chosen||dodgeChoice(keys,settings.dodgeMode,input.effort.lastMove)
  if(!k){app.shortcuts.pickDodge(event.target);return}
  app.online?.command({cmd:'evade',k})
  if(!g.evade(k))g.message(g.stamina<18?'Recover stamina to dodge':'Cannot dodge now',1.2)
}

const modifiers=new Set(['KeyB','KeyE','KeyF','KeyG','KeyJ','KeyK','KeyO','KeyP','KeyR','KeyT','KeyV'])
const shiftKey=key=>key==='ShiftLeft'||key==='ShiftRight'
const aiming=g=>g.focus&&g.equip.gun
const names={forward:'Forward',sprint:'Sprint',slow:'Slow walk',steady:'Steady aim',brake:'Handbrake',rear:'Rear view'}
const helmCommands={forward:'ahead',slow:'harbour',brake:'boatBrake',rear:'boatRear'}
export function helmLabels(){
  return {
    ahead:phrase('helm.ahead','Ahead'),astern:phrase('helm.astern','Astern'),
    port:phrase('helm.port','Port'),starboard:phrase('helm.starboard','Starboard'),
    harbour:phrase('helm.harbour','Harbour speed'),boatBrake:phrase('helm.brake','Brake'),
    boatRear:phrase('helm.rear','Rear view')
  }
}
const allHelm=Object.freeze({toggleForward:true,toggleWalk:true,toggleBrake:true,toggleRear:true})
export function helmToggles(settings){
  return settings.helmMode===2?allHelm:settings.helmMode===1?settings:effortDefaults
}
const blocked=b=>b.waiting||b.grounded||b.hp<=0||b.fuel<=0

// Replacing the normal input frame on pause, loss of focus, or a new
// survivor also discards these toggles. Never carry an accelerator on foot
// or an auto-walk into a driver's seat.
export class Effort{
  constructor(){
    this.on=new Set()
  }
  sync(g){
    const context=g.pilot||g.helm&&g.helmSeat>0||g.trainTrip||g.flight||g.placement||g.passenger||g.glasses||g.dead||g.seat||g.board||
      g.driving&&g.vehicles[g.driving]?.tumble?null:g.helm||g.driving||'walk'
    if(!context||this.context!==context){
      this.on.clear()
      this.pending=null
      this.lastMove=null
      this.context=context
    }
    if(g.helm){
      // A blocked hull must never restart by itself after loading a
      // sector, pushing off a bank, repairing or refuelling.
      if(blocked(g.helm))this.on.delete('forward')
      return context
    }
    if(g.focus)this.on.delete('sprint')
    if(!aiming(g)||g.breathLock||g.reload||g.energy<=0)this.on.delete('steady')
    const ride=g.driving&&g.vehicles[g.driving]
    if(g.evading||g.vault||g.stagger>.18||g.interaction||ride&&(ride.hp<=0||ride.fuel<=0&&!isPedal(ride)))this.on.delete('forward')
    return context
  }
  toggle(name){
    if(!this.on.delete(name))this.on.add(name)
  }
  press(g,key,settings,shortcut=false){
    if(!this.sync(g))return
    if(g.helm){
      const mode=helmToggles(settings)
      if(key==='KeyS'||key==='Space'||key==='KeyE')this.on.delete('forward')
      if(key==='KeyW'||key==='KeyS')this.on.delete('brake')
      if(key==='KeyW'&&mode.toggleForward&&!blocked(g.helm))this.toggle('forward')
      if(key==='KeyZ'&&mode.toggleWalk)this.toggle('slow')
      if(key==='Space'&&mode.toggleBrake)this.toggle('brake')
      if(key==='KeyC'&&mode.toggleRear)this.toggle('rear')
      return
    }
    if(shiftKey(key)){
      this.pending=aiming(g)?'steady':'sprint'
      return
    }
    // A shortcut such as Shift + R must not switch sprint on as well.
    if(shortcut||modifiers.has(key))this.pending=null
    if(key==='KeyW'&&settings.toggleForward)this.toggle('forward')
    // Remember accepted movement commands, never a physical keycap or
    // the tap that releases an accelerator. A held direction always wins.
    if(settings.dodgeMode===1&&!g.driving&&Object.hasOwn(directions,key)&&
      (key!=='KeyW'||!settings.toggleForward||this.on.has('forward')))this.lastMove=key
    if(['KeyS','Space','KeyE','Backquote'].includes(key))this.on.delete('forward')
    if(key==='KeyZ'&&settings.toggleWalk){this.on.delete('sprint');this.toggle('slow')}
    if(g.driving){
      if(key==='KeyC'&&settings.toggleRear)this.toggle('rear')
      if(key==='Space'&&settings.toggleBrake)this.toggle('brake')
      if(key==='KeyW')this.on.delete('brake')
    }
  }
  release(g,key,settings){
    if(!shiftKey(key)||!this.sync(g))return
    const action=this.pending
    this.pending=null
    if(action==='sprint'&&settings.toggleSprint&&!g.focus&&(!g.driving||isPedal(g.vehicles[g.driving]))){
      this.on.delete('slow')
      this.toggle('sprint')
    }
    if(action==='steady'&&settings.toggleBreath&&aiming(g)&&!g.breathLock&&!g.reload&&!g.breathRecover)this.toggle('steady')
  }
  apply(g,input,settings,down){
    if(!this.sync(g))return
    const on=this.on
    if(g.helm){
      const mode=helmToggles(settings)
      if(input.pad?.used)on.clear()
      // Direct pressure can back a grounded boat off a bank. Never keep
      // applying it once released. Reverse and steering are always held.
      if(mode.toggleForward&&!blocked(g.helm))input.w=on.has('forward')
      if(mode.toggleWalk)input.slow=on.has('slow')
      if(mode.toggleBrake)input.jump=on.has('brake')
      if(mode.toggleRear)g.rearView=on.has('rear')||!!input.pad?.rear
      return
    }
    if(input.hit&&!g.equip.gun){on.delete('sprint');this.pending=null}
    if(input.pad?.gas||input.pad?.lock)on.delete('forward')
    if(settings.toggleForward)input.w=on.has('forward')
    if(settings.toggleWalk)input.slow=on.has('slow')
    if(on.has('sprint')||on.has('steady'))input.run=true
    if(g.driving){
      if(settings.toggleBrake)input.jump=on.has('brake')
      if(settings.toggleRear)g.rearView=on.has('rear')||!!input.pad?.rear
      if(down('Backquote'))input.w=input.s=true
    }
  }
  status(g){
    if(g.helm){
      if(this.context!==g.helm||g.helmSeat>0||!this.on.size)return ''
      const labels=helmLabels()
      return Array.from(this.on,id=>phrase('helm.active','{control} on',{control:labels[helmCommands[id]]})).join(' · ')
    }
    const labels=[]
    if(this.lastMove&&!g.driving&&!g.dead)labels.push(directions[this.lastMove]())
    for(const id of this.on){
      if(id==='steady'||id==='sprint'&&g.sprint)continue
      const label=g.driving&&id==='forward'?'Accelerator':g.driving&&id==='slow'?'Creep':names[id]
      labels.push(label+' on')
    }
    return labels.join(' · ')
  }
}
