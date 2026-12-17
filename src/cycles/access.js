import {add,normal,dist2,hash,roll,facing} from '../geo.js'
import {coachPlan} from '../coach/plan.js'
import {inGarage} from '../garage-space.js'
import {fuelPercent} from '../petrol.js'
import {carName} from '../motor-record.js'
import {isPedal} from './catalogue.js'

export function luggageName(p){
  return p.has('crate')?'Cargo box':p.kit.cargo==='Front basket'?'Bicycle basket':p.kit.panniers?'Panniers':
    p.kit.trunk?'Top case':p.sidecar?'Sidecar':p.kit.cargo==='Roll'?'Luggage roll':p.pedal?'Saddle bag':'Under seat'
}
export function bikePrompt(v){
  const p=coachPlan(v)
  if(!v.hp)return 'Disabled · '+carName(v)
  const label=p.pedal?p.gears===1?p.fixed?'Fixed gear':'Single speed':p.gears+' gears':
    fuelPercent(v)+(p.electric?'% charge':'% fuel')
  return (!p.pedal&&!v.fuel?p.electric?'Flat battery':'Empty tank':v.tip?'Pick up & ride':'Ride')+'  ·  '+carName(v)+'  ·  '+label
}
export function integrateCycles(g,d){
  for(const v of d.cycles||[]){
    if(g.vehicles[v.id])continue
    const key='boot/'+v.id
    // Pre-bike saves remember stationary baskets by their original street
    // id. Move both the inventory and the expiry clock only once.
    if(v.basket)for(const table of [g.cache,g.storedExpiry]){
      if(Object.hasOwn(table,v.basket)&&!Object.hasOwn(table,key)){
        table[key]=table[v.basket]
        delete table[v.basket]
      }
    }
    g.vehicles[v.id]={...v,generated:true,owner:d.key,type:'car',u:facing(v.yaw),
      fuel:isPedal(v)?100:32+roll(hash(v.id),17)*52,hp:100,v:0}
  }
}

// Try both sides, then the ends. Never let a wall turn getting off a
// bicycle into a shortcut into a locked building or onto another floor.
export function dismount(g,v,passenger=false){
  const a=g.space,p=coachPlan(v),side=normal(v.u),room=a.room(v.p,v.y)
  const garage=inGarage(room,v.p)?room:null
  const sites=passenger?[[p.seatX,p.w+.57],[p.F+.62,p.sideZ],[p.R-.62,p.sideZ]]:
    [[p.seatX,-p.left-.57],[p.seatX,p.w+.57],[p.R-.62,0],[p.F+.62,0]]
  for(const [x,z] of sites){
    const target=add(add(v.p,v.u,x),side,z)
    const spot=a.safeSpot(target,.37,true,1.2,garage,v.y)
    if(!spot||dist2(spot,v.p)>(p.L+.53)**2)continue
    if(a.cast(v.p,v.y+.731,spot,a.ground(spot,v.y)+.731,.236,v.id)>.977)return spot
  }
}
