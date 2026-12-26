import {guns} from './field-kit.js'
import {fieldInterruptible,reconcileLoads} from './field-state.js'
import {reachBusy} from './interaction.js'
import {dist2,facing,mix,turn} from './geo.js'
import {captureCover,sampledCover} from './shot-cover.js'
import {driverLean} from './driver-exit.js'
import {firstSwipe} from './swipe-contact.js'

// The observer names a frame that this seat actually received, rather than
// setting the room clock, requesting damage or nominating a victim.
const maxRewind=.4,ackFrames=5
const round=n=>Math.round(n*1e5)/1e5
const clock=()=>performance.now()
// Overlapping seats simulate the very same actor on one room clock. Keep
// one immutable sample per actor and tick, while each seat keeps its own
// subscription and frame numbers.
const latestPose=new WeakMap()

export function attachShooting(g,send){
  g.shots={send,serial:0,latest:0,pending:new Map(),trace:[],predicted:0,
    confirmed:0,rejected:0,corrected:0,timedOut:0,lastMs:0}
}

// Called only after the very same local firing path used offline has
// consumed a round, emitted the report and resolved the predicted contact.
export function sendShot(g,fx,source,started){
  const s=g.shots,{id,serial}=fx
  const [x,z]=source.p
  const ray=[x-g.p[0],source.y-g.y,z-g.p[1],...source.axis].map(round)
  const view=s.view??s.latest
  const triggerAt=s.triggerAt>=0&&s.triggerAt<=started?s.triggerAt:started
  const entry={serial,id,view,at:started,triggerAt,localMs:clock()-started,audioMs:fx.audioAt-triggerAt,
    predictedHit:fx.hit,predictedDown:fx.down,predictedPoint:fx.point,point:fx.point,
    targets:fx.targets,predictedCapsules:fx.capsules,status:'predicted'}
  s.reticle=true
  if(s.trace.length>=64)s.trace.shift()
  s.trace.push(entry)
  s.predicted++
  if(s.pending.size>=32||!s.send({cmd:'shot',serial,id,view,ray,focus:!!g.focus,eye:!!g.firstPerson,
    ...s.inspect&&{inspect:true}})){
    entry.status='unsent'
    s.timedOut++
    return
  }
  entry.status='sent'
  s.pending.set(serial,entry)
}

// Key poses by the live actor object. A replacement with an
// identical procedural ID cannot inherit a past life. Never move an actor
// in the simulation, even temporarily, to evaluate another player's shot.
export function recordShots(g,frame,context,batch){
  if(!context.shots){
    for(const e of g.effects.flying)delete e.shot
    context.shots={history:[],results:[],queue:[],last:0}
  }
  const s=g.shots=context.shots
  if(g.dead||g.flight||g.passenger||g.pilot||g.helm){
    for(const request of s.queue)reject(s,request,'unavailable')
    s.queue.length=0
  }
  const history=s.history,at=clock()
  while(history.length&&(history.length>=16||g.time-history[0].time>maxRewind||
    at-history[0].at>maxRewind*1000))history.shift()
  const poses=new Map()
  for(const actor of g.enemies){
    if(actor.hp<=0||actor.ragdoll||dist2(g.p,actor.p)>130**2)continue
    let pose=latestPose.get(actor)
    if(!pose||pose.time!==g.time){
      const {p,yaw,phase,floorY,scale,model,missing}=actor
      const attack=Math.round((actor.attack||0)*100)/100
      let swipe=pose?.swipe||0
      if(attack&&(!pose?.attack||attack>pose.attack))swipe=swipe?-swipe:firstSwipe(actor)
      pose={time:g.time,p:p.slice(),yaw,phase,floorY,scale,model,missing,attack,swipe}
      latestPose.set(actor,pose)
    }
    poses.set(actor,pose)
  }
  // Never rewind a parked vehicle into an occupied one. These samples
  // belong to the live target object, not to a reusable street ID.
  if(g.raids?.actors.size)for(const a of g.raids.actors.values()){
    if(a.hp<=0||dist2(g.p,a.p)>140**2)continue
    const pose={p:a.p.slice(),y:a.y,yaw:a.yaw,pitch:a.pitch,state:a.state,gun:a.gun,
      role:a.role,seed:a.seed,crouched:!!a.crouched,crouchAt:a.crouchAt,crouchFrom:a.crouchFrom,
      missing:a.missing||0,groundedAt:a.groundedAt,
      hitAt:a.hitAt,hitYaw:a.hitYaw,hitPart:a.hitPart,hitForce:a.hitForce}
    if(a.role==='driver')pose.pitch=driverLean(g,a)
    poses.set(a,pose)
  }
  for(const v of g.traffic.cars.values())if(v.getaway&&v.driverHP>0&&dist2(g.p,v.p)<=180**2){
    poses.set(v,{p:v.p.slice(),y:v.y,yaw:v.yaw,ride:v.ride||0,pitch:v.pitch||0,bank:v.bank||0,getaway:true})
  }
  history.push({poses,seq:frame.seq,at,time:g.time,p:g.p.slice(),cover:captureCover(g,batch)})
  if(s.results.length){
    frame.shots=s.results.map(r=>r.event)
    s.results=s.results.filter(r=>--r.remaining>0)
    // Include absolute ammunition in repeat acknowledgements. A rejected
    // shot or a lost pack delta must not leave a phantom round spent.
    frame.rounds=[g.bag.ammo||0,{...g.loaded}]
  }
  if(frame.effects)for(let i=0;i<frame.effects.length;i++){
    const serial=g.effects.flying[i]?.shot
    if(serial)frame.effects[i].shot=serial
  }
}

