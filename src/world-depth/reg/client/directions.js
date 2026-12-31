import {routeDirections} from './home.js'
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
    const {role}=row.destination
    if(!roles.has(role))continue
    const directions=routeDirections(row,world,task,authority,known.includes(role))
    if(!directions)return null
    rows.push(directions)
  }
  if(rows.length!==roles.size)return null
  return {...answer,guide:{planKey,region,language,rows}}
}
