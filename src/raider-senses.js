import {add,clamp,dist2,dot,facing,inShape,sub} from './geo.js'
import {raiderHeight} from './raider-injury.js'
import {listen} from './infected-perception.js'

export const height=t=>t.aimY??(t.y+(t.crouch?.84:t.driving?1.12:1.21))
export const alive=t=>t&&t.raidActive!==false&&!t.paused&&!t.dead&&!t.flight&&!t.pilot&&!t.trainTrip&&!t.passenger
export const muzzle=a=>({p:a.p,y:a.y+raiderHeight(a)-.14})

// Both sides test cover, including boards, glass and floor slabs. A raider
// may hit an occupied vehicle, never a passenger protected by its chassis.
export function shotPath(space,a,t){
  if(Math.abs(t.y-a.y)>6.2||dist2(a.p,t.p)>36**2)return false
  return space.cast(a.p,muzzle(a).y,t.p,height(t),.036,t.driving||null,false,true)>.998
}
export function sight(g,a,t){
  return shotPath(g.space,a,t)&&!g.effects.obscured(a.p,t.p,t.y)
}

export function front(g,site,t){
  const delta=sub(t.p,site.p)
  if(dot(delta,site.door.out)<-.6)return false
  return g.space.cast(site.p,site.y+1.41,t.p,height(t),.05,site.door)>.995
}

// At the marked entrance there is a watch looking out. The panel can
// conceal a crouched figure. A warning here is NEVER a clear firing lane.
function porch(g,site,t,a,delta,light){
  if(t.crouch&&!light||g.space.blocked.has(site.door.id)||Math.abs(site.y-a.y)>1.2||
    Math.abs(site.y-t.y)>1.84||dot(delta,site.door.out)<-.3||
    Math.abs(dot(delta,site.door.u))>1.66+.69*dot(delta,site.door.out))return false
  const threshold=add(site.p,site.door.out,-.32)
  return g.space.cast(a.p,a.y+1.42,threshold,site.y+1.36,.045)>.997&&front(g,site,t)
}

function lit(t){
  return t.torch||t.driving&&t.vehicles?.[t.driving]?.headlights
}

// A player can feel exposed without learning a guard's coordinates. A
// second guard in the same tick can raise the meter, never add to it.
function exposed(g,t,amount){
  const feed=t===g.coopWorld?.visitor?g.coopWorld.raids:t.raids
  if(!feed)return
  const until=(t.time??g.time)+.28
  if(feed.glance?.until===until&&feed.glance.amount>=amount)return
  feed.glance={amount,until}
}

// Recognition belongs to a guard and a particular person. Passing
// briefly through the edge of a second guard's vision cannot add the
// first guard's unfinished glimpse. Lose it quickly in real cover.
function identify(g,a,t,alert,now){
  if(a.hp<=0||a.stun)return false
  const delta=sub(t.p,a.p),d2=delta[0]**2+delta[1]**2
  const light=lit(t),sneak=t.crouch&&!light
  const reach=(alert?36:24)*(light||t.driving?1:g.dark?.57:1)*(g.rain>.6?.81:1)*(sneak?.65:1)
  if(d2>reach*reach||Math.abs(t.y-a.y)>6.2)return false
  const d=Math.sqrt(d2),cone=dot(delta,facing(a.yaw))/Math.max(.001,d)
  const central=d<1.12||cone>(alert?.29:.52)
  if(!central&&cone<(t.sprint||light?-.06:.19))return false
  const eye=a.y+raiderHeight(a)
  if(g.space.cast(a.p,eye,t.p,height(t),.026,t.driving||null,false,true)<.998||
    g.effects.obscured(a.p,t.p,t.y))return false
  const traces=a.traces??=new WeakMap()
  let record=traces.get(t)
  if(!record||now-record.at>.53||now<record.at)traces.set(t,record={at:now-.1,amount:0})
  const elapsed=now-record.at
  record.at=now
  // Keep even an instant identification in the same per-observer trace.
  // Switching stance or extinguishing a torch in full view is not cover.
  if(d<1.26||light&&central||alert&&central&&!sneak){
    record.amount=1
    return true
  }
  const delay=(sneak?(t.speed>.86?.57:.93):t.speed>3?.12:.22)*
    (central?1:2.35)*(alert?.56:1)*(.5+clamp(d/16,.15,1.6))
  record.amount=clamp(record.amount+Math.min(.18,elapsed)/delay-Math.max(0,elapsed-.19)*2)
  if(sneak&&record.amount<.999){
    exposed(g,t,record.amount)
    if(!alert&&record.amount>.26)a.interest={p:t.p.slice(),y:t.y,amount:record.amount,at:now}
  }
  return record.amount>=.999
}

