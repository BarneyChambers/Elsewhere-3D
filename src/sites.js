import {harbourLight} from './harbour-light.js'
import {fieldHarvest} from './stock/gathering.js'
import {fieldCode} from './furrows.js'
import {observationTower,towerPlinth} from './observation-deck.js'
import {bicycleStand,cyclePost,droppedKerb} from './active-street.js'
import {urbanRoundabout} from './urban-roundabout.js'
import {terminalRoundabout} from './terminal-roundabout.js'
import {russianSwings} from './russian-swings.js'
import {vergeLamp,signPositions} from './streetlights.js'
import {signalPlan} from './signals.js'
import {forecourt} from './forecourt.js'
import {fountain} from './fountains.js'
import {waterfall} from './falls.js'
import {terminal} from './terminus.js'
import {T} from './mesh.js'
import {at,add,sub,dir,dist,dist2,unit,normal,scale,clamp,hash,random,TAU,centroid,middle,rect,inside,inShape,segments,segDist2,width,water,street,lane,basis,pad,centerBox,lerp} from './geo.js'
import {tree,bush,rock,cropSpace,onApron} from './flora.js'
import {streetFixtures} from './street-fixtures.js'
import {align,lamp,bench,stop,crate,barrier,placeCar} from './streets.js'

export function tower(m,p,y,h,u=[1,0],radio=false){
  const q=basis(p,u),count=radio?10:23
  const radius=t=>radio?1.53-t*1.23:h*(.052*(1-t)**3+.014)
  const c=radio?0x6a6254:0x534d42
  const post=(i,j)=>at(q((i<2?1:-1)*radius(j/count),(i%4===1||i%4===2?1:-1)*radius(j/count)),y+j*h/count)
  for(let j=0;j<count;j++){
    const col=radio?(j%3===0?0xc04d33:0xd3c9ac):c
    for(let i=0;i<4;i++){
      const a=post(i,j),b=post((i+1)%4,j),d=post(i,j+1),e=post((i+1)%4,j+1)
      m.beam(a,d,radio?.068:h*.0025,col,T.metal)
      m.beam(a,b,radio?.05:h*.0016,col,T.metal,4)
      m.beam(a,e,radio?.04:h*.0012,col,T.metal,4)
      m.beam(b,d,radio?.04:h*.0012,col,T.metal,4)
    }
  }
  if(!radio)for(const t of [.28,.68,.918]){
    const w=radius(t)*3.24
    m.box(p,y+h*t,w,3,w,0x595752,T.metal,u,true)
    m.box(p,y+h*t+3,w*.85,3.4,w*.85,0x405456,T.glass,u)
    m.box(p,y+h*t+6,w,1,w,0x524936,T.metal,u,true)
  }
  m.pole(p,y+h,h*.13,.116,0xb3aba2,T.metal)
  m.pole(p,y+h*1.13,.47,.23,0xff442a,T.red)
  if(radio){
    m.box(p,y,1.92,1.35,1.53,0x4e5e51,T.metal,u)
    m.box(p,y+1.35,2,.16,1.64,0x293a33,T.metal,u)
    for(let j=0;j<3;j++)m.box(q(.3*j-.35,.78),y+.91,.11,.12,.06,0xff7130,T.red,u)
    m.pole(add(p,u,1.2),y,2,.044,0x42453b)
    m.pole(add(p,u,1.2),y+2,.34,.124,0xf0a251,T.light)
  }
}
// Only the sector of the first legal verge can build this sign. A bench,
// bin or parked car can still occupy the space once the street is dressed.
// Keep any alternative within that same sector to avoid a duplicate.
export function placeSign(tile,f){
  let first=true
  for(const {p,u} of signPositions(f,tile.fs,tile.junctions)){
    if(!tile.owns(p)){
      if(first)return
      continue
    }
    first=false
    const v=normal(u),y=tile.h(p),m=tile.base,t=f.tags
    const blocked=tile.solids.some(o=>{
      if(o.y>y+2.9||o.y+o.h<y)return false
      if(segDist2(p,o.a,o.b)<(.43+o.r)**2)return true
      return o.y+o.h>y+2&&[-1.4,-.7,.7,1.4].some(d=>segDist2(add(p,u,d),o.a,o.b)<(.45+o.r)**2)
    })
    if(blocked||tile.vehicles.some(car=>dist2(car.p,p)<3.2**2))continue
    const local=streetFixtures(tile)
    if(t.place&&t.name&&local?.plaque)local.plaque(tile,p,u,y,t.name,true)
    else{
      m.pole(p,y,2.97,.053,0x4f5450,T.metal)
      m.box(p,y+2.08,2.79,.78,.15,0x3d5042,T.metal,u,true)
      for(const s of [-1,1])tile.label(add(p,v,s*.084),u,y+2.12,2.71,.71,t.name||t.ref||'STOP',0x2d453e,s)
    }
    tile.solid(p,p,y,2.97,null,.063)
    tile.solids.at(-1).sign=f.id
    return
  }
}
export function pointFeature(tile,f) {
  const p=f.p[0],t=f.tags,id=f.id
  if(f.viewing)return observationTower(tile,f)
  if(f.lift)return
  if(t.waterway==='waterfall'){
    if(f.fall)waterfall(tile,f)
    return
  }
  if(t.highway==='street_lamp'){
    // Both sectors resolve the same world-space placement before ownership.
    // Leave the original survey point intact for the map and signal planner.
    const post=vergeLamp(f,tile.fs,tile.junctions)
    if(post&&tile.owns(post.p)&&!tile.solids.some(o=>segDist2(post.p,o.a,o.b)<(.38+o.r)**2))
      lamp(tile,post.p,post.u,id)
    return
  }
  if(t.highway==='traffic_signals'){
    // A pole can belong to the next streaming sector. Plan from the same
    // junction in both tiles and test ownership at the resolved position.
    for(const post of signalPlan(f,tile.fs,tile.junctions)){
      if(tile.owns(post.p)&&!tile.solids.some(o=>segDist2(post.p,o.a,o.b)<(.48+o.r)**2))
        lamp(tile,post.p,post.u,id,post)
    }
    return
  }
  if(t.highway==='motorway_junction'||t.highway==='stop'||t.place&&t.place!=='country'){
    ;(tile.signs??=[]).push(f)
    return
  }
  if(!tile.owns(p)){
    // Across a seam the neighbour paints its part of a bus platform.
    if(t.highway==='bus_stop'&&streetFixtures(tile)?.plate&&inside(p,pad(tile.box,5)))stop(tile,p,align(tile,p).u,f,true)
    return
  }
  if(f.ramp)return droppedKerb(tile,f)
  if(f.cycleSign)return cyclePost(tile,f)
  if(f.bikeStand)return bicycleStand(tile,f)
  const m=tile.base,y=tile.h(p),r=random(hash(id,tile.seed))
  if(t.railway==='switch'&&f.approach){
    // These blades converge along the surveyed lead. The actuating rod
    // stays below the wheels and the motor lies outside the running rail.
    const axis=f.approach,q=basis(p,axis)
    for(const side of [-1,1]){
      const a=q(.1,.47*side),b=q(3.6,.68*side)
      tile.near.beam(at(a,tile.h(a)+.084),at(b,tile.h(b)+.084),.046,0x777671,T.metal,4,.019)
    }
    const rod=q(2.77,.37),motor=q(2.77,1.36)
    tile.near.box(rod,tile.h(rod)+.03,.094,.05,2.15,0x474640,T.metal,axis)
    tile.near.box(motor,tile.h(motor),.65,.19,.42,0x504e41,T.metal,axis)
    tile.near.box(motor,tile.h(motor)+.19,.57,.034,.38,0xd6aa45,T.metal,axis)
    return
  }
  if(t.natural==='tree'){
    tree(tile,p,id,parseFloat(t.height)||r(6,11),t.leaf_type==='needleleaved'?'pine':'broad')
    return
  }
  if(t.entrance||t.shop||t.highway==='crossing'||t.highway==='turning_circle')return
  const {u,v}=align(tile,p)
  if(t.highway==='bus_stop')stop(tile,p,u,f)
  else if(t.amenity==='bench')bench(tile,p,u,id)
  else if(t.amenity==='fountain')fountain(tile,p,f)
  else if(t.man_made==='lighthouse')harbourLight(tile,f)
  else if(t.man_made==='tower')tower(m,p,y,+t.height||60,u)
  else if(t.man_made==='crane'){
    const h=+t.height||31
    m.pole(p,y,h,.95,0x9d7036,T.rust)
    m.box(p,y+h,3,3,3,0x8c622f,T.rust,u)
    m.box(add(p,u,7),y+h+3,31,1.42,1.42,0xbd8132,T.metal,u,true)
    m.pole(add(p,u,21),y+h-11,15,.06,0x423d36,T.metal)
  }
  else if(t.railway==='station'||t.railway==='subway_entrance'||t.railway==='platform'||t.amenity==='ferry_terminal')terminal(tile,f,p,u,v)
  else if(t.barrier){
    const d=(+t.width||3)*.5
    for(const s of [-1,1])m.box(add(p,u,s*d),y,.5,2.36,.5,0x898376,T.brick,u)
  }
  else if(t.natural==='peak'){
    m.pole(p,y,2.71,.053,0x4f5450,T.metal)
    m.box(p,y+1.89,2.79,.78,.15,0x3d5042,T.metal,u,true)
    for(const s of [-1,1])tile.label(add(p,v,s*.084),u,y+1.93,2.71,.71,t.name||t.ref||'STOP',0x2d453e,s)
  }
  else if(t.tourism==='artwork'){
    m.pole(p,y,1.36,.87,0xa79e88,T.slab,6)
    for(let i=0;i<3;i++)m.beam(at(p,y+1),at(add(p,dir(i*2),1),y+4.1),.38,0x547065,T.metal,5,.17)
  }
  else if(!tile.blocks.some(f=>f.tags.building&&inShape(p,f))&&(t.name||t.amenity)){
    crate(tile,p,u,y);tile.loot(id,p,y+.7,'crate',t.name||'Supply crate')
  }
}
function sport(tile,f,p,u){
  const m=tile.base,y=tile.h(p),t=f.tags
  if(t.leisure==='playground'){
    for(const i of [-1,1])for(const j of [-1,1])m.beam(at(basis(p,u)(i*2.5,j),y),at(add(p,u,i*2.5),y+3),.077,0xb65e37,T.metal)
    m.beam(at(add(p,u,-2.5),y+3),at(add(p,u,2.5),y+3),.091,0x365f60,T.metal)
    for(const i of [-1,1]){
      const q=add(p,u,i)
      m.box(q,y+.54,.72,.086,.38,0x395451,T.metal,u,true)
      for(const j of [-1,1])m.pole(add(q,u,.3*j),y+.59,2.4,.016,0x575a52,T.metal)
    }
    return
  }
  for(const i of [0,2]){
    const c=middle(f.p[i],f.p[(i+1)%f.p.length]),h=tile.h(c)
    if(t.sport==='basketball'){
      m.pole(c,h,3.6,.076,0x4f5552,T.metal)
      m.box(c,h+3.2,1.7,1,.11,0xeae2ca,T.slab,u,true)
    }else if(t.sport==='tennis'){
      const a=middle(f.p[0],f.p[3]),b=middle(f.p[1],f.p[2])
      m.wall(a,b,y,.95,0x5e6053,T.metal)
    }else{
      for(let j of [-1,1])m.pole(add(c,u,j*3.6),h,2.4,.066,0xd4d2c2,T.metal)
      m.box(c,h+2.4,7.28,.13,.13,0xd4d2c2,T.metal,u,true)
    }
  }
}
export function siteFeature(tile,f){
  if(f.circle)return urbanRoundabout(tile,f)
  if(f.rotary)return terminalRoundabout(tile,f)
  const t=f.tags,m=tile.base,id=f.id
  if(f.kind==='line'||f.p.length<3)return
  const p=centroid(f.p),u=unit(sub(f.p[1],f.p[0])),r=random(hash(id,tile.seed))
  if(t.landuse==='military'){
    const ring={...f,p:[...f.p,f.p[0]]}
    segments(ring,pad(tile.box,6),(a,b,u,v,s,e)=>{
      for(let k=Math.ceil(s/6)*6;k<e;k+=6){
        const x=add(a,u,k)
        if(!tile.owns(x))continue
        m.pole(x,tile.h(x),2.4,.094,0x575b4c,T.metal)
        if(k%54===0)barrier(tile,x,u,id)
      }
    })
  }
  if(t.landuse==='farmland'||t.landuse==='vineyard'||t.landuse==='orchard'||t.landuse==='allotments'){
    const d=t.landuse==='orchard'?10:5
    const grain=t.landuse==='farmland'&&fieldCode(f,tile.seed)<120
    for(let x=Math.ceil(tile.box[0]/d)*d;x<tile.box[2];x+=d)for(let z=Math.ceil(tile.box[1]/d)*d;z<tile.box[3];z+=d){
      const a=[x,z]
      if(!inShape(a,f)||tile.blocks.some(g=>inShape(a,g)))continue
      // A paved-over crop still consumes the same draws. Preserve the
      // harvest and plant variation everywhere else along the row.
      const paved=onApron(tile,a)
      if(d===10&&!paved){
        if(!tree(tile,a,id+x+'/'+z,4.1,'broad',true))continue
      }else if(!cropSpace(tile,a,d===10?4.1:6))continue
      else if(d!==10&&t.landuse!=='farmland')bush(tile,a,r,1.16)
      if(r()<.044&&!paved){
        const key=id+'/'+x+'/'+z
        tile.loot(key,a,tile.h(a)+.36,'crops','Gather crops',null,{gathering:fieldHarvest(f,tile.seed,key,grain)})
        if(t.landuse==='farmland'&&!f.polder)(tile.harvest??=[]).push({p:a,f,id:key})
      }
    }
  }
  if(t.leisure==='playground'&&russianSwings(tile,f,p,u))return
  if(!tile.owns(p))return
  const y=tile.h(p)
  if(t.amenity==='fountain')fountain(tile,p,f)
  if(t.leisure==='playground'||t.leisure==='pitch'&&f.p.length>=4)sport(tile,f,p,u)
  if(t.man_made==='column'&&f.site?.endsWith('/observation_tower'))return towerPlinth(tile,f)
  if(t.historic==='monument'||t.man_made==='column'){
    const height=+t.height||8
    m.poly(f.p,y+.13,0x978777,T.slab)
    m.pole(p,y,height*.21,3.6,0x958b75,T.slab,8,3)
    m.pole(p,y+height*.2,height*.8,2.21,0xabb0a3,T.slab,8,1.18)
    tile.solid(p,p,y,height,null,2.83)
  }
  if(t.amenity==='parking'){
    if(forecourt(tile,f,r))return
    const q=basis(p,u)
    for(let i=-4;i<=4;i++){
      const a=q(i*3.3,0)
      if(r()<.67&&rect(a,u,3.1,5.4).every(pt=>inShape(pt,f)))placeCar(tile,a,normal(u),id+i,r,r()<.24)
    }
  }
}
