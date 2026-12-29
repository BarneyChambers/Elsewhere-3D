import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {resolveRole as lookup} from '../../../../Elsewhere/src/world-depth/resolve.js'
import {runId} from '../../../saves.js'
import {applyCommand} from '../contract.js'
import {bindApplyCommand} from '../client/bind.js'
import {receiveApplyCommand} from '../client/receive.js'

const source='drop/camp-kit'
const cargo='wall'
const epoch=1

// One generated Explore kit, with a single non-replenishing wall. Only the
// private player owns this command store. A copy inherits a spent claim,
// even if its local save slot changes. No session reads another slot.
function origin(game,tick,gameMs){
  const {seed,nonce,mode}=game
  const world=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const owner=runId({seed,mode,nonce})
  const actor=owner,connection=owner,payer=owner
  const id=JSON.stringify([world,'entity',source,0])
  const target={id,role:source,siteId:source,kind:'pack',source,stock:1,cargo,revision:0,holder:null}
  const grant={connection,actor,payer,roles:[source],eligible:true,capacity:1}
  const state={schema:1,world,mode:'solo',owner,epoch,grants:[grant],target,
    otherTargets:[],worldRevision:0,committed:[]}
  const binding={schema:1,planKey:world,role:source,entity:id,siteId:source}
  const input={id:JSON.stringify([owner,source,0]),actor,world,kind:'pack.take',
    target:id,revision:0,tick,payload:{payer,cargo,count:1}}
  const authority={mode:'solo',owner,epoch,actor,payer,connection,binding,generator:GENERATOR_ID,tick,gameMs}
  const session={generation:epoch,connection,invite:null}
  return {state,context:{input,authority,session,pending:session}}
}

// Reproduce the entire transition, including the original event, on read.
// A spent wall need not still be in the bag. It may have become a building.
// No receipt is inferred from empty stock, and no event is published here.
export function validLocalCamp(game){
  if(!Object.hasOwn(game,'campCommand'))return true
  const next=game.campCommand
  if(game.mode!=='explore'||game.issuedCamp!==true||game.cache?.[source]?.wall!==undefined||
     !Array.isArray(next?.committed)||next.committed.length!==1)return false
  const {event,receipt}=next.committed[0]??{}
  if(!receipt||!Number.isSafeInteger(receipt.tick)||!Number.isSafeInteger(receipt.gameMs))return false
  const {state,context}=origin(game,receipt.tick,receipt.gameMs)
  const result={ok:true,next,events:[event],reason:null,receipt}
  const packet={version:1,id:context.input.id,session:context.session,result}
  return receiveApplyCommand(state,packet,context).ok
}

function decide(game,state,context){
  const {input,authority,session}=context
  const result=applyCommand(state,input,authority)
  return bindApplyCommand(game,state,{version:1,id:input.id,session,result},context)
}

// The transfer owner has already checked live reach, quantity and pack
// capacity. Bind the real drop in this world, without a fixture or a
// station alias. Only the resulting next state may accompany that move.
export function prepareLocalCamp(game,pack){
  if(!game.ready||game.dead||game.health<=0||game.mode!=='explore'||!game.issuedCamp||
     Object.hasOwn(game,'campCommand')||game.trainTrip||pack.id!==source||pack.kind!=='cache'||
     game.drops.filter(d=>d.id===source).length!==1||!game.drops.includes(pack)||
     game.cache[source]?.wall!==1||!Object.isExtensible(game))return null
  const {state,context}=origin(game,game.tick,Math.floor(game.time*1000))
  const {world:key,target}=state
  const at=[pack.p[0],pack.y,pack.p[1]]
  const plan={key,seed:game.seed,version:1,bindings:[{role:pack.id,id:target.id,siteId:pack.id,slot:0,level:0,at}]}
  // In a packaged game compare the actual gitlink exposed by the builder
  // with the release manifest. Source runs use the imported atlas directly.
  const files=globalThis.GAME_FILES
  if(files?.release&&(!files.atlasPin||files.release.atlas!==files.atlasPin||
     files.release.generator!==GENERATOR_ID))return null
  let binding
  try{binding=lookup(plan,pack.id)}catch{return null}
  const {planKey,role,id:entity,siteId}=binding
  if(binding.canonicalRole!==pack.id||binding.slot!==0||
     !at.every((n,i)=>Number.isFinite(n)&&binding.at[i]===n))return null
  context.authority.binding={schema:1,planKey,role,entity,siteId}
  const accepted=decide(game,state,context)
  return accepted.ok&&accepted.events.length===1?accepted.next:null
}

// A delayed local receipt query is read-only. A new request, a changed
// body or a different world can never cause a second native transfer.
export function replayLocalCamp(game,input){
  const state=game.campCommand
  if(!state||!validLocalCamp(game))return null
  const {context}=origin(game,game.tick,Math.floor(game.time*1000))
  const response=decide(game,state,{...context,input})
  return response.events.length===0&&response.next===state?response:null
}
