import {vehicleLine} from './stock/transport.js'
import {isBike} from './cycles/catalogue.js'
import {assignSeries} from './range.js'
import {paintRoll} from './paint-range.js'
import {classics} from './classics.js'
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
// Dealer and second-owner paint choices. Keep at least half the fleet
// in the distinctive colours of each model.
const schemes=[[0,4,6,7],[0,6,7,1],[2,4,7,5],[1,5,3,0],[6,0,4,3],[4,2,1,7]]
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
  // Draw after assignment so existing companies, parcels, road geometry
  // and the map generator's random stream keep their original sequence.
  for(const v of tile.vehicles){
    if(v.model>=4||v.military)continue
    assign(v,false)
    if(v.operator==null){
      const ticket=hash(v.id+'/owner',tile.seed)%1000
      const index=ticket<57?0:ticket<83?1:ticket<187?2:ticket<263?3:ticket<337?4:ticket<471?5:-1
      if(index<0)continue
      v.model=4+index
      const owner=random(hash(v.id+'/finish',tile.seed))
      const trail=classics[index].trail
      if(trail)v.trail=true
      if(owner()<.394){
        v.finish=owner.pick(schemes[index])
        v.livery=owner()<.52?0:index<2||index===5?2:1
      }
      if(owner()<(trail?.48:.138))v.dirt=[.086+owner()*.286,.092+owner()*.271,0,0]
    }
  }
  for(const v of tile.vehicles){
    if(v.military)continue
    assignSeries(v,tile.seed)
    // Preserve company lettering and the original ten factory liveries.
    if(v.variant>=10&&v.operator==null){
      delete v.finish;delete v.livery
      v.scheme=paintRoll(v.id,tile.seed)
    }
  }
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
// Static shells and the same wreck after a collision use identical
// supply IDs and the original salvage body selection.
export function wreckShipment(v){
  return {...shipment(v.operator),roadStock:vehicleLine(v,true)}
}

export const personalCargo=[
  ['reel0','postcard','coins','ticket','flask','roadbook'],
  ['silk','ticket','perfume','slides','coins','soda'],
  ['compass','camera','flask','roadbook','matches','binoculars'],
  ['line','matches','gloves','wire','wrench','scarf'],
  ['postcard','letter','chocolate','slides','reel1','book'],
  ['toolroll','gloves','soda','wire','roadbook','coins']
]
export function cargoFor(f){
  if(f.kind!=='car')return
  const personal=f.vehicle&&personalCargo[f.model-4]
  const shop=Number.isInteger(f.operator)?companies[f.operator]:undefined
  if(personal||shop)return {personal,shop}
}
export const cargoProductChance=.568
export function deliveryStock(f,stock,seed,cargo=cargoFor(f)){
  if(cargo?.personal){
    const packed=random(hash(f.id+'/keepsake',seed))
    stock(packed.pick(cargo.personal))
  }
  const shop=cargo?.shop
  if(!shop)return
  const r=random(hash(f.id+'/dispatch',seed))
  stock(r.pick(shop.stock))
  if(f.vehicle||r()<cargoProductChance)stock(r.pick(shop.products))
}

// The initial freight is part of the vehicle's mass even before the first
// transfer. Searching or painting a vehicle later never rerolls the cargo.
export function manifest(v){
  const common={id:'boot/'+v.id,vehicle:v.id,storage:true,roadStock:vehicleLine(v)}
  if(isBike(v))return {...common,kind:'bag',stockId:v.basket}
  const classic=v.model>=4&&(v.variant==null||v.variant===v.model)
  return {...common,kind:'car',operator:v.operator,...(classic?{model:v.model}:{})}
}
export function loadCargo(g,v){
  const f=manifest(v)
  if(Object.hasOwn(g.cache,f.id))return g.checkStorage(f.id)
  g.stockContainer(f)
  v.sealed=true
}
