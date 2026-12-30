import {dist2,segDist2} from '../geo.js'

// Read the actual walking strip of a fixed-level pier. A nearby hull,
// a bridge and an unloaded or tidal sector are not a surveyed step.
export function pierAt(g,q,gate){
  const d=g.space?.get?.(q)
  if(!d||d.seed!==g.seedInt||d.stages?.length)return
  return d.waterAccess?.find(f=>(gate===undefined||f.id===gate)&&f.tags.man_made==='pier'&&!f.tags.bridge&&
    f.p.some((end,i)=>i&&segDist2(q,f.p[i-1],end)<((+f.tags.width||5)/2)**2))
}

// Chart only boats the survivor could have seen locally or moved earlier.
// Never generate a vessel, reveal a distant rarity roll, or follow a peer.
export function locateBoats(g){
  const found=[]
  for(const b of g.boats?.values()??[]){
    if(b===g.helm||g.boatOccupied?.(b.id)||Math.hypot(b.v||0,b.drift||0)>.43)continue
    if(b.modified||dist2(g.p,b.p)<=240**2)found.push(b)
  }
  return found.sort((a,b)=>dist2(g.p,a.p)-dist2(g.p,b.p)||a.id.localeCompare(b.id))
}

// A generated berth retains its measured step until someone boards it.
// From the bank, mark that step instead of routing a walker into the water.
export function boatMarker(g,b){
  return (g.helm||g.swimming?b.p:b.boarding?.p??b.p).slice()
}

// The HUD uses direct visibility, independent from the paused map.
export function visibleBoat(g){
  if(!g.boats?.size||g.flight||g.glasses||g.pilot||g.helm||g.driving||g.room||g.board||g.passenger)return
  let closest,distance=(g.swimming?80:54)**2
  for(const b of g.boats.values()){
    const d=dist2(g.p,b.p)
    if(d>=distance||Math.abs(b.v)>.43||!g.space.get(b.p))continue
    if(g.space.cast(g.p,g.y+1.39,b.p,b.waterY+b.plan.freeboard+.62,.045,b.id)<.99)continue
    closest=b;distance=d
  }
  if(closest&&distance>(closest.plan.beam*.5+2.5)**2)return closest
}
