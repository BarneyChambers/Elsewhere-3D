import {vehicleLine} from '../stock/transport.js'
import {cyclePlan} from './plan.js'
import {parkSide,bikeBounds,restAngle} from './balance.js'
import {carBounds} from '../range.js'
import {inBay} from '../garage-space.js'
import {add,dist2,facing,hash,heading,normal,random,rect} from '../geo.js'
import {bodyContact} from '../body-contact.js'
import {buildOrder,orderVehicle} from '../coach/catalogue.js'
import {motorbikes,bicycles} from './catalogue.js'

const errands=['citybike','mixte','commute','roadcycle','mountain','utility','folding','tourcycle','bmx','beach','fixed','gravel']
const town=['scooter','cafe','naked','moped','streetfighter','postie','standard','superbike','delivery','cub','chopper','bobber','electric','maxiscooter','mod','tourer']
const country=['adventure','dualsport','enduro','mx','scrambler','expedition','boxer','trials','dualsport','dispatch']
const solo=motorbikes.filter(t=>!t.flags.includes('side'))

// Each pitch owns a private seed. These are reservations, kept out of the
// car survey and holiday traffic until both have finished placing vehicles.
export function reserveCycle(tile,ref,p,u,basket,trail=false,wide){
  const seed=tile.seed+'/rider/'+ref
  const r=random(hash(seed))
  const pedal=basket||r()<(trail?.31:.377)
  const regular=basket?['citybike','citybike','utility','mixte','commute','folding']:
    pedal?trail?['mountain','gravel','bikepack','trailcycle']:errands:trail?country:town
  const key=r()<.827?r.pick(regular):r.pick(pedal?bicycles:solo).key
  const order=buildOrder(seed,key)
  if(basket&&key!=='cargo'&&key!=='baker')order.spec={cargo:6}
  const v={...orderVehicle(order,'bike/'+order.stamp),p,y:tile.h(p),yaw:heading(u)}
  if(basket)v.basket=ref
  const pitches=tile.cyclePitches??=[]
  // The chair sits outboard, away from traffic. Keep the original single
  // bike as a fallback until the final tree, furniture and parking survey.
  const chance=random(hash(seed+'/sidecar'))
  let outfit
  if(!pedal&&chance()<(trail?.14:.071)&&wide?.()){
    const second=buildOrder(seed,chance()<(trail?.72:.36)?'outfit':'sidecar')
    outfit={...orderVehicle(second,'bike/'+order.stamp),p,y:v.y,yaw:v.yaw}
  }
  pitches.push({v,u,outfit,order})
}

export function parkCycles(tile,out){
  if(!tile.cyclePitches)return
  const cycles=[],parked=[]
  const taken=[],cars=[...tile.vehicles,...tile.wrecks]
  // The end of a parked estate can be more than two metres from its
  // centre. Use the same oriented clearances as a garage parking bay.
  const occupied=(b,bay,trailer=false)=>{
    if(dist2(b.p,bay.p)>6.9**2)return false
    const {w,d}=trailer?{w:5.38,d:2.69}:carBounds(b)
    return inBay(bay,b.p,b.u||facing(b.yaw??0),w,d)
  }
  const clear=(v,u,p,chair=false,bounds)=>{
    const center=bounds?add(p,normal(u),bounds.offset):chair?add(p,normal(u),.46):p
    const half=bounds?bounds.d*.5:chair?1.132:.594
    if(!tile.owns(p)||taken.some(b=>b.v!==v&&dist2(b.p,center)<(chair||b.chair?3.43:2.69)**2))return false
    const bay={p:center,u:normal(u),out:u,width:2*half,d:2.88}
    if(cars.some(b=>occupied(b,bay))||out.caravans?.some(b=>occupied(b,bay,true)))return false
    if(tile.scenery.some(b=>dist2(b.p,center)<(chair?1.93:1.29)**2))return false
    if(tile.solids.some(s=>s.y+s.h>v.y+.086&&s.y<v.y+1.93&&bodyContact(center,u,s,1.44,half)))return false
    if(!rect(center,u,2.88,2*half).every(q=>(!chair||tile.owns(q))&&Math.abs(tile.h(q)-v.y)<.38))return false
    taken.push({p:center,chair,v})
    return true
  }
  for(const {v,u,outfit,order} of tile.cyclePitches.sort((a,b)=>Number(!!b.v.basket)-Number(!!a.v.basket))){
    if(outfit&&clear(outfit,u,outfit.p,true)){cycles.push(outfit);continue}
    const candidates=[v.p]
    if(v.basket)for(const sign of [1,-1]){
      candidates.push(add(v.p,u,sign*1.52),add(v.p,normal(u),sign*.37))
    }
    const p=candidates.find(p=>clear(v,u,p))
    if(p){
      const bike={...v,p,y:tile.h(p)}
      cycles.push(bike)
      const side=parkSide(v)
      if(side)parked.push({bike,v,u,side,order})
    }
    else if(v.basket){
      // Rare obstructed pitches still carry their original searchable loot.
      tile.prop('box',v.p,u,v.y,0x95764c,0,.64)
      tile.loot(v.basket,v.p,v.y+.28,'bag','Bicycle basket',undefined,{roadStock:vehicleLine(v)})
    }
  }
  // Reserve the space occupied by the fallen frame only after choosing
  // all pitches. No tile load order or nearby player changes the result.
  for(const {bike,v,u,side,order} of parked){
    const plan=cyclePlan(order)
    for(const sign of [side,-side]){
      const tip=restAngle(plan,sign)
      const {offset,d}=bikeBounds(plan,tip)
      const span=2*offset+sign*(d+1.418)
      // Leave space at the bars for a survivor to crouch and lift.
      const bounds={d:Math.abs(span)*.5+.49,offset:span*.25-sign*.245}
      if(clear(v,u,bike.p,true,bounds)){bike.tip=tip;break}
    }
  }
  if(cycles.length)out.cycles=cycles
}
