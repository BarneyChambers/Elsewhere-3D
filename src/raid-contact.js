import {infectedWear} from './vehicle-contact.js'
import {add,dist2,dot,segDist2,sub,unit} from './geo.js'
import {heightOf,trunk} from './injury.js'
import {remember} from './infected-perception.js'
import {muzzle} from './raider-senses.js'

// Local perception, never checkpoint an actor reference or change a zombie's
// home, group, or co-op seat. Reconsider on its existing sight cadence.
const victims=new WeakMap()
export function spotRaider(g,z,ground,distance,reachable){
  if(z.metro||!g.raids?.actors.size||g.raids.remote||g.serverReplica){
    victims.delete(z)
    return
  }
  let victim,range=z.see?Math.min(7,distance)**2:49
  for(const a of g.raids.actors.values()){
    if(a.hp<=0)continue
    const d=dist2(z.p,a.p)
    if(d>=range||!reachable(g,z,z.p,ground,a)||g.effects.obscured(z.p,a.p,a.y))continue
    victim=a;range=d
  }
  if(!victim){victims.delete(z);return}
  victims.set(z,victim)
  remember(z,victim.p,victim.y,2.7,true)
}
export function nearbyRaider(g,z){
  const a=victims.get(z)
  if(a?.hp>0&&g.raids?.actors.get(a.id)===a&&dist2(z.p,a.p)<8**2)return a
}

function bystander(g,a,p){
  const between=t=>t&&!t.dead&&Math.abs(t.y-a.y)<1.9&&segDist2(t.p,a.p,p)<.42**2
  if(between(g)||between(g.coopWorld?.visitor)||g.partner?.joined&&between(g.partner))return true
  if(g.metroParty)for(const t of g.metroParty.values())if(between(t))return true
  return false
}

// A closed house stays quiet. The firing line has to be open at chest
// height, including intervening players and fellow defenders.
export function breach(g,group,a){
  const point=group.relief?.cover===a&&group.relief.point
  let target,range=point?19**2:7**2
  for(const z of g.enemies){
    if(z.hp<=0||z.metro||z.ragdoll||z.ingress||z.support||z.vault)continue
    const d=dist2(a.p,z.p)
    if(d>=range||d>7**2&&dist2(z.p,point.p)>5.5**2)continue
    const ground=z.floorY??g.space.height(z.p)
    if(Math.abs(a.y-ground)>1.2)continue
    const y=ground+heightOf(z)*.9
    if(g.space.cast(a.p,muzzle(a).y,z.p,y,.06)<.998||g.effects.obscured(a.p,z.p,ground)||
      bystander(g,a,z.p)||group.members.some(b=>b!==a&&b.hp>0&&segDist2(b.p,a.p,z.p)<.3**2))continue
    target={infected:z,p:z.p,y:ground,aimY:y,speed:z.speed}
    range=d
  }
  return target
}

export function repel(g,a,t,power){
  const shot={id:a.gun,part:trunk,contact:{p:t.p,y:t.aimY},from:a.p}
  g.horde.hurt(t.infected,power*3.6,.83,{raider:true,p:a.p},false,false,shot)
}

const clearance=.64**2
const blocking=(a,y,from,to)=>a.hp>0&&Math.abs(a.y-y)<1.52&&dist2(a.p,to)<clearance&&
  dist2(a.p,to)<dist2(a.p,from)-1e-9

// Project an attempted step onto an actor's tangent, and resolve the new
// path against the world. Never push the player through a jamb, or lock a
// player in place after a late pose arrives overlapping them.
export function aroundRaiders(g,from,to,h){
  if(!g.raids.actors.size||g.support||g.descent||from===to)return to
  for(const a of g.raids.actors.values())if(blocking(a,g.y,from,to)){
    const outward=unit(sub(from,a.p))
    const step=sub(to,from),slide=add(step,outward,-dot(step,outward))
    const q=g.space.move(from,slide,g.y,.33,h)
    for(const b of g.raids.actors.values())if(blocking(b,g.y,from,q))return from
    return q
  }
  return to
}

export function blocksGuard(g,a,p){
  const blocks=t=>t&&!t.dead&&!t.driving&&!t.flight&&Math.abs(t.y-a.y)<1.52&&
    dist2(t.p,p)<clearance&&dist2(t.p,p)<dist2(t.p,a.p)
  if(blocks(g)||blocks(g.coopWorld?.visitor))return true
  if(g.metroParty)for(const t of g.metroParty.values())if(blocks(t))return true
  return false
}

function collide(g,hull,dt,trailer){
  if(!hull||hull.speed<3.4)return
  const v=trailer?g.vehicles[g.driving]:g.vehicles[hull.id]||g.wreckage[hull.id]
  if(!v)return
  for(const a of g.raids.actors.values()){
    if(a.hp<=0||a.ramUntil>g.time||dist2(a.p,hull.p)>(hull.length+2.5+hull.speed*dt)**2)continue
    const hit=hull.sweep(a,a.y)
    if(!hit||hit.speed<3.4||g.space.cast(hull.p,hull.y+.77,a.p,a.y+.88,.04,hull.id)<.994)continue
    if(!g.raids.hurt(a,(hit.speed-1.2)*14,{vehicle:true,from:hull.p,stun:.82}))continue
    a.ramUntil=g.time+.84
    const wear=infectedWear(v,hit.speed)
    if(v.id===g.driving)g.damageCar(wear)
    else if(!v.wreck)v.hp=Math.max(0,v.hp-wear)
    v.v*=.967
  }
}
export function vehicleImpacts(g,contacts,dt){
  collide(g,contacts.car,dt)
  collide(g,contacts.trailer,dt,true)
  if(contacts.loose)for(const hull of contacts.loose)collide(g,hull,dt)
}
