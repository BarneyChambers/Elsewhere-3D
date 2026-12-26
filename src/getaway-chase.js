import {add,dist2,dot,hash,heading,normal,random,sub,unit} from './geo.js'
import {MAX_INFECTED,infected,sightSubject} from './horde.js'
import {listen,remember} from './infected-perception.js'
import {nightWatch,NIGHT_AGGRESSION} from './night-watch.js'
import {coveringLight} from './camp-light.js'
import {spawnExposed} from './population.js'
import {spawnAttire} from './wardrobe/encounters.js'
import {announce} from './raider-ai.js'

function visible(g,p,y){
  if(dist2(g.p,p)<30**2)return true
  return spawnExposed(g,p,y)&&g.space.cast(g.p,g.y+1.41,p,y+1.22,.08)>.99
}
function watched(g,p,y){
  if(visible(g,p,y))return true
  const other=g.coopWorld?.visitor
  if(other&&!other.dead&&dist2(other.p,p)<48**2)return true
  if(g.metroParty)for(const peer of g.metroParty.values()){
    if(peer!==g&&!peer.dead&&visible(peer,p,y))return true
  }
  return false
}

const minimumPursuit=16

// Test the actual lane before a traveller exists. A crowded map, cover or
// an audience on the other side of the bend can all make the chase unsafe.
export function canSeedPursuit(g,v,trail){
  return seedPursuit(g,v,'chase/'+v.id,trail)>=minimumPursuit
}

function seedPursuit(g,v,id,preview){
  const r=random(hash(id,g.seedInt))
  // At saturation draw in the people already there. Don't erase an enemy
  // with an existing wound or borrow any of the station's population.
  const behind=[]
  let slots=MAX_INFECTED
  for(const z of g.enemies){
    if(z.metro)continue
    slots--
    if(z.hp<=0||z.resident||z.stagger||z.attack||z.support||z.ingress||z.ragdoll)continue
    const distance=dist2(v.p,z.p)
    if(distance>58**2||dot(sub(z.p,v.p),v.u)>9)continue
    const y=z.floorY??g.space.height(z.p)
    if(Math.abs(y-v.y)>6||g.space.cast(v.p,v.y+1.2,z.p,y+1.18,.08,v.id)<.99)continue
    behind.push({z,distance})
  }
  const target=r.int(22,27)
  behind.sort((a,b)=>a.distance-b.distance)
  let count=0
  for(const {z} of behind){
    if(count>=target)break
    // Existing residents keep their original streaming group, even across
    // a checkpoint made in the middle of the pursuit.
    if(!preview){
      z.chasing=id
      remember(z,v.p,v.y,6.8,true)
    }
    count++
    if(preview&&count>=minimumPursuit)return count
  }
  if(slots<=0||count>=target)return count
  if(preview&&slots+count<minimumPursuit)return count
  const trail=preview||g.traffic.trail(v),planned=[]
  // Sample in staggered rows across the connected approach. No point
  // may cross an unavailable sector, occupied deck, doorway or water.
  for(let lane=0;lane<4&&count<target&&slots>0;lane++)for(let i=0;i<trail.length;i++){
    const q=trail[i],u=unit(sub(i?trail[i-1]:v.p,q))
    const p=add(add(q,u,r(-.52,.52)),normal(u),[0,1.21,-1.21,2.42][lane]+r(-.16,.16))
    const d=g.space.get(p)
    if(!d||dist2(g.p,p)>176**2)continue
    const y=g.space.height(p,v.y)
    if(Math.abs(y-v.y)>7.5||g.space.room(p,y)||g.space.water(p,y)||g.space.solid(p,y,.36,1.84)||watched(g,p,y))continue
    if(coveringLight(g,p,y)||g.enemies.some(z=>!z.metro&&dist2(p,z.p)<.84**2))continue
    const key=id+'/'+lane+'/'+i
    if(Object.hasOwn(g.killed,key)||g.enemies.some(z=>z.id===key))continue
    if(preview){
      if(planned.some(other=>dist2(p,other)<.84**2))continue
      planned.push(p)
      slots--
      if(++count>=minimumPursuit)return count
      continue
    }
    const z=infected(key,p,g.seedInt)
    z.yaw=heading(u);z.group=id
    z.attire=spawnAttire(g,d,key,p,z.outfit)
    remember(z,v.p,v.y,6.8,true)
    g.enemies.push(z)
    slots--;count++
    if(!slots||count>=target)break
  }
  return count
}

// One horn, then a moving engine cue. Infected follow actual observations,
// lose the trail after it goes quiet and can switch to a closer survivor.
export function getawayPursuit(g,v,first){
  if(g.mode!=='survival'||g.benchmark||g.serverReplica||g.trafficReplica||g.rules?.population===0||!v.getaway)return
  const id='chase/'+v.id
  const cue=g.horde.hear(v.p,82,1.72,true,v.y,null,v.id)
  if(first){
    seedPursuit(g,v,id)
    g.sound('getawayHorn',v.p,1,v.y,v)
    const warn=t=>{
      if(t.dead||t.flight||dist2(t.p,v.p)>180**2||t.space?.metro(t.p,t.y))return
      const n=t.raids?.notice
      if(n?.until>t.time&&(n.phase==='warn'||n.phase==='hostile'))return
      announce(g,t,'chase',v.p,v.y,'A driver is fleeing the infected. Watch the road.',12)
    }
    if(g.metroParty)for(const peer of g.metroParty.values())warn(peer)
    else warn(g)
    if(g.coopWorld?.visitor)warn(g.coopWorld.visitor)
  }else{
    const hearing=nightWatch(g)?.night?NIGHT_AGGRESSION:1
    for(const z of g.enemies){
      if((z.group!==id&&z.chasing!==id)||z.metro||z.hp<=0||z.attack||
        dist2(z.p,cue.p)>=(cue.radius*hearing)**2)continue
      if(!z.decoy&&(z.see||sightSubject(g,z))&&z.memory&&dist2(z.p,z.memory)<=3.6**2)continue
      const floor=z.floorY??g.space.height(z.p)
      if(listen(g,z,floor,g.horde.sounds.events,null,hearing)===cue)remember(z,cue.p,cue.y,6.8,true)
    }
  }
}
