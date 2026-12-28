import {bikeBoard} from './cycles/mount.js'
import {updateBoard} from './boarding.js'
import {turn,dist2,mix,clamp} from './geo.js'
import {isBike} from './cycles/catalogue.js'
import {factoryOrder} from './coach/catalogue.js'
import {poseSlots as visibleGear,accessorySlots} from './wardrobe/loadout.js'
import {peerAppearance,readPeerAppearance} from './wardrobe/gameplay.js'
import {peerAction,sampleAction,visualBoard} from './peer-actions.js'
import {validPeerHelm} from './peer-wire.js'
import {validDNA,validPublicHuman,readHumanWear} from './dna-format.mjs'

const round=n=>Math.round(n*1000)/1000
const history=new WeakMap()
const stamp=g=>Math.round(g.time*1000)
const point=a=>a&&[round(a.p[0]),round(a.y),round(a.p[1])]
export {visibleGear}

// Capture short edges at simulation frequency, including actions completed
// between two sends. One history per character, never one per observer.
// Ordered WSS protects the updates. A brief tail also covers coalesced frames.
export function trackPeer(g){
  const time=stamp(g),last=history.get(g)
  const h=last||{events:[],seq:0}
  if(!last)history.set(g,h)
  const push=(name,...args)=>h.events.push([++h.seq,time,name,...args])
  const fx=g.shotFX,cut=g.melee?.active,gesture=g.gesture
  if(fx&&fx!==h.fx&&g.time-fx.time<.5)push('shot',fx.id,fx.serial,fx.surface,point(fx.point))
  if(g.reload&&g.reload!==h.reload)push('reload',g.reload.id)
  if(cut&&cut!==h.cut)push('swing',cut.kind,g.equip?.blade)
  if(gesture&&gesture!==h.gesture)push('gesture',gesture.name,gesture.length,!!gesture.drink,!!g.interaction?.door,gesture.item)
  if(g.effects?.toss&&g.effects.toss!==h.toss)push('throw',g.effects.toss.id)
  if(g.air&&!h.air)push('jump')
  if(h.air&&!g.air)push('landing')
  if(g.damage>(h.damage||0))push('hurt')
  if(g.dead&&!h.dead)push('bodyFall')
  if(g.helm&&!(g.helmSeat>0)&&g.nextBoatHorn>g.time&&g.nextBoatHorn!==h.horn)
    push(g.helm.plan.length>9?'airhorn':'horn')
  h.horn=g.nextBoatHorn
  const gun=g.equip?.gun||g.equip?.blade,car=g.driving||g.passenger
  const door=g.board&&!g.board.bike?g.board:g.rideBoard
  const open=door?.door>0
  if(h.initialised){
    if(gun!==h.gun)push('equip',gun)
    if(g.helm!==h.helm)push(g.helm||g.swimming?'splash':'carClose')
    // Snapshot the leaf, not its mutable pose object. Reversing a walk
    // before reaching the car must not play a door pair on observers.
    if(open!==h.open)push(open?'carOpen':'carClose')
    else if(!door&&!h.door&&car!==h.car&&!isBike(g.vehicles[car||h.car]))push('carClose')
    else if(!door&&h.door&&!h.door.exit&&car===h.car&&!h.door.sidecar)push('carClose')
  }
  const blasts=g.effects?.blasts
  if(blasts?.length&&h.blast!==blasts.at(-1)){
    for(let i=blasts.indexOf(h.blast)+1;i<blasts.length;i++){
      const b=blasts[i]
      if(g.time-b.time<.5)push('blast',point(b),b.seed,round(b.size),round(b.ground),b.wet,b.kind)
    }
    h.blast=blasts.at(-1)
  }
  h.gun=gun;h.car=car;h.door=door;h.open=open;h.initialised=true;h.gesture=gesture;h.cut=cut;h.toss=g.effects?.toss
  h.helm=g.helm
  h.air=g.air;h.damage=g.damage;h.dead=g.dead;h.fx=fx;h.reload=g.reload
  while(h.events.length>24||h.events.length&&time-h.events[0][1]>500)h.events.shift()
  return h.events
}

