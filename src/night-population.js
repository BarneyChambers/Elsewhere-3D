import {add,dir,dist2,hash,random,roll,TAU} from './geo.js'
import {populateAt,spawnExposed} from './population.js'
import {NIGHT_POPULATION,nightWatch} from './night-watch.js'
import {coveringLight} from './camp-light.js'

// The two relay waves still need room in a 250-actor layer. At full
// presence, twenty daytime residents can draw 180 night visitors. Scale
// both budgets together and retain the world's individual presence roll.
export const dayCapacity=g=>20*(g.rules?.population??1)
export const nightVisitor=z=>z.id.startsWith('night/')
export const nightPrefix=watch=>watch?.night?'night/'+watch.evening+'/':''

function localSite(g,f){
  if(f.metro||f.wreck&&g.wreckage[f.wreck]||f.room&&g.raids?.holds(f.room))return false
  return !(g.rules?.population<1&&roll(hash(f.id,g.seedInt),731)>=g.rules.population)
}

// A separated guest can meet a visitor while the leader is underground.
// Resolve only real sites in this evening's roster. A guest supplies neither
// a new location nor the identity of an arbitrary future visitor.
export function visitorSite(g,id){
  const prefix=nightPrefix(nightWatch(g))
  if(!prefix||!id.startsWith(prefix))return
  const row=id.slice(prefix.length),index=Number(row[0])
  if(!(index>0&&index<NIGHT_POPULATION)||row[1]!=='/')return
  const source=row.slice(2)
  for(const d of g.space.sectors.values()){
    const f=d.spawns.find(f=>f.id===source)||d.cluster?.spots.find(f=>f.id===source)
    if(f&&localSite(g,f))return f
  }
}

export function surfaceSites(g,sectors,limit,groups){
  const sites=[]
  const visit=(d,f,group)=>{
    if(!localSite(g,f))return
    const rank=dist2(g.p,f.p)
    if(rank>populateAt**2||!g.space.get(f.p))return
    sites.push({d,f,group,rank})
  }
  for(const d of sectors){
    d.spawned??=new Set()
    for(const f of d.spawns)visit(d,f)
    if(d.cluster){
      groups.set(d.cluster.id,d.cluster)
      for(const f of d.cluster.spots)visit(d,f,d.cluster)
    }
  }
  // A distant station can fill the entire district. On a fresh load give
  // the streets nearest the survivor first choice of limited places.
  if(sites.length>limit)sites.sort((a,b)=>a.rank-b.rank||(a.f.id<b.f.id?-1:a.f.id>b.f.id?1:0))
  return sites
}

// Also respect the camera and personal space of a second survivor. The
// expedition guest sends a pose but no camera frustum.
export function streetWatched(g,p,y){
  if(spawnExposed(g,p,y))return true
  const guest=g.coopWorld?.host&&g.coopWorld.peer
  if(guest&&!guest.dead&&dist2(guest.p,p)<56**2)return true
  if(g.metroParty?.size>1)for(const peer of g.metroParty.values()){
    if(peer===g||peer.dead)continue
    if(dist2(peer.p,p)<20**2||spawnExposed(peer,p,y))return true
  }
  return false
}

function approach(g,site,id){
  const r=random(hash(id,g.seedInt))
  const angle=r()*TAU
  // Search outward from the mapped gathering, address or stranded car.
  // Every attempt is exterior, including for an occupied house. Never
  // place an actor directly inside a player's shelter or a watched lane.
  const district=g.space.get(g.p)?.origin??site
  for(let i=0;i<40;i++){
    // When the whole site is in the camera cone or over water, search
    // the wider district for an approach to the same neighbourhood.
    const q=add(i<18?site:district,dir(angle+i*2.39996323),i<18?r(9,43+i*5):r(28,113))
    const d=dist2(q,g.p)
    if(d<26**2||d>populateAt**2||!g.space.get(q))continue
    const y=g.space.height(q)
    if(streetWatched(g,q,y)||coveringLight(g,q,y)||g.space.water(q)||g.space.room(q)||g.space.solid(q,y,.34,1.8))continue
    if(g.enemies.some(z=>z.hp>0&&!z.metro&&dist2(q,z.p)<1.1**2))continue
    return q
  }
}

// A finite roster per evening and site. Rechecking a sector, killing a
// visitor, loading a save or passing midnight cannot roll a replacement.
// A new night has its own travellers, even on a previously cleared street.
export function* nightArrivals(g,sites,prefix,limit){
  const present=new Set(g.enemies.map(z=>z.id))
  if(g.metroParty?.size>1)for(const peer of g.metroParty.values()){
    if(peer!==g&&!peer.dead)for(const z of peer.enemies)present.add(z.id)
  }
  for(let n=1;n<NIGHT_POPULATION;n++)for(let i=0;i<limit&&i<sites.length;i++){
    const {d,f}=sites[i],id=prefix+n+'/'+f.id
    if(present.has(id)||Object.hasOwn(g.killed,id))continue
    const q=approach(g,f.p,id)
    if(!q)continue
    present.add(id)
    yield {d,id,p:f.p,q}
  }
}

// Never erase a silhouette, a combatant or a body. Visitors that survive
// until daylight drift away, then leave the simulation out of sight.
export function retiring(z,prefix){
  return nightVisitor(z)&&(!prefix||!z.id.startsWith(prefix))&&!z.alert&&!z.attack&&!z.stagger&&
    !z.ingress&&!z.vault&&!z.support&&!z.descent&&!z.flight&&!z.ragdoll
}