export function lostGlimpse(g,group){
  if(group.phase!=='idle')return
  for(const a of group.members){
    const point=a.interest
    if(!point||!a.hp||a.stun||point.amount<.5||g.time-point.at<.21||g.time-point.at>.6)continue
    a.interest=null
    return {p:point.p,y:point.y,kind:'glimpse'}
  }
}

function observe(g,group,site,t){
  if(!alive(t))return false
  const alert=group.phase==='hostile',challenged=group.phase==='warn'
  const d2=dist2(t.p,site.p)
  if(d2>(alert?47:25)**2||Math.abs(t.y-site.y)>12||g.space.metro(t.p,t.y))return false
  const frontRange=d2<(challenged?10.8:8.6)**2
  const inside=inShape(t.p,site.room)
  const delta=sub(t.p,site.p)
  let watched=false
  for(const a of group.members){
    if(a.hp<=0||a.stun)continue
    const close=dist2(t.p,a.p)<(challenged?9:6.8)**2
    if(!alert&&!inside&&!frontRange&&!close)continue
    if(identify(g,a,t,alert||challenged,g.time)){
      if(alert||inside||close||dot(delta,site.door.out)>=-.3)watched=true
    }
    if(!watched&&frontRange&&!alert&&dot(facing(a.yaw),site.door.out)>.39&&
      porch(g,site,t,a,delta,lit(t))){
      // The lookout can issue the challenge before a second guard has
      // recognised the visitor. Only this lookout gets that confirmation.
      const traces=a.traces??=new WeakMap()
      const record=traces.get(t)
      if(record){record.amount=1;record.at=g.time}
      else traces.set(t,{at:g.time,amount:1})
      watched=true
    }
  }
  return watched
}

export function focus(g,group,site){
  let actor,near=Infinity
  const seen=group.seen??=new Set()
  seen.clear()
  const consider=t=>{
    if(!observe(g,group,site,t))return
    seen.add(t)
    const d=dist2(group.p,t.p)
    if(d<near){actor=t;near=d}
  }
  if(g.metroParty)for(const t of g.metroParty.values())consider(t)
  else consider(g)
  consider(g.coopWorld?.visitor)
  return actor
}

// Listen to the same simulated footsteps, lures, gunfire and impacts as
// the infected. Voices and gunfire from this crew still attract infected.
// Each event is consumed once per crew and carries no reference to a player.
export function listenOut(g,group){
  const spent=group.consumed??=new WeakSet()
  let batch
  const collect=e=>{
    if(!e||spent.has(e))return
    spent.add(e)
    if(e.squad===group.id||e.until<=g.time||e.metro||Math.abs(e.y-group.y)>13||
      dist2(e.p,group.p)>45**2||e.radius<1.5)return
    // A controlled crouch still carries at arm's length. An infected
    // listener is more sensitive to that soft step than a human guard.
    if(!batch)batch=[]
    batch.push(e.motion&&e.radius<4?{...e,radius:e.radius*.62}:e)
  }
  const shared=g.horde.shared?.sounds
  if(shared){for(const e of shared)collect(e)}
  else{
    for(const e of g.horde.sounds.events)collect(e)
    collect(g.horde.sounds.step)
  }
  if(!batch)return
  let best=0,clue
  for(const a of group.members){
    if(!a.hp||a.stun)continue
    const e=listen(g,a,a.y,batch)
    if(!e)continue
    const strength=(e.decoy?10:0)+Math.min(8,e.radius/(4+Math.sqrt(dist2(a.p,e.p))))
    if(strength>best){clue=e;best=strength}
  }
  if(!clue)return
  const {p,y,motion,decoy,squad}=clue
  return {p:p.slice(),y,kind:motion?'step':decoy&&!squad?'lure':'noise'}
}
