import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {resolveRole} from '../../../../Elsewhere/src/world-depth/resolve.js'
import {runId} from '../../../saves.js'
import {action,openSource} from '../../../server-actions.js'
import {actionKeys,bindable} from '../../../action-bar.js'
import {inScope,neededItems,transferPlan,validAmount,validScope} from '../../../transfer-plan.js'
import {withinReach} from '../../../vicinity.js'
import {applyCommand} from '../contract.js'

const source='drop/camp-kit'
const cargo='wall'
const epoch=1
const taking=new WeakSet()
const keys=new Set(['cmd','kind','source','k','one','count','index','camYaw','pitch','campTake','campReplay'])

// This room owns just the original wall. The simulation has already bound the
// live socket and connection epoch to a seat. Neither belongs in a save or a
// receipt. Project only that seat's grant over the common one-entry history.
function command(settings,actor,tick,gameMs,row,count=1){
  const {seed,nonce}=settings
  const mode='trusted-host',owner=runId(settings)
  const world=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const entity=JSON.stringify([world,'entity',source,0])
  const revision=row?1:0
  const target={id:entity,role:source,siteId:source,kind:'pack',source,stock:1-revision,
    cargo,revision,holder:row?.receipt.actor??null}
  const grant={actor,payer:actor,connection:actor,roles:[source],eligible:true,capacity:target.stock}
  const state={schema:1,world,owner,mode,epoch,grants:[grant],target,otherTargets:[],
    worldRevision:revision,committed:row?[row]:[]}
  const input={id:JSON.stringify(['camp',world,nonce,actor]),actor,world,kind:'pack.take',
    target:entity,revision:0,tick,payload:{payer:actor,cargo,count}}
  const binding={schema:1,planKey:world,role:source,entity,siteId:source}
  const authority={mode,owner,epoch,actor,payer:actor,connection:actor,binding,
    generator:GENERATOR_ID,tick,gameMs}
  return {state,input,authority}
}

// A legacy empty kit alone cannot prove a pickup. This checkpoint has
// the canonical event and receipt together, even after the kit was emptied
// or the survivor built with the wall. Never require it to remain in a bag.
export function readRoomCamp(snapshot,validSeat){
  const row=snapshot.roomCamp,r=row?.receipt
  if(snapshot.mode!=='explore'||snapshot.issuedCamp!==true||snapshot.cache?.[source]?.wall!==undefined||
     !validSeat(r?.actor))return
  const settings={seed:snapshot.seed,mode:snapshot.mode,nonce:snapshot.nonce}
  const {state,input,authority}=command(settings,r.actor,r.tick,r.gameMs)
  const first=applyCommand(state,input,authority)
  if(!first.ok)return
  // applyCommand validates the complete row, including the event shape.
  // The owner and epoch are historical fields on a replay, so also compare
  // every primitive receipt field with the original transition for this run.
  const replay=applyCommand({...first.next,committed:[row]},input,authority)
  if(replay.ok&&!replay.events.length&&Object.keys(first.receipt).every(k=>first.receipt[k]===r[k]))
    return first.next.committed[0]
}

function resolveKit(game,kit,authority){
  const files=globalThis.GAME_FILES
  if(files?.release&&(!files.atlasPin||files.release.atlas!==files.atlasPin||
     files.release.generator!==GENERATOR_ID))return false
  if(!kit||kit.kind!=='cache'||kit.storage||!Array.isArray(kit.p)||kit.p.length!==2)return false
  const {planKey:key,entity}=authority.binding
  const at=[kit.p[0],kit.y,kit.p[1]]
  if(!at.every(Number.isFinite))return false
  const plan={key,seed:game.seed,version:1,bindings:[{role:source,id:entity,siteId:source,slot:0,level:0,at}]}
  let hit
  try{hit=resolveRole(plan,source)}catch{return false}
  if(hit.planKey!==key||hit.canonicalRole!==source||hit.id!==entity||hit.siteId!==source||
     hit.slot!==0||hit.level!==0||!at.every((value,i)=>hit.at[i]===value))return false
  authority.binding={schema:1,planKey:hit.planKey,role:hit.role,entity:hit.id,siteId:hit.siteId}
  return true
}

