import {add,blocksBoarding,dist2,inShape,normal,segDist2} from './geo.js'
import {T} from './mesh.js'
import {roadSpace} from './roadside.js'

// Yellow tactile paving lies immediately behind the kerb cut. Match both
// edges to the local grade so the dots never hang above a sloping street.
export function droppedKerb(tile,f){
  const {u,side}=f.ramp,v=normal(u),p=add(f.p[0],v,.36*side)
  tile.base.drape(tile,p,u,.024,1.76,.66,0xd1a961,T.slab)
  for(const y of [-.162,.016,.194])for(let i=-4;i<=4;i++){
    const mark=add(add(p,u,i*.187),v,y)
    tile.near.drape(tile,mark,u,.03,.072,.072,0xf0d38c,T.solid)
  }
}

// Readable from either direction on the shared track. Keep the pole out
// of parcel entrances, passenger boarding links and metro access stairs.
export function cyclePost(tile,f){
  const origin=f.p[0],u=f.cycleSign.u,v=normal(u),m=tile.base
  if(tile.paths.some(g=>g.roadAnchor&&blocksBoarding(g,origin,.14)))return
  // A bus stop, driveway or hydrant can occupy the surveyed verge. Keep any
  // adjustment on the same side of the track and in the owning sector.
  const gap=roadSpace(tile)
  const p=[0,1.2,-1.2,2.4,-2.4].map(d=>add(origin,u,d)).find(q=>
    tile.owns(q)&&gap(q,.095)&&!tile.solids.some(o=>segDist2(q,o.a,o.b)<(.19+o.r)**2)&&
    !tile.blocks?.some(g=>g.tags.building&&inShape(q,g))&&!tile.entrances?.some(g=>dist2(q,g.p[0])<1.1**2))
  if(!p)return
  const y=tile.h(p)
  m.pole(p,y,2.81,.051,0x596168,T.metal)
  m.box(p,y+2.23,1.07,.53,.086,0x174978,T.metal,v,true)
  for(const side of [-1,1]){
    const q=add(p,u,-side*.051)
    tile.label(q,v,y+2.3,1,.38,f.tags.ref,0x164979,side)
  }
  tile.solid(p,p,y,2.81,null,.057)
  tile.solids.at(-1).sign=f.id
}