function movement(g,paused,v,appearance){
  const events=trackPeer(g),cut=g.melee?.active
  const reach=g.interaction
  let velocity=g.velocity
  if(v&&!g.board){
    const s=Math.sin(v.yaw),c=Math.cos(v.yaw),lateral=v.lateral||0
    velocity=[s*v.v+c*lateral,-c*v.v+s*lateral]
  }
  if(paused&&!v||g.dead||!g.speed&&!v||!velocity)velocity=[0,0]
  const wear=!appearance&&visibleGear.some(key=>g.equip?.[key])
  return {stamp:stamp(g),velocity:velocity.map(round),camYaw:round(g.camYaw%(2*Math.PI)),
    pitch:round(g.pitch),focus:!!g.focus,...(g.air&&{vertical:round(g.vertical)}),
    ...g.stagger&&{stagger:round(g.stagger)},...wear&&{wear:visibleGear.map(key=>g.equip[key])},
    ...cut&&(!g.equip?.blade||cut.kind==='shove')&&{fist:[cut.kind,round(clamp(cut.age/cut.move.end))]},
    ...reach?.gesture&&{reach:[reach.name,point(reach.target),round(reach.progress),round(reach.weight),!!reach.door]},
    ...g.evading&&{evade:[g.evading.clip,round(g.evading.progress)]},
    ...events.length&&{events:events.slice()}}
}

// One optional visual sample rides the existing motion packet. Never
// transfer inventory, ammunition, targets or gameplay events to this peer.
function held(g){
  if(g.dead||g.driving||g.passenger||g.helm||g.board||g.rideBoard||g.seat||g.air||g.swimming||g.vault||g.evading||g.interaction||g.flight)return
  const toss=g.effects?.toss,cut=g.melee?.active
  if(cut?.kind==='shove')return
  const id=toss?toss.id||'grenade':g.equip?.gun||g.equip?.blade
  if(!id)return
  let phase='idle',t=0
  if(toss){phase='toss';t=toss.progress}
  else if(cut&&g.equip.blade){phase=cut.kind;t=cut.age/cut.move.end}
  else if(g.reload?.id===id){phase='load';t=g.reload.progress}
  else if(g.shotFX?.id===id&&g.time-g.shotFX.time<1){phase='shot';t=g.time-g.shotFX.time}
  const sample=[id,round(clamp(g.pitch||0,-1.58,1.58)),!!g.focus,phase,round(clamp(t))]
  // Only the mounted sight is visible. Other saved preferences stay private.
  if(g.equip?.gun===id&&g.gunOptics?.[id])sample.push(g.gunOptics[id])
  return sample
}

// Absolute doubles preserve precision across the atlas. Send millimetres
// and milliradians. Checkpoints use a separate, acknowledged message.
export function pose(g,paused,dedicated=false){
  // Dedicated rooms own the board path and the shared vehicle. The
  // lightweight relay only accepts a vehicle once seated.
  const board=dedicated?g.board:null
  const v=g.vehicles[g.driving||board?.id]
  // Worn IDs alone suffice for starter looks until a recovered dye is
  // visible. Never apply those IDs a second time over a fitted appearance.
  const fitted=!dedicated||g.wardrobe||accessorySlots.some(key=>g.equip?.[key])||g.fabrics&&visibleGear.some(key=>g.fabrics[g.equip[key]])
  const kit=held(g),appearance=fitted?peerAppearance(g):''
  return {...kit&&{kit},p:g.p.map(round),y:round(g.y),yaw:round(g.yaw%(2*Math.PI)),
    ...dedicated?{...movement(g,paused,v,appearance),...peerAction(g),appearance:appearance||null}:appearance&&{appearance},
    ...dedicated&&g.helm&&!g.dead&&{helm:g.helm.id,helmSeat:g.helmSeat||0},
    speed:paused?0:round(v?v.v:g.speed),crouch:!!g.crouch,air:!!g.air,
    immersion:round(clamp(g.immersion)),dead:!!g.dead,paused,
    car:v?{id:v.id,...board?{board:visualBoard(board),p:v.p,y:v.y,yaw:v.yaw,tip:v.tip}: {},model:v.model??0,variant:v.variant??v.model??0,scheme:v.scheme??factoryOrder(v).scheme,
      trim:{operator:v.operator??null,finish:v.finish??null,livery:v.livery??null,
        rack:!!v.rack,legacy:!Number.isInteger(v.variant),lights:!!v.headlights,
        steer:round(v.wheelAngle||0),travel:round(v.travel||0),
        ...dedicated&&g.partner?.ride===v.id&&{occupied:true},
        ...dedicated&&v.steer&&{hands:round(v.steer)},
        ...dedicated&&v.brake&&{brake:true},
        ...dedicated&&v.manual&&v.throwAge!=null&&v.throwAge<.47&&{shift:round(v.throwAge),direction:v.throwDir||0},
        ...isBike(v)?{crank:round(v.crank||0),effort:v.sprinting?2:v.pedalling?1:0,brake:!!v.brake}:{}},
      ride:round(v.ride||0),pitch:round(v.pitch||0),bank:round(v.bank||0)}:null}
}

