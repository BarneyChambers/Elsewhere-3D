import {World} from '../../../../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {coastalCeiling} from '../../../../Elsewhere/src/geography.js'
import {resolveRole} from '../../../../Elsewhere/src/world-depth/id/contract.js'
import {checkRegionRequest,countyFunctions,requiredRoles} from '../../../../Elsewhere/src/world-depth/reg/contract.js'
import {viewWorldKey} from '../../../../Elsewhere/app/view-link.js'
import {gameFormat} from '../../../saves.js'

// The survey extent encloses the generated capital, not a political border.
export const homePair=Object.freeze({game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID})

export function homeRegionRequest(world){
  const {id,p,r}=world.home
  const [x,z]=p.map(n=>Math.round(n)||0),h=Math.ceil(r)
  return {county:id+'/county',functions:countyFunctions,terrain:['ground','terrace','deck'],
    language:world.languageAt(x,z).code,settlements:[id],coverage:requiredRoles,
    borders:[[[x-h,z-h],[x+h,z-h],[x+h,z+h],[x-h,z+h],[x-h,z-h]]]}
}

// Sector generation needs only the checked census. Never compile a second,
// unmeasured address book here, including when the physical survey itself
// happens to generate the capital sector.
export function homeCensus(world){
  if(!(world instanceof World))return null
  if(world.generatorId!==GENERATOR_ID)return {ok:false,reason:'version_conflict',field:'world.generatorId'}
  try{return checkedCensus(world)}
  catch{return {ok:false,reason:'invalid_sample',field:'context.world'}}
}

function checkedCensus(world){
  const {seed}=world,state={planKey:viewWorldKey(seed)}
  const result=checkRegionRequest(state,homeRegionRequest(world),{world,seed,pair:homePair,coastalCeiling,resolveRole})
  if(!result.ok)return {ok:false,reason:result.reason,field:result.receipt.field}
  const {language,region,planKey}=result
  return {ok:true,planKey,language,region}
}
