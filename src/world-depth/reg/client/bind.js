import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {receiveCompileRegions} from './receive.js'

// This is a hint for a player already standing at the reservation. Keep
// the unrevealed plots and the actual turn sequence inside the survey.
function returnHint({cells,access},route){
  // Walk the two verified sections in place. Every district shares
  // the last section, from the return cell back to the entrance.
  const [x,z]=cells[route[0]],[a,b]=cells[route[1]]
  const heading=a>x?'east':a<x?'west':b>z?'south':'north'
  let metres=0,previous=cells[route[0]]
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
// Bind a plot reservation, never approval for a walk. The Field Map
// compares the navigation revision at dispatch and reply even on an
// empty approach. A later visit must establish its own clear route.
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
