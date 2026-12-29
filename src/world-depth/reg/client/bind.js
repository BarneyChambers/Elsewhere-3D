import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {receiveCompileRegions} from './receive.js'

// This is a hint for a player already standing at the reservation. Keep
// the unrevealed plots and the actual turn sequence inside the survey.
function returnHint({cells,access},route){
  const back=route.map(i=>cells[i]).concat(access.path.slice(0,-1).reverse())
  const [[x,z],[a,b]]=back
  const heading=a>x?'east':a<x?'west':b>z?'south':'north'
  let metres=0
  for(let i=1;i<back.length;i++){
    const [u,v]=back[i-1],[p,q]=back[i]
    metres+=Math.hypot(p-u,q-v)
  }
  return Object.freeze({heading,metres,road:access.road!==null})
}

// Only the atlas can reserve a district. A connected reservation does not
// certify that a player can walk the approach, enter a building or return.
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
