import {add,clamp,dir,dist2,hash,random,TAU} from './geo.js'
import {populateAt,presentAt,roamingGround,spawnExposed} from './population.js'
import {NIGHT_POPULATION,nightWatch} from './night-watch.js'
import {coveringLight} from './camp-light.js'

// Away from dense city blocks, the two relay waves still need room in a
// 250-actor layer. Twenty daytime residents can draw 180 night visitors. Scale
// both budgets together and retain the world's individual presence roll.
export const dayCapacity=g=>20*(g.rules?.population??1)
export const nightVisitor=z=>z.id.startsWith('night/')
export const nightPrefix=watch=>watch?.night?'night/'+watch.evening+'/':''

function localSite(g,f){
  if(f.metro||f.wreck&&g.wreckage[f.wreck]||f.room&&g.raids?.holds(f.room))return false
  return presentAt(g,f)
}

// First-hand terrain data only. Empty underground decks, water and
// unloaded ground cannot create an encounter. The roaming identity is
// stable for this sector even when a camera rules out its first path.
function trailSite(g,d){
  if(!d.env||d.garrison||d.cluster||d.doors?.length>3||d.streets?.residents>18)return
  const id='trail/'+d.key,r=random(hash(id,g.seedInt))
  const f={id,p:add(d.origin,dir(r()*TAU),r(6,39)),trail:true}
  if(presentAt(g,f))return f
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
    if(source==='trail/'+d.key)return index===1?trailSite(g,d):undefined
    const f=d.spawns.find(f=>f.id===source)||d.cluster?.spots.find(f=>f.id===source)
    if(f&&localSite(g,f))return f
  }
}

const nearest=(a,b)=>a.rank-b.rank||(a.f.id<b.f.id?-1:a.f.id>b.f.id?1:0)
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
  if(sites.length>limit)sites.sort(nearest)
  return sites
}

// Weight the settlement where the survivor actually stands. A hospital
// or railway outbreak can still support a full night roster. Its fringe
// should not cause a crowd to appear deep in a neighbouring forest.
export function nightRoster(g,sites,limit){
  let demand=0,local=0
  for(const {f,rank} of sites){
    const weight=clamp((168-Math.sqrt(rank))/88)
    demand+=weight*weight*(f.wreck?.36:1)
    if(rank<=88**2)local++
    if(demand>=limit&&local>=limit/2)break
  }
  // Cap distant interest as well. Scores from sixty isolated station
  // slots across the treeline must not add up to another town centre.
  const count=Math.min(limit,1+2*local,Math.max(sites.length?1:0,Math.round(demand)))
  const visitors=2+Math.floor((NIGHT_POPULATION-3)*count/limit)
  if(count){
    if(sites.length<=limit&&sites.length>count)sites.sort(nearest)
    return {sites,count,visitors,total:count*visitors}
  }
  // A few dispersed wanderers, one per source. Never replenish a kill
  // from the next sector or emit a whole group at a single farmhouse.
  const trails=[]
  for(const d of g.space.sectors.values()){
    const f=trailSite(g,d)
    if(!f)continue
    const rank=dist2(f.p,g.p)
    if(rank<=populateAt**2)trails.push({d,f,rank})
  }
  trails.sort(nearest)
  const total=Math.min(trails.length,Math.ceil(limit*.12))
  return {sites:trails,count:total,visitors:1,total}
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

function approach(g,f,id,visitors){
  const r=random(hash(id,g.seedInt))
  const angle=r()*TAU
  // Search outward from the mapped gathering, address or stranded car.
  // Every attempt is exterior, including for an occupied house. Never
  // place an actor directly inside a player's shelter or a watched lane.
  const reach=f.trail?69:35+visitors*10
  const gap=f.trail?59:26
  for(let i=0;i<40;i++){
    // Fan out from the address, never from the player's sector. A quiet
    // site blocked by water or in full view can stay quiet this time.
    const q=add(f.p,dir(angle+i*2.39996323),r(i<16?reach*.42:10,reach))
    const d=dist2(q,g.p)
    if(d<gap**2||d>populateAt**2||!g.space.get(q))continue
    const y=g.space.height(q)
    if(streetWatched(g,q,y)||coveringLight(g,q,y)||g.space.water(q)||g.space.room(q)||g.space.solid(q,y,.34,1.8))continue
    if(!roamingGround(g.space,q,y))continue
    if(g.enemies.some(z=>z.hp>0&&!z.metro&&dist2(q,z.p)<1.1**2))continue
    return q
  }
}

// A finite roster per evening and site. Rechecking a sector, killing a
// visitor, loading a save or passing midnight cannot roll a replacement.
// A new night has its own travellers, even on a previously cleared street.
export function* nightArrivals(g,{sites,count,visitors},prefix,present=new Set(g.enemies.map(z=>z.id))){
  for(let n=1;n<=visitors;n++)for(let i=0;i<count;i++){
    const {d,f}=sites[i],id=prefix+n+'/'+f.id
    if(present.has(id)||Object.hasOwn(g.killed,id))continue
    const q=approach(g,f,id,visitors)
    if(!q)continue
    present.add(id)
    yield {d,id,p:f.p,q}
  }
}

// Never erase a silhouette, a combatant or a body. Visitors that survive
// until daylight drift away, then leave the simulation out of sight.
export function bystander(z){
  return !z.alert&&!z.attack&&!z.stagger&&
    !z.ingress&&!z.vault&&!z.support&&!z.descent&&!z.flight&&!z.ragdoll
}
export function retiring(z,prefix){
  return nightVisitor(z)&&(!prefix||!z.id.startsWith(prefix))&&bystander(z)
}
