import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {runId} from './saves.js'
import {readNativeCopy,sameProgress} from './run-session.js'
import {SharedState,restoreState} from './shared-state.js'
import {evaluateRestoreLedger} from './world-depth/save/owner/evaluate.js'

// Called in the owning simulation. The seat is a live Game reference,
// never a role name or a survivor object supplied by a remote client.
// Storage reopens the prospective native file before publishing its digest.
// Ledger counts alone cannot distinguish two different Trail entries.
export async function reconcileCrewLedger(room,host,state,input,context,text){
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,
    receipt:Object.freeze({field,recovery:'preserve_original'})})
  // Recheck the live seat after all asynchronous file reads have completed.
  const copy=await readNativeCopy(text,room?.settings?.seed).catch(()=>null)
  const native=copy?.candidate.saved
  if(!(room instanceof SharedState)||!host?.ready||host.dead||host.health<=0||host.trainTrip||
    host.serverReplica||host.replica||host.guest||room.games.get('host')!==host||
    host.metroParty!==room.games||host.parcelReaders!==room.games||
    host.seed!==room.settings.seed||host.nonce!==room.settings.nonce||host.mode!==room.settings.mode)
    return refuse('permission_denied','host')
  const result=evaluateRestoreLedger(state,input,context)
  if(!result.ok)return result
  const slot=result.next.slots[result.next.active]
  if(context.generator!==GENERATOR_ID||slot.world!==JSON.stringify([GENERATOR_ID,room.settings.seed,'world',1]))
    return refuse('foreign_world','host.world')
  // Reopen the authoritative split checkpoint, including the seat-specific
  // crew pack. The common room cache deliberately excludes other seats.
  let saved
  try{
    const {personal,shared}=room.checkpointGroup(['host'])
    saved=restoreState(room.settings,personal.host,shared)
  }catch{return refuse('checkpoint_conflict','host.checkpoint')}
  if(!saved||slot.lead!==runId(saved))return refuse('wrong_lead','host.lead')
  if(state.migrations.length&&state.migrations.at(-1).copy!==slot.lead)
    return refuse('checkpoint_conflict','host.migrations')
  const {role,entity,siteId,cargo,count}=slot.shared
  if(role!=='crew-pack'||!saved.partner?.joined||saved.partner.id!==entity||
    siteId!==entity||slot.progress.companion!==entity)return refuse('binding_conflict','host.companion')
  const pack=saved.cache[entity]
  const notes=saved.fieldNotes??[]
  // A crew visit appends to the lead's existing journal, leaving earlier
  // entries intact. A different action with the same count is not a visit.
  if(!pack||count!==(Object.hasOwn(pack,cargo)?pack[cargo]:0)||
    slot.progress.visits!==notes.length||
    notes.slice(context.base.progress.visits).some(n=>n.kind!=='Trail'))
    return refuse('checkpoint_conflict','host.checkpoint')
  // The approval covers a complete portable survivor. Compare every field
  // against the live seat, including health and stores outside the crew.
  // The digest must never certify a file assembled from two checkpoints.
  if(!sameProgress(saved,native))
    return refuse('checkpoint_conflict','host.copy')
  // Return only the owner's checked result. Never expose a group snapshot
  // or perform the underlying actor command again to satisfy a retry.
  return Object.freeze({...result,nativeDigest:copy.digest})
}
