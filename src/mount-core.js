import {add,clamp,facing,right,turn} from './geo.js'
import {militarySpec} from './range.js'
import {mountLayout} from './mount-layout.js'

// Consumables and timers belong to this hull. The gunner's view, target
// selection, held triggers and recent hits belong to the active seat.
const roof={name:'MX-4',gun:'cannon',heavy:'grenade',ammo:480,ordnance:10,
  period:1/8,delay:1.2,burst:46,range:170,arc:Math.PI,up:.42,down:.48,rate:4.3}
const chin={name:'UH-7',gun:'rotary',heavy:'rocket',ammo:900,ordnance:14,
  period:1/17,delay:.86,burst:93,range:215,arc:1.54,up:.27,down:1.46,rate:3.6}
export const mountProfile=v=>v?.type==='kestrel'?chin:v?.military==='carrier'&&militarySpec(v)?roof:undefined

export function armedVehicle(g){
  if(!g||g.dead||g.passenger||g.flight||g.board||g.trainTrip||g.helm)return
  const v=g.pilot||g.driving&&g.vehicles[g.driving]
  if(mountProfile(v)&&!v.tumble&&!v.wreck&&!(v.hp<=0))return v
}

const within=(n,max,min=0)=>Number.isFinite(n)&&n>=min&&n<=max
const count=(n,max)=>Number.isSafeInteger(n)&&within(n,max)
// The same finite state is accepted from a checkpoint and a shared
// vehicle frame. A missing field on an older vehicle means no mount yet.
export function validMount(v){
  const spec=mountProfile(v),m=v.mount
  return !!spec&&!!m&&typeof m==='object'&&!Array.isArray(m)&&
    count(m.ammo,spec.ammo)&&count(m.ordnance,spec.ordnance)&&count(m.kills,1e9)&&
    Number.isFinite(m.yaw)&&within(m.pitch,spec.down,-spec.up)&&within(m.at,1e12)&&
    within(m.heat,1)&&within(m.wait,spec.period)&&within(m.cooldown,spec.delay)&&
    within(m.flash,.07)&&typeof m.hot==='boolean'&&typeof m.heavy==='boolean'&&(m.side===-1||m.side===1)
}

const valid=(n,max)=>Number.isFinite(n)?clamp(n,0,max):0
export function restoreMount(v){
  const profile=mountProfile(v),m=v.mount
  if(!profile||!m||typeof m!=='object'){
    delete v.mount
    return
  }
  const heat=valid(m.heat,1)
  v.mount={
    ammo:Math.floor(valid(m.ammo,profile.ammo)),ordnance:Math.floor(valid(m.ordnance,profile.ordnance)),
    yaw:v.yaw+clamp(turn(v.yaw,Number.isFinite(m.yaw)?m.yaw:v.yaw),-profile.arc,profile.arc),
    pitch:clamp(Number.isFinite(m.pitch)?m.pitch:0,-profile.up,profile.down),
    heat,hot:heat>=1||heat>.26&&m.hot===true,wait:valid(m.wait,profile.period),cooldown:valid(m.cooldown,profile.delay),
    side:m.side===-1?-1:1,heavy:false,flash:0,kills:Math.floor(valid(m.kills,1e9)),at:valid(m.at,1e12)
  }
}

export function mountState(v,now){
  if(!v.mount){
    const spec=mountProfile(v)
    v.mount={ammo:spec.ammo,ordnance:spec.ordnance,yaw:v.yaw,pitch:0,at:now}
    restoreMount(v)
  }
  return v.mount
}

// Rotate the hardpoints with the same YZX transform as the body meshes.
// The turret and its sight then move on an independent, stabilised axis.
export function mountPoint(v,[x,h,z]=mountLayout(v).pivot,side=1){
  const bank=v.bank||0,pitch=v.pitch||0
  const height=h*Math.cos(bank)-side*z*Math.sin(bank)
  const lateral=h*Math.sin(bank)+side*z*Math.cos(bank)
  const forward=x*Math.cos(pitch)-height*Math.sin(pitch)
  return {p:add(add(v.p,facing(v.yaw),forward),right(v.yaw),lateral),
    y:v.y+(v.ride||0)+x*Math.sin(pitch)+height*Math.cos(pitch)}
}

export function barrelShot(v,pivot,yaw,pitch){
  const {gun,range}=mountProfile(v),{barrel}=mountLayout(v),dir=facing(yaw)
  return {p:add(pivot.p,dir,barrel*Math.cos(pitch)),y:pivot.y-barrel*Math.sin(pitch),
    dir,pitch,range,kind:gun,pivot}
}
