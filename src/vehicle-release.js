import {isBike,hasSidecar} from './cycles/catalogue.js'
import {dismount,dismountParty} from './cycles/access.js'
import {emergencyPoint,exitRoute,hasRider} from './vehicle-access.js'
import {resetCar} from './car-impact.js'
import {restoreMount} from './mount-core.js'

// Reuse the actual door or sidecar clearance for a mandatory release.
// The same seat must be safe on disconnect, room save and solo export.
export function releasePosition(g,v,passenger=false,apart,pair=passenger||hasRider(g,v)){
  if(isBike(v)){
    const plan=hasSidecar(v)&&pair&&dismountParty(g,v,null,true)
    if(plan)return passenger?plan.rider.p:plan.p
    const spot=dismount(g,v,passenger,null,apart)
    if(spot)return spot
  }else{
    const plan=exitRoute(g,v,{pair})
    if(plan)return passenger?plan.rider.p:plan.p
  }
  return emergencyPoint(g,v,passenger,apart)
}

export function parkCar(v){
  resetCar(v)
  if(v.mount)restoreMount(v)
  v.headlights=v.highBeam=false
  v.parked=v.modified=true
}
