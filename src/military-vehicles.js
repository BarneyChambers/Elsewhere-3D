import {buildOrder,orderVehicle} from './coach/catalogue.js'
import {heading} from './geo.js'
import {schemes} from './paint-range.js'

// Standardised service bodies. Keep the complete coach stamp in the vehicle
// ID so a saved truck, a remote driver and the vehicle book agree on fittings.
// The stroke of each axle, door and lamp then comes from the live coach.
function order(name,key,scheme,profile){
  return {...buildOrder(name,key,scheme),spec:{history:7,profile,metal:4}}
}
const fleet={
  troop:order('MX-6 Troop','convoy',7,4),
  power:order('MX-6 Power','convoy',13,1),
  carrier:order('MX-4 Sentinel','military',16,1),
  forklift:order('MX-2 Loader','forklift',20,2)
}
export const generatorStamp=fleet.power.stamp

// Each bay keeps its own cargo identity even after another vehicle parks
// there. Deterministic positions are independent of the order tiles load in.
export function militaryVehicle(tile,p,y,forward,kind){
  const id='mx/'+kind+'/'+Math.round(p[0])+','+Math.round(p[1])
  const car=orderVehicle(fleet[kind],id)
  Object.assign(car,{p,y,yaw:heading(forward),parked:true,military:kind,
    paint:schemes[car.scheme].body,trail:kind!=='forklift'})
  // Identify the generated bay even after a driver crosses a sector.
  if(tile.key!=null)car.owner=tile.key
  tile.vehicles.push(car)
  return car
}
