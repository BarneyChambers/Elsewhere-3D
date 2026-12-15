import {companies} from './companies.js'
import {dist2,hash,random} from './geo.js'

// Converted wrecks swap the van and pickup in the source model order.
// Trucks and vans carry most commercial traffic. The vehicle id, its
// original neighbours and the seed are the only inputs to the manifest.
const roadShare=[.066,.184,.684,.438]
const wreckShare=[.044,.103,.217,.406]
const likely=[
  [4,4,7,3,1,5],[1,4,3,7,5,0],[0,1,2,3,4,5,5,6,6,7],[0,0,2,2,5,6,7]
]
export function assignFleet(tile){
  const nearby=tile.rooms.filter(r=>r.company!=null)
  const branded=new Map()
  const assign=(v,wreck)=>{
    const r=random(hash(v.id+'/freight',tile.seed))
    if(r()>=(wreck?wreckShare:roadShare)[v.model])return
    const model=wreck&&v.model>1?5-v.model:v.model
    const local=nearby.filter(s=>dist2(v.p,s.door)<82**2)
    const room=r()<.674&&r.pick(local)
    v.operator=room?.company??r.pick(likely[model])
    if(wreck)branded.set(v.id,v.operator)
  }
  for(const v of tile.vehicles)assign(v,false)
  for(const v of tile.wrecks)assign(v,true)
  if(branded.size)for(const f of tile.containers){
    if(!branded.has(f.id)||f.kind!=='car')continue
    Object.assign(f,shipment(branded.get(f.id)))
  }
}
export function shipment(operator,otherwise='Car boot'){
  const shop=companies[operator]
  return shop?{operator,name:shop.name+' · '+shop.crate}:{name:otherwise}
}
export function deliveryStock(f,stock,seed){
  const shop=companies[f.operator]
  if(!shop||f.kind!=='car')return
  const r=random(hash(f.id+'/dispatch',seed))
  stock(r.pick(shop.stock))
  if(f.vehicle||r()<.568)stock(r.pick(shop.products))
}

// The initial freight is part of the vehicle's mass even before the first
// transfer. Searching or painting a vehicle later never rerolls the cargo.
export function manifest(v){
  return {id:'boot/'+v.id,vehicle:v.id,kind:'car',storage:true,operator:v.operator}
}
export function loadCargo(g,v){
  const f=manifest(v)
  if(Object.hasOwn(g.cache,f.id))return g.checkStorage(f.id)
  g.stockContainer(f)
  v.sealed=true
}
