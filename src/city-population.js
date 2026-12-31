import {add,clamp,dist,dist2,hash,normal,random,sub,unit} from './geo.js'
import {lastVisible,populateAt,presentAt} from './population.js'
import {MAX_INFECTED} from './horde-rules.js'
import {relayDefence} from './mission-rules.js'

// Count the street independently of households. Leave the two relay
// arrivals their full allowance in the existing surface actor pool.
export const cityPopulation=200
export const cityHouseholds=MAX_INFECTED-cityPopulation-2*relayDefence.count
export const streetResident=z=>z.id.startsWith('street/')

// Use the local street survey, not the name of the last town visited.
// Adjacent blocks cover a park or an intersection on a sector boundary.
// A route through the countryside or an isolated hospital is not a city.
export function cityBlock(g){
  const here=g.space.get(g.p)
  if(!here||here.village||here.garrison)return false
  let mass=0
  for(const d of g.space.sectors.values()){
    if(d.census?.town==null||d.village||d.garrison||!d.streets?.lanes?.length)continue
    const rank=dist2(g.p,d.origin)
    if(rank>=145**2)continue
    const weight=clamp((145-Math.sqrt(rank))/65)
    mass+=Math.min(120,d.streets.residents||0)*weight
    if(mass>=80)return true
  }
  return false
}

// Recycle distant bystanders behind a moving player. Waiting until the
// entire old block unloads leaves a gap between it and the next block.
export function behindBlock(g,z){
  if(!g.velocity)return false
  const [vx,vz]=g.velocity
  const speed=Math.hypot(vx,vz)
  return speed>.35&&((z.p[0]-g.p[0])*vx+(z.p[1]-g.p[1])*vz)<-116*speed
}

// Stable places along mapped pavements, crossings and pedestrian paths.
// The lane and sector supply the identity, even after a save or a U-turn.
// Thin this pool at admission so each block has gaps and small groups.
const pavements=new WeakMap()
export function citySites(d){
  let sites=pavements.get(d)
  if(sites)return sites
  sites=[]
  pavements.set(d,sites)
  if(!d.streets?.lanes||d.garrison||d.village||d.census?.town==null)return sites
  for(const lane of d.streets.lanes){
    if(lane.deck||lane.la||lane.lb||lane.ya!=null||lane.yb!=null||lane.circle||lane.h==='motorway')continue
    const {a,b,width}=lane,length=dist(a,b)
    if(length<3)continue
    const seed=hash(lane.way+'/'+a+'/'+b,d.seed),r=random(seed)
    const axis=unit(sub(b,a)),side=normal(axis)
    const count=Math.ceil(length/(lane.walk?3.6:2.1))
    const prefix='street/'+d.key+'/'+seed.toString(36)+'/'
    for(let i=0;i<count;i++){
      const p=add(a,axis,length*(i+r(.08,.92))/count)
      const offset=lane.walk?r(-.64,.64):r()<.22?r(-.46,.46)*width:
        (r()<.5?-1:1)*(width*.5+r(-.54,1.74))
      sites.push({id:prefix+i,p:add(p,side,offset),order:r()})
    }
  }
  return sites
}

export function cityArrivals(g){
  const choices=[]
  const [vx,vz]=g.velocity||[0,0]
  const speed=Math.hypot(vx,vz)
  for(const d of g.space.sectors.values()){
    if(dist2(g.p,d.origin)>(populateAt+96)**2)continue
    d.spawned??=new Set()
    for(const f of citySites(d)){
      const range=dist2(g.p,f.p)
      if(range<26**2||range>populateAt**2||d.spawned.has(f.id)||d.deferred?.get(f.id)>g.time||
        Object.hasOwn(g.killed,f.id)||!presentAt(g,f))continue
      // Walking forward closes the visible cone to new arrivals. Prefer
      // the next streets just beyond the farthest visible silhouette
      // instead of spending every new place behind the survivor.
      let rank=f.order*(1+(range/10000)**2)
      if(speed>.35&&range>(lastVisible+6)**2){
        const ahead=((f.p[0]-g.p[0])*vx+(f.p[1]-g.p[1])*vz)/speed
        if(ahead>112)rank=f.order*.035
      }
      choices.push({d,f,rank})
    }
  }
  return choices.sort((a,b)=>a.rank-b.rank||(a.f.id<b.f.id?-1:a.f.id>b.f.id?1:0))
}