// Preserve the sender's cadence across bursts. Offset is the lower envelope
// of receipt minus simulation time. It can drift upward slowly when ticks
// overrun. The older relay has no sender clock, so retain receipt timing.
export class PeerMotion{
  frames=[]
  delay=105
  interval=100
  jitter=0
  skipped=0
  received=0
  eventAge=0
  extrapolated=0
  pending=[]
  sequence=0
  add(data,now){
    const last=this.frames.at(-1)
    if(last&&data.seq<=last.data.seq){this.skipped++;return}
    if(Object.hasOwn(data,'wardrobe')||!validPeerHelm(data))return
    if(data.dna!==undefined&&data.dna!==last?.data.dna&&!validDNA(data.dna))return
    if(Object.hasOwn(data,'humanState'))return
    if(data.human!==undefined){
      const same=data.human===last?.data.human
      if(!same&&!validPublicHuman(data.human))return
      const tag=data.humanWear===undefined&&same?last.data.humanWear:data.humanWear
      if(tag!==undefined){
        const state=same&&tag===last.data.humanWear?last.data.humanState:readHumanWear(tag)
        if(!state)return
        data={...data,humanWear:tag,humanState:state}
      }
    }else if(data.humanWear!==undefined)return
    const timed=Number.isFinite(data.stamp)
    if(timed&&!Object.hasOwn(data,'appearance'))data={...data,appearance:last?.data.appearance}
    if(data.appearance){
      try{
        const same=last?.data.appearance===data.appearance&&!!last.data.human===!!data.human
        const wardrobe=same?last.data.wardrobe:readPeerAppearance(data.appearance,!!data.human)
        data={...data,wardrobe}
      }catch{return}
    }
    this.received++
    const reset=!last||now-last.receipt>450||dist2(last.data.p,data.p)>35**2||
      last.data.car?.id!==data.car?.id||last.data.passenger!==data.passenger||
      last.data.helm!==data.helm||last.data.helmSeat!==data.helmSeat||Math.abs(last.data.y-data.y)>15
    if(reset){
      this.frames.length=this.pending.length=0
      this.playhead=-Infinity
      this.offset=timed?now-data.stamp:0
      this.jitter=0;this.interval=100;this.delay=105
    }
    let at=now-this.offset
    if(timed&&(reset||data.stamp>last.at)){
      at=data.stamp
      if(!reset){
        const span=at-last.at
        // Slow workers can advance 100 ms of world time in 250 ms of
        // wall time. Never run the clock beyond the newest sample on
        // arrival or freshly delivered events look seconds old.
        this.offset=Math.max(now-at-this.delay,Math.min(this.offset+span*.01,now-at))
        this.jitter+=.15*(Math.abs(now-last.receipt-span)-this.jitter)
        this.interval+=.18*(clamp(span,20,150)-this.interval)
        const target=clamp(this.interval+5+this.jitter*1.5,45,180)
        this.delay+=clamp(target-this.delay,-3,8)
      }
    }
    if(timed&&data.events){
      for(const event of data.events){
        if(event[0]<=this.sequence)continue
        this.sequence=event[0]
        if(reset&&at-event[1]>120)continue
        if(this.pending.length>=32)this.pending.shift()
        this.pending.push(event)
      }
    }
    this.frames.push({data,at,receipt:now})
    if(this.frames.length>8)this.frames.shift()
  }
  sample(now){
    const frames=this.frames
    if(!frames.length||now-frames.at(-1).receipt>5000)return null
    const latest=frames.at(-1)
    const target=now-this.offset-this.delay
    // Bound playback to the motion horizon. Keep the extra millisecond
    // so an exhausted extrapolation still reports a stopped actor.
    const t=this.playhead=Math.max(this.playhead,Number.isFinite(latest.data.stamp)?Math.min(target,latest.at+91):target)
    while(frames.length>1&&frames[1].at<=t)frames.shift()
    const [a,b]=frames
    this.extrapolated=0
    if(!Number.isFinite(a.data.stamp)){
      if(!b||t<=a.at)return now-a.receipt>350?{...a.data,speed:0}:a.data
      return blend(a.data,b.data,(t-a.at)/(b.at-a.at))
    }
    const events=[]
    while(this.pending.length&&this.pending[0][1]<=t){
      const event=this.pending.shift()
      this.eventAge=now-this.offset-event[1]
      if(t-event[1]<=500&&now-latest.receipt<=500)events.push(event)
    }
    if(b&&t>a.at){
      const s=blend(a.data,b.data,(t-a.at)/(b.at-a.at))
      s.events=events
      return s
    }
    const l=a.data,s={...l,events}
    if(t<=a.at)return s
    const age=t-a.at
    if(l.car?.board){
      this.extrapolated=Math.min(90,age)
      s.car={...l.car}
      sampleBoard(s.car,l.car.board.elapsed+this.extrapolated*.001)
    }else if(l.rideBoard||l.vault||l.seat){
      this.extrapolated=Math.min(90,age)
      sampleAction(s,l,null,0,this.extrapolated*.001)
    }else if(l.velocity&&!l.passenger&&!l.helm&&!l.dead){
      this.extrapolated=Math.min(90,age)
      const seconds=this.extrapolated*.001
      s.p=[l.p[0]+l.velocity[0]*seconds,l.p[1]+l.velocity[1]*seconds]
      if(l.air)s.y+=l.vertical*seconds-6.125*seconds**2
    }
    if(age>90){s.speed=0;s.velocity=[0,0]}
    return s
  }
}

