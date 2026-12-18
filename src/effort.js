import {isPedal} from './cycles/catalogue.js'

// These preferences and latches belong to a local input device. A host
// still receives ordinary movement, stamina, guard and dodge commands.
export const tapTimes=[192,350,600]
export const dodgeTimes=[245,400,600,0]
export const effortDefaults=Object.freeze({
  aimMode:0,guardMode:0,aimTiming:0,dodgeTiming:0,
  toggleForward:false,toggleSprint:false,toggleWalk:false,toggleBreath:false,toggleBrake:false,toggleRear:false
})
export function loadEffort(saved){
  const result={...effortDefaults}
  for(const key of Object.keys(result)){
    const v=saved?.[key]
    if(typeof result[key]==='boolean')result[key]=v===true
    else if(Number.isInteger(v)&&v>=0&&v<=(key==='aimMode'||key==='dodgeTiming'?3:2))result[key]=v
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
export function dodgeDirection(held){
  return ['KeyA','KeyD','KeyW'].find(code=>held.has(code))||'KeyS'
}

const modifiers=new Set(['KeyB','KeyE','KeyF','KeyG','KeyJ','KeyK','KeyO','KeyP','KeyR','KeyT','KeyV'])
const shiftKey=key=>key==='ShiftLeft'||key==='ShiftRight'
const aiming=g=>g.focus&&g.equip.gun
const names={forward:'Forward',sprint:'Sprint',slow:'Slow walk',steady:'Steady aim',brake:'Handbrake',rear:'Rear view'}

// Replacing the normal input frame on pause, loss of focus, or a new
// survivor also discards these toggles. Never carry an accelerator on foot
// or an auto-walk into a driver's seat.
export class Effort{
  constructor(){
    this.on=new Set()
  }
  sync(g){
    const context=g.pilot||g.helm||g.trainTrip||g.flight||g.placement||g.passenger||g.glasses||g.dead||g.seat||g.board||
      g.driving&&g.vehicles[g.driving]?.tumble?null:g.driving||'walk'
    if(!context||this.context!==context){
      this.on.clear()
      this.pending=null
      this.context=context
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
    if(shiftKey(key)){
      this.pending=aiming(g)?'steady':'sprint'
      return
    }
    // A shortcut such as Shift + R must not switch sprint on as well.
    if(shortcut||modifiers.has(key))this.pending=null
    if(key==='KeyW'&&settings.toggleForward)this.toggle('forward')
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
    const labels=[]
    for(const id of this.on){
      if(id==='steady'||id==='sprint'&&g.sprint)continue
      const label=g.driving&&id==='forward'?'Accelerator':g.driving&&id==='slow'?'Creep':names[id]
      labels.push(label+' on')
    }
    return labels.join(' · ')
  }
}
