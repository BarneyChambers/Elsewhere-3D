import {add,blocksBoarding,dist2,inShape,normal,segDist2} from './geo.js'
import {T} from './mesh.js'
import {roadSpace} from './roadside.js'

// Yellow tactile paving lies immediately behind the kerb cut. Match both
// edges to the local grade so the dots never hang above a sloping street.
export function droppedKerb(tile,f){
  const adjusted=tile.junctions?.find(j=>j.landings?.has(f.id))
  const landing=adjusted?.landings.get(f.id)
  if(adjusted&&!landing)return
  const u=landing?.u||f.ramp.u,v=normal(u),w=landing?landing.half*2:1.76
  const p=landing?.centre||add(f.p[0],v,.36*f.ramp.side)
  tactilePaving(tile,p,u,w)
}

export function tactilePaving(tile,p,u,w){
  const v=normal(u)
  tile.base.drape(tile,p,u,.024,w,.66,0xd1a961,T.slab)
  const count=Math.floor((w*.5-.074)/.187)
  for(const y of [-.162,.016,.194])for(let i=-count;i<=count;i++){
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

// Keep the aisle and both connecting paths open. The two loops are fixed
// street furniture. The rider keeps the bicycle they brought to the park.
export function bicycleStand(tile,f){
  const {centre,u,side}=f.bikeStand,v=normal(u)
  const stand={id:f.id,p:f.p[0],out:v.map(x=>-side*x)}
  tile.base.drape(tile,centre,u,.022,4.26,3.55,0x99948b,T.slab)
  for(const d of [-.72,.72]){
    const p=add(centre,v,d),a=add(p,u,-.42),b=add(p,u,.42)
    const floor=Math.min(tile.h(a),tile.h(b)),height=Math.max(tile.h(a),tile.h(b))+.79
    for(const foot of [a,b]){
      tile.near.pole(foot,floor,height-floor,.038,0x738188,T.metal)
      tile.near.pole(foot,floor,.13,.058,0x4d5d63,T.metal)
    }
    tile.near.box(p,height-.037,.91,.074,.073,0x9aa6a9,T.metal,u,true)
    tile.near.box(p,height-.52,.83,.046,.045,0x66787e,T.metal,u,true)
    tile.solid(a,b,floor,height-floor,null,.05)
    tile.solids.at(-1).stand=stand
  }
  const p=add(add(centre,v,side*1.39),u,1.5),y=tile.h(p)
  const m=tile.base
  m.pole(p,y,2.46,.047,0x68747b,T.metal)
  m.box(p,y+2.02,.65,.85,.098,0x1e5997,T.metal,v,true)
  const lang=tile.district?.lang
  const name=lang==='ar'?'دراجات':lang==='ru'?'ВЕЛО':lang==='zh'?'自行车':'BIKES'
  // Both inscriptions belong within the enamel plate above the loops.
  for(const sign of [-1,1]){
    const q=add(p,u,-sign*.054)
    tile.label(q,v,y+2.344,.48,.437,'P',0x1e5997,sign)
    tile.label(q,v,y+2.069,.585,.223,name,0x1e5997,sign,lang==='ar'?{rtl:true,ink:0xf6f6f0}:null)
  }
  tile.solid(p,p,y,2.46,null,.052)
  tile.solids.at(-1).stand=stand
}