function rewind(g,s,view){
  const a=s.history.find(f=>f.seq===Math.floor(view))
  if(!a||g.time<a.time||g.time-a.time>maxRewind||clock()-a.at>maxRewind*1000||dist2(a.p,g.p)>6**2)return null
  const b=s.history.find(f=>f.seq===Math.ceil(view))||a
  const t=view-a.seq
  return {
    ms:Math.round(1000*(g.time-mix(a.time,b.time,t))),
    get cover(){return sampledCover(g.space,a,b,t)},
    get(actor){
      const from=a.poses.get(actor),to=b.poses.get(actor)
      if(!from||actor.ragdoll)return actor
      if(from.getaway&&(!actor.getaway||!actor.traffic||!(actor.driverHP>0)))return actor
      const limit=from.getaway?Math.max(3,.5+80*(g.time-a.time)):3
      if(dist2(from.p,actor.p)>limit**2)return actor
      if(from.y!==undefined){
        const span=from.getaway?Math.max(3,.5+80*(b.time-a.time)):3
        const end=t&&to&&dist2(from.p,to.p)<=span**2?to:from
        const yaw=from.yaw+turn(from.yaw,end.yaw)*t
        return {...actor,...from,poseTime:mix(a.time,b.time,t),p:[mix(from.p[0],end.p[0],t),mix(from.p[1],end.p[1],t)],
          y:mix(from.y,end.y,t),yaw,...actor.role==='driver'&&{pitch:mix(from.pitch,end.pitch,t)},
          ...from.getaway&&{u:facing(yaw),
            ride:mix(from.ride,end.ride,t),bank:mix(from.bank,end.bank,t),pitch:mix(from.pitch,end.pitch,t)}}
      }
      if(!to||!t||dist2(from.p,to.p)>3**2)return from
      // decodeHorde applies the latest attack on receipt. Only the
      // transform interpolates while that new pose is already visible.
      return {...from,attack:to.attack,swipe:to.swipe,p:[mix(from.p[0],to.p[0],t),mix(from.p[1],to.p[1],t)],
        yaw:from.yaw+turn(from.yaw,to.yaw)*t,
        floorY:from.floorY==null||to.floorY==null?from.floorY:mix(from.floorY,to.floorY,t)}
    }
  }
}

// Bound the rendered camera offset relative to the server's own survivor,
// including shoulder swap, chase distance, breathing and recoil. The normal
// firing code still checks the muzzle-to-contact line and world collision.
function validRay(m){
  const {ray,camYaw,pitch,focus,eye}=m
  if(!Array.isArray(ray)||ray.length!==6||!ray.every(Number.isFinite)||
    !Number.isFinite(camYaw)||!Number.isFinite(pitch)||
    typeof focus!=='boolean'||typeof eye!=='boolean'||eye&&!focus)return false
  const [x,y,z,a,b,c]=ray
  if(Math.abs(Math.hypot(a,b,c)-1)>.001||Math.hypot(x,y-1.3,z)>5.5)return false
  const facing=(Math.sin(camYaw)*a-Math.cos(camYaw)*c)*Math.cos(pitch)-Math.sin(pitch)*b
  const along=x*a+(y-1.3)*b+z*c
  return facing>.72&&along<.85&&x*x+(y-1.3)**2+z*z-along*along<1.65**2
}

function result(s,event){
  if(s.results.length>=16)s.results.shift()
  s.results.push({event,remaining:ackFrames})
}
function reject(s,m,reason){
  result(s,{serial:m.serial,reason,rejected:true})
  return false
}

// Final contact may be several seconds after the initial launch. Keep it
// associated with the same command even if the shooter changed weapons.
export function finishProjectile(g,e,reason,count,down){
  if(!e.shot||!g.shots?.history)return
  result(g.shots,{serial:e.shot,outcome:{reason,count,down,point:{p:e.p.slice(),y:e.y}}})
}

export function queueShot(g,m){
  const s=g.shots
  if(!s?.history||!Number.isSafeInteger(m.serial)||m.serial<=s.last)return false
  s.last=m.serial
  if(g.helm)return reject(s,m,'unavailable')
  if(typeof m.id!=='string'||!Object.hasOwn(guns,m.id)||m.id!==g.equip.gun)return reject(s,m,'weapon')
  if(!Number.isFinite(m.view)||m.view<0||m.view>s.history.at(-1).seq)return reject(s,m,'view')
  if(!validRay(m))return reject(s,m,'camera')
  if(s.queue.length>=2||g.cooldown>.12)return reject(s,m,'cadence')
  s.queue.push({...m,received:g.time,at:clock()})
  return processShots(g)
}

