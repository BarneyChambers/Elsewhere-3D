import {dist2,segDist2} from './geo.js'
import {heightOf,trunk} from './injury.js'
import {remember} from './infected-perception.js'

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
  let target,range=7**2
  for(const z of g.enemies){
    if(z.hp<=0||z.metro||z.ragdoll||z.ingress||z.support||z.vault)continue
    const d=dist2(a.p,z.p)
    if(d>=range)continue
    const ground=z.floorY??g.space.height(z.p)
    if(Math.abs(a.y-ground)>1.2)continue
    const y=ground+heightOf(z)*.9
    if(g.space.cast(a.p,a.y+1.42,z.p,y,.06)<.998||g.effects.obscured(a.p,z.p,ground)||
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
