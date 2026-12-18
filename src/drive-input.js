import {clamp} from './geo.js'

// A controller can join or leave during a drive. Only standard layouts
// are read. Buttons held at entry must be released before they can toggle.
const stick=value=>{
  const n=clamp((Math.abs(value||0)-.143)/.857)
  return Math.sign(value||0)*n*(.428+.572*n)
}
const trigger=b=>clamp(((b?.value||0)-.03)/.97)
const active=x=>Math.abs(x)>.001
export function padValues(pad){
  if(!pad||pad.connected===false||pad.mapping!=='standard')return null
  const {buttons:b,axes:a}=pad
  let held=0
  for(const i of [0,1,2,3,4,5,9,10,11,12,13,14,15])if(b[i]?.pressed)held|=1<<i
  const rt=trigger(b[7]),lt=trigger(b[6]),opposed=rt>.5&&lt>.5
  const gas=opposed?rt:rt-lt,steer=stick(a[0]),yaw=stick(a[2]),pitch=stick(a[3])
  const used=!!(held||active(gas)||active(steer)||active(yaw)||active(pitch))
  return {held,gas,opposed,steer,yaw,pitch,used}
}
export class DriverInput{
  constructor(){this.reset()}
  reset(){
    this.held=-1;this.index=null;this.lastKey=null;this.wheel=0;this.lastAt=this.lastDelta=-1e6
  }
  // A replacement may arrive in the same gamepad slot between frames.
  // Do not interpret buttons held at connection as fresh commands.
  deviceChanged(index){
    if(index===this.index){this.index=null;this.held=-1}
  }
  // Trackpad deltas can be fractions of a pixel. Accumulate a notch and
  // reject inertia from the same gesture. Ordinary wheels issue one notch.
  notch(event){
    const n=event.deltaY*(event.deltaMode===1?18:event.deltaMode===2?90:1)
    if(!n||event.ctrlKey||event.metaKey||event.altKey)return 0
    if(event.timeStamp-this.lastDelta>278||this.wheel*n<0)this.wheel=0
    this.lastDelta=event.timeStamp
    if(event.timeStamp-this.lastAt<192)return 0
    this.wheel+=n
    if(Math.abs(this.wheel)<34)return 0
    this.lastAt=event.timeStamp;this.wheel=0
    return -Math.sign(n)
  }
  poll(pads,car){
    if(!car){this.reset();return null}
    if(car!==this.lastKey){this.reset();this.lastKey=car}
    let p=null,index=null
    for(let j=0;j<pads.length;j++){
      const q=padValues(pads[j])
      if(!q)continue
      if(!p||j===this.index&&q.used||!p.used&&(q.used||j===this.index)){p=q;index=j}
      if(q.used&&index===this.index)break
    }
    if(!p){this.index=null;this.held=-1;return null}
    const edge=index===this.index?p.held&~this.held:0
    this.index=index;this.held=p.held
    if(edge&(1<<9))p.pause=true
    if(edge&(1<<3))p.view=true
    if(edge&(1<<2))p.auto=true
    if(edge&(1<<4))p.shift=-1
    if(edge&(1<<5))p.shift=1
    if(edge&(1<<10))p.horn=true
    if(edge&(1<<12))p.lights=true
    if(edge&(1<<14))p.signal=-1
    else if(edge&(1<<15))p.signal=1
    else if(edge&(1<<13))p.signal=2
    p.lock=!!(p.held&1)
    p.rear=!!(p.held&(1<<11))
    p.slow=!!(p.held&2)
    return p
  }
  read(car){
    if(!car||!navigator.getGamepads){
      if(this.lastKey)this.reset()
      return null
    }
    try{return this.poll(navigator.getGamepads(),car)}
    catch{this.deviceChanged(this.index);return null}
  }
}
export function driveControls(i){
  const keyboard=i.w||i.s
  return {gas:keyboard?(i.w?1:-1):i.pad?.gas||0,opposed:keyboard?!!(i.w&&i.s):!!i.pad?.opposed,
    steer:i.d||i.a?+!!i.d-+!!i.a:i.pad?.steer||0,
    lock:!!(i.jump||i.pad?.lock),slow:!!(i.slow||i.pad?.slow)}
}
