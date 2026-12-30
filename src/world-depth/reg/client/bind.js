import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {receiveCompileRegions} from './receive.js'

// This is a hint for a player already standing at the reservation. Keep
// the unrevealed plots and the actual turn sequence inside the survey.
function returnHint({cells,access},route){
  // Walk the two verified sections in place. Every district shares
  // the last section, from the return cell back to the entrance.
  const [start,next]=route
  const [x,z]=cells[start],[a,b]=cells[next]
  const heading=a>x?'east':a<x?'west':b>z?'south':'north'
  let metres=0,previous=cells[start]
  function step(next){
    metres+=Math.hypot(next[0]-previous[0],next[1]-previous[1])
    previous=next
  }
  for(let i=1;i<route.length;i++)step(cells[route[i]])
  for(let i=access.path.length-2;i>=0;i--)step(access.path[i])
  return Object.freeze({heading,metres,road:access.road!==null})
}

// Only the atlas can reserve a district. A connected reservation does not
// certify that a player can walk the approach, enter a building or return.
// The Field Map and dedicated host recheck the survey at delivery and
// the host checks it again before saving, even on an empty approach.
export function bindCompileRegions(state,input,context){
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:Object.freeze({field})})
  if(context?.pair?.generator!==GENERATOR_ID)return refuse('version_conflict','context.pair.generator')
  const result=receiveCompileRegions(state,input,context)
  if(!result.ok)return result
  const {destination,eligible,route,requiredExtension,...region}=result.receipt
  if(destination.settlement!==context.settlement)return refuse('binding_conflict','context.settlement')
  const reservation=Object.freeze({
    ...region,destination:Object.freeze({...destination,at:Object.freeze(destination.at)}),
    route:Object.freeze(route),requiredExtension:Object.freeze(requiredExtension),
    returnHint:returnHint(input.result.receipt,route),
    reservationEligible:eligible,travelEligible:false
  })
  return {...result,receipt:reservation}
}
