import {World} from '../../../../Elsewhere/src/world.js'
import {requiredRoles} from '../../../../Elsewhere/src/world-depth/reg/contract.js'
import {Game} from '../../../game.js'
import {Land} from '../../../tiles.js'
import {validDistrictBarriers,validDistrictAccess} from '../../id/client/visited.js'
import {hash} from '../../../../Elsewhere/src/math.js'
import {coastalCeiling} from '../../../../Elsewhere/src/geography.js'
import {resolveRole as lookup} from '../../../../Elsewhere/src/world-depth/resolve.js'
import {readResolveRole} from '../../../../Elsewhere/src/world-depth/id/owner/read.js'
import {eligibleResolveRole} from '../../../../Elsewhere/src/world-depth/id/owner/eligible.js'
import {reservePublicAccess,commitPublicAccess} from './access.js'
import {bindCompileRegions} from './bind.js'
import {homeCensus,homePair,homeRegionRequest} from './census.js'

export {homeRegionRequest}

// Never publish partial picks. Keep a single completed reservation and
// one separate adjustment to a changed approach in each native World.
const surveys=new WeakMap(),adjustments=new WeakMap()

// Reconstruct the same nine native sectors in the worker. Only durable
// ground collisions are added. No client can nominate a site or a grant.
function loadGround(barriers){
  return (world,site,tiles)=>{
    const land=new Land(world)
    const game=new Game({seed:world.seed,p:site.p.slice(),centre:world.home.p,town:world.home.name,yaw:0},
      {mode:'explore',nonce:0,testKit:false})
    game.integrateRing(tiles.map(([i,j])=>land.generate(i,j,0,game.mode,'coarse',game.nonce)))
    game.structures=barriers.map(([x,y,z,u,v,w,d,h])=>({p:[x,z],u:[u,v],y,w,d,h}))
    game.reindex()
    return game
  }
}

export function homeRegions(world,authority='worker',barriers,grant){
  if(!(world instanceof World))return null
  try{
    if(!validDistrictBarriers(barriers))return {ok:false,reason:'invalid_sample',field:'barriers'}
    const base=surveyHome(world,authority)
    if(!base.ok||!barriers?.length)return base
    // Do this before reading a cached adjustment, even on identical ground.
    if(!validDistrictAccess(grant,base.planKey)||grant.eligibility.permissions[0]!==world.home.id)
      return {ok:false,reason:'no_eligible_settlement',field:'context.eligibility'}
    return surveyHome(world,authority,base,barriers,grant)
  }catch{
    adjustments.delete(world)
    surveys.delete(world)
    return {ok:false,reason:'invalid_sample',field:'context.world'}
  }
}

function surveyHome(world,authority,base,barriers,grant){
  const refuse=(reason,field)=>({ok:false,reason,field})
  if(authority!=='worker'&&authority!=='host')return refuse('invalid_consumer','authority')
  const census=homeCensus(world)
  if(!census.ok)return census
  const {planKey,language,region}=census,settlement=world.home.id
  if(world.lakeStage!=='current'||world.s!==hash(world.seed))return refuse('version_conflict','world')
  if(Object.hasOwn(world,'roleSource'))return refuse('missing_provider','world.roleSource')
  const active=Object.hasOwn(world,'worldPlan')
  if(active&&(world.worldPlan?.key!==planKey||world.worldPlan.seed!==world.seed||world.worldPlan.version!==1))
    return refuse('version_conflict','world.worldPlan')
  const cache=base?adjustments:surveys,key=base?JSON.stringify([authority,grant.state.revision,barriers]):''
  const prior=cache.get(world)
  // The cache is local to an immutable World. An attached live manifest
  // needs its own policy and address checks on every read.
  if(!active&&prior?.key===key&&prior.survey.planKey===planKey&&prior.survey.settlement===settlement&&
    prior.survey.language===language&&prior.survey.region===region)return prior.survey
  const pair=homePair,state=base?grant.state:{planKey},request=homeRegionRequest(world)
  const identities=new Map()
  function resolveRole(previous,input,owner){
    const service={...owner,world,lookup}
    const answer=readResolveRole(previous,input,service)
    if(!answer.ok)return answer
    if(active){
      const allowed=eligibleResolveRole(previous,input,{...service,plan:world.worldPlan})
      if(!allowed.ok)return allowed
      if(allowed.receipt.siteId!==answer.receipt.siteId||
        allowed.receipt.at.some((n,i)=>n!==answer.receipt.at[i]))
        return {ok:false,next:previous,events:[],reason:'binding_conflict',receipt:{field:'world.worldPlan'}}
    }
    identities.set(input.role,answer.receipt)
    return answer
  }
  // Keep the exact identity supplied through the atlas allocator. No
  // independent site index, nearest-feature match or saved grant.
  const options={world,seed:world.seed,pair,coastalCeiling,resolveRole}
  let result
  if(base){
    result=commitPublicAccess(state,request,{...options,eligibility:grant.eligibility},loadGround(barriers))
  }else result=reservePublicAccess(state,request,options)
  if(!result.ok)return refuse(result.reason,result.receipt.field)
  if(identities.size!==requiredRoles.length)return refuse('missing_required_role','input.coverage')
  const {county,origin,extensions,cells,access,addresses,pitch,expansion}=result.receipt
  const reservations=[]
  for(const role of requiredRoles){
    const identity=identities.get(role)
    if(!identity)return refuse('missing_required_role','input.coverage')
    const resolution={planKey,schema:1,role,county,language,origin,region,at:identity.at,
      extensions,cells,access,addresses,pitch:pitch??null,expansion:expansion??null}
    const bound=bindCompileRegions(state,{schema:1,result,identity},
      {seed:world.seed,pair,role,request,resolution,settlement})
    if(!bound.ok)return refuse(bound.reason,bound.receipt.field)
    const row=bound.receipt
    if(row.planKey!==planKey||row.region!==region||row.language!==language||
      row.destination.role!==role||row.destination.surface!=='ground'||row.destination.level!==0||
      !row.reservationEligible||row.travelEligible)return refuse('binding_conflict','destination')
    reservations.push(row)
  }
  const survey=Object.freeze({ok:true,planKey,region,language,settlement,reservations:Object.freeze(reservations)})
  if(!active)cache.set(world,{key,survey})
  return survey
}
