import {dist2,nearest,segDist2,SIZE} from './geo.js'
import {supportPoint} from './levels.js'

// A changed map can keep a crossing, move it onto a neighbouring road,
// or replace the former span with a bend on each bank. Only consider
// roads in the loaded starting ring. A matching name alone is not enough
// to move a copy to a different part of town.
const local=new Set(['living_street','residential','unclassified','tertiary','secondary','primary'])
function publicRoad({tags:t}){
  return local.has(t.highway)&&!t.tunnel&&t.motorroad!=='yes'&&
    !['private','no'].includes(t.foot)&&(!t.access||['public','yes','permissive'].includes(t.access))
}
function distance(p,line){
  let best=Infinity
  for(let i=1;i<line.length;i++)best=Math.min(best,segDist2(p,line[i-1],line[i]))
  return best
}
// The starting ring has one complete sector beyond the player's own.
export const approachReach=SIZE
export function copyCrossing(s,origin,street){
  if(!street)return
  const bridges=new Map(),names=new Map(),ways=[]
  for(const d of s.sectors.values()){
    for(const deck of d.crossings||[])if(deck.road&&deck.overWater)bridges.set(deck.id,deck)
    for(const deck of d.surfaces||[])if(deck.pass&&deck.kind==='viaduct')bridges.set(deck.id,deck)
    for(const f of d.roads)if(publicRoad(f)){
      if(f.tags.bridge)names.set(f.id,f.tags.name||f.tags.ref)
      else if((f.tags.name||f.tags.ref)===street)ways.push(f)
    }
  }
  const ends=[]
  let surface
  for(const [id,deck] of bridges){
    if(!names.has(id)||distance(origin,deck.p)>72**2)continue
    ends.push(deck.p[0],deck.p.at(-1))
    // On a regraded road, first try the exact old position at the
    // surveyed height. Never lift a player onto a different viaduct.
    if(names.get(id)===street){
      const y=supportPoint(deck,origin)
      if(Number.isFinite(y)&&!s.water(origin,y)&&Math.abs(s.height(origin,y)-y)<.05)
        surface={id,p:origin.slice(),y}
    }
  }
  if(!ends.length)return
  const approaches=new Map()
  for(const {id,p,tags:t} of ways){
    if(t.ford||t.junction==='roundabout')continue
    for(let i=1;i<p.length;i++){
      const a=p[i-1],b=p[i],q=nearest(origin,a,b)
      if(dist2(origin,q)>approachReach**2||!ends.some(e=>segDist2(e,a,b)<96**2))continue
      if(!approaches.has(id))approaches.set(id,[])
      approaches.get(id).push({a,b,t})
    }
  }
  if(surface||approaches.size)return {surface,approaches}
}