// Only an unrelated action returns null. A malformed protected pickup must
// never get a second attempt through the generic inventory handler.
export function roomCampAction(shared,role,data,tick,gameMs){
  if(!data||typeof data!=='object')return null
  const marked=Object.hasOwn(data,'campTake')
  const denied={ok:false}
  const replay=Object.hasOwn(data,'campReplay')
  if(replay&&(!marked||data.campTake!==1||data.campReplay!==true))return denied
  const panel=data.cmd==='take'||data.cmd==='all'
  const kind=panel?data.cmd:data.cmd==='pack'?data.kind:null
  const bulk=kind==='all',shortcut=kind==='bind'
  const game=shared.games.get(role),body=shared.body
  if(shared.settings.mode!=='explore')return marked?denied:null
  if(bulk){
    if(panel&&data.source!==source||!validScope(data.k)||data.k==='clothing')return marked?denied:null
  }else if(data.source!==source||data.k!==cargo||!['take','pocket','bind','wear'].includes(kind))
    return marked?denied:null
  if(!game||!body||game.cache!==body.cache||game.drops!==body.drops||
     game.roadSeat!==role||game.metroParty!==shared.games||game.serverReplica||game.coopWorld||
     game.seed!==shared.settings.seed||game.mode!==shared.settings.mode||game.nonce!==shared.settings.nonce||
     !game.ready||game.dead||game.health<=0||game.trainTrip||taking.has(shared))return denied

  const row=body.roomCamp,stock=body.cache[source]?.wall
  // A reconnect asks for the settled decision, never a new collection.
  // In particular a bulk retry must not sweep other supplies a second time.
  if(replay&&!row)return denied
  const kits=body.drops.filter(drop=>drop.id===source),kit=kits[0]
  if(bulk){
    // A client marks retries so that a lost ACK cannot turn into a fresh
    // sweep of nearby supplies after the wall disappeared. Ordinary unmarked
    // Take all commands outside the original wall's scope are still native.
    const included=stock&&kit&&(panel||withinReach(game,kit))&&
      inScope(cargo,data.k,data.k==='needed'?neededItems(game):null)
    if(!included&&!marked)return null
    if(!included&&!row)return denied
  }
  const {one,count,index,camYaw,pitch}=data
  if(marked&&data.campTake!==1||Object.keys(data).some(key=>!keys.has(key))||
     kind==='wear'||panel&&(data.kind!==undefined||one!==undefined)||
     data.source!==(bulk&&!panel?undefined:source)||
     one!==undefined&&typeof one!=='boolean'||
     count!==undefined&&(kind!=='take'||!validAmount(count)||one&&count!==1)||
     (shortcut?!Number.isInteger(index)||index<0||index>=actionKeys.length||!bindable(cargo):index!==undefined)||
     (camYaw!==undefined||pitch!==undefined)&&!(Number.isFinite(camYaw)&&Math.abs(camYaw)<=1e5&&
       Number.isFinite(pitch)&&Math.abs(pitch)<=Math.PI/2+.01))return denied

  const decision=command(shared.settings,role,tick,gameMs,row,count)
  const {state,input,authority}=decision
  if(game.issuedCamp!==true||row&&stock!==undefined)return denied
  if(!row){
    if(kits.length!==1||stock!==1||!resolveKit(game,kit,authority))return denied
    const grant=state.grants[0]
    grant.eligible=panel?openSource(game)===kit:withinReach(game,kit)
    grant.capacity=transferPlan(game,kit,game.cache[source],cargo).max
  }
  // Take all follows the real source order. A nearer stack may satisfy the
  // shopping list, or another item may use the last space. Check the grant
  // at the selected kit stack, before the normal transfer, exactly once.
  if(bulk&&!row){
    function allow(f,id,n){
      if(f.id!==source||id!==cargo)return true
      if(f!==kit||n!==1||body.cache[source]?.wall!==1||decision.result)return false
      const grant=state.grants[0]
      grant.capacity=transferPlan(game,kit,game.cache[source],cargo).max
      const result=decision.result=applyCommand(state,input,authority)
      return result.ok&&result.events.length===1
    }
    taking.add(shared)
    try{
      const ok=!!action(game,data,allow)
      if(body.cache[source]?.wall===1){
        if(ok)return {ok:true,supplies:true}
        return decision.result?.ok===false?{ok:false,decision}:denied
      }
      if(!ok||!decision.result?.ok)throw Error('Unconfirmed camp transfer')
      body.roomCamp=decision.result.next.committed[0]
      return {ok:true,decision}
    }finally{taking.delete(shared)}
  }
  const result=decision.result=applyCommand(state,input,authority)
  if(!result.ok||!result.events.length)return {ok:result.ok,decision}

  // Serialize the native transfer and receipt with no asynchronous gap.
  // Never publish a proposed event when the inventory owner rejects a take.
  taking.add(shared)
  try{
    if(!action(game,data))return denied
    body.roomCamp=result.next.committed[0]
  }finally{taking.delete(shared)}
  return {ok:true,decision}
}

// A later competitor may learn that the kit changed. The earlier actor's
// transfer history belongs only on that actor's connection.
export function roomCampReply(role,seq,decision,supplies){
  if(supplies&&!decision)return {seq,decision:null,supplies:true}
  if(!decision||decision.input.actor!==role)return {seq,decision:null}
  if(decision.state.committed.some(row=>row.receipt.actor!==role)){
    if(decision.result.reason!=='stale_revision'||decision.result.ok)return {seq,decision:null}
    // Send only the public fields of the owner's measured target. Never
    // send a holder, grant or other seat's command with the inventory delta.
    const {world,target,revision,remaining}=decision.result.receipt.resync
    return {seq,decision:null,reason:'stale_revision',resync:{world,target,revision,remaining}}
  }
  return {seq,decision}
}
