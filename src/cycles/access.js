import {add,normal,dist2,dot,hash,roll,facing} from '../geo.js'
import {coachPlan} from '../coach/plan.js'
import {inGarage} from '../garage-space.js'
import {fuelPercent} from '../petrol.js'
import {carName} from '../motor-record.js'
import {isPedal} from './catalogue.js'
import {saddleRoute} from './mount.js'
import {freeLanding} from '../vehicle-access.js'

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

// A stand supports a bicycle on this apron, regardless of whether a
// route was planned. An overpass or a vanished stand cannot take it.
export function bicycleParking(g,v){
  if(!isPedal(v))return
  let nearest=2.1**2,stand
  g.space.each(v.p,4.4,s=>{
    if(!s.stand||Math.abs(s.y-v.y)>.68)return
    const d=dist2(v.p,s.stand.p)
    if(d<=nearest){nearest=d;stand=s.stand}
  })
  return stand
}

// Try both sides, then the ends. Never let a wall turn getting off a
// bicycle into a shortcut into a locked building or onto another floor.
export function dismount(g,v,passenger=false,stand,apart){
  const a=g.space,p=coachPlan(v),side=normal(v.u),room=a.room(v.p,v.y)
  const garage=inGarage(room,v.p)?room:null
  const sites=passenger?[[p.seatX,p.w+.57],[p.F+.62,p.sideZ],[p.R-.62,p.sideZ]]:
    [[p.seatX,-p.left-.57],[p.seatX,p.w+.57],[p.R-.62,0],[p.F+.62,0]]
  if(!passenger&&p.sidecar)sites.push(sites.splice(1,1)[0])
  if(!passenger&&stand&&dot(side,stand.out)>0)sites.unshift(sites.splice(1,1)[0])
  for(const [x,z] of sites){
    const target=add(add(v.p,v.u,x),side,z)
    const spot=a.safeSpot(target,.37,true,1.2,garage,v.y)
    if(!spot||dist2(spot,v.p)>(p.L+.53)**2)continue
    if(apart&&dist2(apart,spot)<.81**2)continue
    const y=a.ground(spot,v.y)
    if(Math.abs(y-v.y)>.69||!freeLanding(g,v,spot))continue
    if(!p.sidecar&&!saddleRoute({p:spot,y,yaw:v.yaw,camYaw:v.yaw,space:a},v,true))continue
    if(a.cast(v.p,v.y+.36,spot,y+.36,.256,v.id)>.995&&
       a.cast(v.p,v.y+.731,spot,y+.731,.256,v.id)>.995&&
       a.cast(v.p,v.y+1.18,spot,y+1.18,.256,v.id)>.995)return spot
  }
}

export function dismountParty(g,v,stand,pair){
  const p=dismount(g,v,false,stand)
  if(!p)return null
  if(!pair)return {p}
  const guest=dismount(g,v,true,null,p)
  if(guest)return {p,rider:{p:guest}}
  // The only clear place beside the tub may have been taken by the
  // driver. Reserve it and see if the driver can use a wheel end.
  const seat=dismount(g,v,true)
  const spare=seat&&dismount(g,v,false,stand,seat)
  return spare?{p:spare,rider:{p:seat}}:null
}
