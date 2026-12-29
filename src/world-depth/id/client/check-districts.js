import {homeRegions} from '../../reg/client/home.js'
import {validDistrictStops,footPosition} from './visited.js'

// Use only the atlas owner's measured anchors. A nearby service, sign or
// an old map marker cannot award a visit or reopen a moved destination.
export function checkDistrictGuide(world,{stops,foot,barriers,access},authority='worker'){
  if(!validDistrictStops(stops,world?.seed)||foot!==null&&!footPosition(foot))return null
  const survey=homeRegions(world,authority,barriers,access)
  if(!survey?.ok||survey.planKey!==stops.planKey)return null
  const known=[]
  let here=null
  for(const {destination:{at:[x,y,z],role}} of survey.reservations){
    const within=p=>p&&Math.hypot(p[0]-x,p[2]-z)<=2&&Math.abs(p[1]-y)<=.23
    const recorded=stops.rows.find(row=>row.role===role)
    if(within(recorded?.at))known.push(role)
    if(within(foot)){
      if(here)return null
      here=role
    }
  }
  return Object.defineProperty({answer:{known,here}},'survey',{value:survey})
}

export function checkDistricts(world,task,authority){
  return checkDistrictGuide(world,task,authority)?.answer??null
}