// A small grace queue absorbs variance in client and server frame times.
// SpendField and startShot remain the only ammo and cadence rules.
export function processShots(g){
  const s=g.shots,m=s?.queue?.[0]
  if(!m)return false
  const expired=g.time-m.received>.14||clock()-m.at>180
  if(!expired&&g.cooldown>0)return true
  s.queue.shift()
  if(expired)return reject(s,m,'cadence')
  if(g.equip.gun!==m.id)return reject(s,m,'weapon')
  if(reachBusy(g)>g.time)return reject(s,m,'gesture')
  if(!fieldInterruptible(g)||g.pilot||g.passenger||g.helm)return reject(s,m,'unavailable')
  if(!g.loaded[m.id]||!g.bag.ammo)return reject(s,m,g.reload?'reload':'empty')
  // A click may interrupt a reload only while a round is still chambered.
  if(g.reload)g.reload=null
  const [x,y,z,...axis]=m.ray,norm=Math.hypot(...axis)
  const aim={p:[g.p[0]+x,g.p[1]+z],y:g.y+y,axis:axis.map(n=>n/norm)}
  const prior=g.shotFX,history=rewind(g,s,m.view)
  const {camYaw,pitch,focus,firstPerson}=g
  g.focus=m.focus;g.firstPerson=m.eye;g.camYaw=m.camYaw;g.pitch=m.pitch
  try{g.horde.shoot({serial:m.serial,aim,history,inspect:m.inspect===true})}
  finally{Object.assign(g,{camYaw,pitch,focus,firstPerson})}
  const fx=g.shotFX
  if(!fx||fx===prior)return reject(s,m,g.effects.full?'capacity':'unavailable')
  result(s,{serial:m.serial,reason:fx.surface,hit:fx.hit,down:fx.down,targets:fx.targets,
    point:fx.point,capsules:fx.capsules,rewindMs:fx.surface==='projectile'?0:history?.ms||0})
  return true
}

function settle(g,s,entry,event,now){
  const {serial}=entry
  s.pending.delete(serial)
  s.lastMs=now-entry.triggerAt
  const wrong=event.rejected||entry.predictedHit!==event.hit||entry.predictedDown!==event.down||
    entry.targets?.some(([id])=>!event.targets?.some(row=>row[0]===id))
  if(wrong){
    s.corrected++
    s.reticle=true
    for(const z of g.enemies)if(z.predictedReaction?.serial===serial)delete z.predictedReaction
    if(g.shotFX?.serial===serial){
      g.shotFX.hit=!!event.hit
      g.shotFX.down=event.down||0
    }
    if(event.hit&&!entry.predictedHit)g.effects.lastHit=g.time
  }
  if(event.rejected){
    g.effects.flying=g.effects.flying.filter(e=>e.shot!==serial)
    s.rejected++
  }else s.confirmed++
  Object.assign(entry,event,{ms:s.lastMs,status:event.rejected?'rejected':'confirmed'})
}

export function reconcileShots(g,f){
  const s=g.shots
  if(!s?.pending){
    if(f.effects)g.effects.flying=f.effects
    return
  }
  s.latest=f.seq
  const now=clock()
  for(const event of f.shots||[]){
    const entry=s.pending.get(event.serial)
    if(!event.outcome){
      if(entry)settle(g,s,entry,event,now)
      continue
    }
    // A late contact also confirms a launch whose response was dropped.
    if(entry)settle(g,s,entry,{serial:event.serial,reason:'projectile',hit:false,down:0},now)
    const prior=entry||s.trace.find(r=>r.serial===event.serial)
    if(!prior||prior.outcome)continue
    prior.outcome=event.outcome
    prior.flightMs=now-prior.at
    g.effects.flying=g.effects.flying.filter(e=>e.shot!==event.serial)
    if(prior.outcome.count){g.effects.lastHit=g.time;s.reticle=true}
  }
  for(const [serial,entry] of s.pending)if(now-entry.at>1800){
    s.pending.delete(serial)
    s.timedOut++
    entry.status='timeout'
  }
  if(f.effects){
    // The snapshot can predate a predicted launch. Never erase it while
    // its command is in flight or restart a projectile already detonated.
    const live=new Set(g.effects.flying.map(e=>e.shot))
    const flying=f.effects.filter(e=>!e.shot||live.has(e.shot)||
      !s.trace.some(t=>t.serial===e.shot))
    for(const e of g.effects.flying)if(e.shot&&s.pending.has(e.shot)&&flying.length<6)flying.push(e)
    g.effects.flying=flying
  }
  if(f.rounds&&!f.pack){
    if(f.rounds[0])g.bag.ammo=f.rounds[0]
    else delete g.bag.ammo
    g.loaded={...f.rounds[1]}
  }
  if((f.pack||f.rounds)&&s.pending.size){
    for(const {id} of s.pending.values()){
      if(!g.bag.ammo||!g.loaded[id])continue
      g.loaded[id]--
      if(!--g.bag.ammo)delete g.bag.ammo
    }
    reconcileLoads(g)
  }
}