// Keep the hand, the foot on the sill and the swinging door on the
// same clock. A gap may finish the pose but cannot change occupancy.
function sampleBoard(car,elapsed){
  const b=car.board={...car.board,elapsed}
  if(b.bike)bikeBoard(b,car)
  else updateBoard(b,car)
}

function blend(l,r,f){
    const car=l.car?{...l.car,ride:mix(l.car.ride,r.car.ride,f),
      pitch:mix(l.car.pitch,r.car.pitch,f),bank:mix(l.car.bank,r.car.bank,f)}:null
    if(car?.board){
      const a=car.board,b=r.car.board
      const same=b?.id===a.id&&a.exit===b.exit&&a.elapsed<=b.elapsed
      if(same&&a.hand&&b.hand){
        // A bike being wheeled has its own path, separate from the
        // walking survivor. Blend both before solving the hand grips.
        car.p=[mix(car.p[0],r.car.p[0],f),mix(car.p[1],r.car.p[1],f)]
        car.y=mix(car.y,r.car.y,f)
        car.yaw+=turn(car.yaw,r.car.yaw)*f
        car.board={...a,hand:{...a.hand,walk:mix(a.hand.walk,b.hand.walk,f),speed:mix(a.hand.speed,b.hand.speed,f)}}
      }
      sampleBoard(car,same?mix(a.elapsed,b.elapsed,f):a.elapsed+(r.stamp-l.stamp)*.001*f)
    }
    if(car?.trim&&r.car.trim)car.trim={...car.trim,
      steer:mix(car.trim.steer,r.car.trim.steer,f),travel:mix(car.trim.travel,r.car.trim.travel,f),
      hands:mix(car.trim.hands||0,r.car.trim.hands||0,f)}
    if(car?.trim?.shift!=null&&r.car.trim?.shift>=car.trim.shift)
      car.trim.shift=mix(car.trim.shift,r.car.trim.shift,f)
    // Pedals cross angle zero every turn. Interpolating the raw angles
    // would kick the remote rider backwards through a full revolution.
    if(car?.trim?.crank!=null&&r.car.trim?.crank!=null)
      car.trim.crank+=turn(car.trim.crank,r.car.trim.crank)*f
    const left=l.kit,right=r.kit
    let kit=left
    if(left&&right&&left[0]===right[0]){
      kit=left.slice()
      kit[1]=mix(left[1],right[1],f)
      if(left[3]===right[3]&&right[4]>=left[4])kit[4]=mix(left[4],right[4],f)
    }
    const s={...l,...kit&&{kit},car,p:[mix(l.p[0],r.p[0],f),mix(l.p[1],r.p[1],f)],
      y:mix(l.y,r.y,f),yaw:l.yaw+turn(l.yaw,r.yaw)*f,speed:mix(l.speed,r.speed,f)}
    if(l.velocity&&r.velocity){
      s.velocity=[mix(l.velocity[0],r.velocity[0],f),mix(l.velocity[1],r.velocity[1],f)]
      s.camYaw=l.camYaw+turn(l.camYaw,r.camYaw)*f
      s.pitch=mix(l.pitch,r.pitch,f)
      if(l.air&&r.air)s.vertical=mix(l.vertical,r.vertical,f)
      if(l.fist&&r.fist?.[0]===l.fist[0]&&r.fist[1]>=l.fist[1])s.fist=[l.fist[0],mix(l.fist[1],r.fist[1],f)]
      if(l.evade&&r.evade?.[0]===l.evade[0]&&r.evade[1]>=l.evade[1])s.evade=[l.evade[0],mix(l.evade[1],r.evade[1],f)]
      if(l.reach&&l.reach[0]===r.reach?.[0]&&r.reach[2]>=l.reach[2]){
        s.reach=l.reach.slice()
        s.reach[2]=mix(l.reach[2],r.reach[2],f)
        s.reach[3]=mix(l.reach[3],r.reach[3],f)
      }
    }
    if(l.rideBoard||l.vault||r.vault||l.seat||r.seat)sampleAction(s,l,r,f,(r.stamp-l.stamp)*.001*f)
    return s
}
