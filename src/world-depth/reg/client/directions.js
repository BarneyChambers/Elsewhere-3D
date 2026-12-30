import {requestRoute,recoverRoute} from './home.js'
import {checkDistrictGuide} from '../../id/client/check-districts.js'

// Worker and room use precisely the same measured, permission-checked
// survey as the personal footprints. No site ID, unvisited role, private
// position or permission to enter a future building crosses this boundary.
export function districtDirections(world,task,authority){
  const checked=checkDistrictGuide(world,task,authority)
  if(!checked)return null
  const {survey,answer}=checked,{known,here}=answer
  const roles=new Set(known)
  if(here)roles.add(here)
  if(!roles.size)return answer
  const {planKey,region,language,reservations}=survey
  const rows=[]
  for(const row of reservations){
    const {destination:{role,countyFunction},width,returnHint,reservationEligible,travelEligible}=row
    if(!roles.has(role))continue
    if(!reservationEligible||travelEligible||!returnHint)return null
    if(task.id!==undefined){
      const reply=requestRoute(row,task,authority)
      if(!reply||reply.status==='waiting')return null
    }
    if(known.includes(role)){
      const host=authority==='host'
      const recovered=recoverRoute(row,world,host?task.actor??'host':'worker',host?'reconnect':'reload')
      const view=recovered?.view
      if(!view||view.region!==region||view.language!==language||view.siteId!==row.destination.siteId||
        view.role!==role||view.countyFunction!==countyFunction||view.width!==width||
        view.eligible!==reservationEligible||view.travelEligible!==travelEligible||
        view.metres!==returnHint.metres||(view.road!==null)!==returnHint.road)return null
      rows.push({role,countyFunction,width,reservationEligible:view.eligible,travelEligible:view.travelEligible,
        heading:returnHint.heading,metres:view.metres,road:view.road!==null})
    }else rows.push({role,countyFunction,width,reservationEligible,travelEligible,...returnHint})
  }
  if(rows.length!==roles.size)return null
  return {...answer,guide:{planKey,region,language,rows}}
}
