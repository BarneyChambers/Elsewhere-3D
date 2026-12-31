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
import {intentCompileRegions} from './intent.js'
import {receiveCompileRegions} from './receive.js'
import {bindCompileRegions} from './bind.js'
import {syncCompileRegions} from './sync.js'
import {secondaryCompileRegions} from './secondary.js'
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
    // Keep this immutable plan private. Later map requests must still
    // resolve the same location through the native ID owner.
    const read=()=>{
      if(world.lakeStage!=='current'||Object.hasOwn(world,'roleSource')||
        Object.hasOwn(world,'worldPlan')!==active)return null
      const live=active?world.worldPlan:owner.plan
      if(live?.key!==planKey||live.seed!==world.seed||live.version!==1)return null
      const allowed=eligibleResolveRole(previous,input,{...service,plan:live})
      return allowed.ok?readResolveRole(previous,input,{...service,plan:live}):null
    }
    identities.set(input.role,{identity:answer.receipt,read})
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
    const {identity,read}=identities.get(role)??{}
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
    const context={seed:world.seed,pair,role,request,resolution}
    if(!retainRoute(world,row,state,context,{schema:1,result,identity},read))
      return refuse('binding_conflict','source')
    reservations.push(row)
  }
  const survey=Object.freeze({ok:true,planKey,region,language,settlement,reservations:Object.freeze(reservations)})
  if(!active)cache.set(world,{key,survey})
  return survey
}

// Only the survey can attach a source to a private reservation. Retain
// its checked decision before the map asks for a separate live reading.
const sources=new WeakMap()

function retainRoute(world,row,saved,context,envelope,read){
  const {ok,reason,receipt}=receiveCompileRegions(saved,envelope,context)
  if(!ok||receipt.destination.siteId!==row.destination.siteId)return
  // The live delivery must not be able to rewrite what the owner measured.
  const retained=structuredClone({saved,context})
  sources.set(row,{...retained,world,result:envelope.result,read,outcome:{ok,reason,receipt},journals:new Map()})
  return true
}

function acknowledge(source,state,context,command=state.pending){
  const {read,result,outcome}=source
  const observation={command:structuredClone(command),outcome}
  const current=read()
  if(!current?.ok)return null
  return intentCompileRegions(state,{kind:'ack',id:command.id},{...context,
    observation,reply:{command,envelope:{schema:1,result,identity:current.receipt}}})
}

// One correlation per transport request and verified role. Never pass
// the journal, request or the authoritative address to the player.
export function requestRoute(row,{id,foot},authority='worker'){
  const source=sources.get(row)
  if(!source||!Number.isSafeInteger(id)||id<0||!['worker','host'].includes(authority))return null
  const {saved,outcome,journals}=source
  // Each transport owns its own increasing request numbers. Keep the
  // previous response for a late delivery, including when we had to
  // finish a pending read on the way to a new request.
  function remember(next){
    const kept=next.history.length>2?{...next,history:next.history.slice(-2)}:next
    journals.set(authority,kept)
    return kept
  }
  const context={...source.context,payer:authority}
  const key=authority+'/'+id+'/'+context.role
  const trigger={kind:foot?'interaction':'refresh',id:key,expectedRevision:saved.revision??0}
  let state=journals.get(authority)??{saved,pending:null,history:[]}
  const recent=state.history.find(entry=>entry.command.id===key)
  // An old delivery cannot mint a second request after its receipt retires.
  const previous=state.pending??state.history.at(-1)?.command
  if(!recent&&previous&&Number(previous.id.split('/')[1])>id)return null
  if(state.pending&&state.pending.id!==key&&!recent){
    const settled=acknowledge(source,state,context)
    if(!settled?.ok)return null
    state=remember(settled.next)
  }
  const answer=intentCompileRegions(state,trigger,recent?
    {...context,observation:{command:recent.command,outcome}}:context)
  if(!answer.ok)return null
  const {events,receipt}=answer
  if(receipt.status==='replayed'){
    const live=acknowledge(source,state,context,recent.command)
    return live?.ok?{id:key,status:'replayed',events}:null
  }
  journals.set(authority,answer.next)
  const decision=acknowledge(source,answer.next,context)
  if(!decision?.ok)return {id:key,status:'waiting',events}
  remember(decision.next)
  return {id:key,status:decision.receipt.status,events}
}

// A footprint records a visit. Rebuild its guide from the current atlas
// after resolving the owner again. A previous visit cannot acknowledge
// a newly measured approach, even on the same plot.
export function recoverRoute(row,world,actor,action){
  const source=sources.get(row)
  if(!source||source.world!==world||world.seed!==source.context.seed)return null
  const {saved,context,result,read}=source
  const live=read()
  if(!live?.ok)return null
  const record={actor,revision:saved.revision??0,request:homeRegionRequest(world),
    envelope:{schema:1,result,identity:live.receipt}}
  const reply=syncCompileRegions(saved,{action,record},{...context,actor,acknowledged:null})
  return reply.ok?reply.receipt:null
}

// The correlation and the full outcome stay in this worker or host.
// Legacy unnumbered reads still use the retained owner observation.
export function routeDirections(row,world,task,authority='worker',known=false){
  const source=sources.get(row)
  if(!source||source.world!==world)return null
  let outcome=source.outcome
  if(task.id!==undefined){
    const reply=requestRoute(row,task,authority)
    if(!reply||reply.status==='waiting')return null
    const history=source.journals.get(authority).history
    outcome=history.find(entry=>entry.command.id===reply.id)?.outcome
  }
  let view=null
  if(known){
    const host=authority==='host'
    view=recoverRoute(row,world,host?task.actor??'host':'worker',host?'reconnect':'reload')?.view
    if(!view)return null
  }
  const checked=secondaryCompileRegions(row,outcome,view)
  return checked.ok?checked.receipt:null
}
