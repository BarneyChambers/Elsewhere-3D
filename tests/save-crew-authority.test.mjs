import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {restoreWorld,saveWorld} from '../Elsewhere/src/saves.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'
import {speak} from '../src/company.js'
import {writeNote,recallNote} from '../src/field-log.js'
import {gameFormat,runId} from '../src/saves.js'
import {backupBody,readBackup} from '../src/run-session.js'
import {eligibleRestoreLedger as eligible} from '../src/world-depth/save/owner/eligible.js'
import {evaluateRestoreLedger as evaluate} from '../src/world-depth/save/owner/evaluate.js'
import {refuseRestoreLedger as refuse} from '../src/world-depth/save/owner/refuse.js'
import {receiveRestoreLedger as receive} from '../src/world-depth/save/client/receive.js'

const options={cacheScale:.06}
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const restore={mode:'restore',permitted:true}
const inspect={mode:'inspect',permitted:true}
const current=()=>true
const digest=file=>createHash('sha256').update(file).digest('hex')
const active=state=>state.slots[state.active]
const backup=game=>backupBody({game},null,current)
const load=async file=>(await readBackup(new Blob([file]),current)).saved

// Use the actual companion and the pack opened by the conversation. The
// SAVE proposal must account for one real transfer, never perform it again.
async function play(seed){
  const world=new World(seed,options)
  const start={...chooseSpawn(world,0),seed}
  const game=new Game(start,{mode:'explore',nonce:0,testKit:false})
  const sector=new Land(world).generate(...start.p.map(tile),0,game.mode,'coarse',game.nonce)
  game.integrate(sector)
  game.readyAtSpawn()
  const crew=game.partner
  game.p=crew.p.slice()
  game.y=crew.y
  assert.ok(speak(game,'join'))
  let pack
  game.onPanel=(id,data)=>{if(id==='loot')pack=data}
  speak(game,'packs')
  assert.ok(pack.companion&&pack.storage&&pack.id===crew.id)
  const file=await backup(game)
  const saved=await load(file)
  const lead=runId(saved),key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const role='crew-pack',entity=pack.id,at=[crew.p[0],crew.y,crew.p[1]]
  const bindings=[{role,id:entity,siteId:crew.id,at,slot:0,level:0}]
  const request={planKey:key,schema:1,role,entity,slot:0,level:0}
  const resolved=resolveRole({planKey:key},request,{pair,lookup,plan:{key,seed,version:1,bindings}})
  assert.ok(resolved.ok,resolved.reason)
  assert.deepEqual(resolved.receipt.at,at)
  const {schema,planKey,siteId}=resolved.receipt
  const binding={schema,planKey,role,entity,siteId}
  const count=saved.cache[entity].beans
  const base={schema,world:key,seq:6,shared:{role,entity,siteId,cargo:'beans',count},
    progress:{lead,companion:saved.partner.id,visits:0}}
  const context={generator:GENERATOR_ID,lead,base,binding,baseDigest:digest(file),available:1}
  const state={active:0,slots:[{...base,lead,baseDigest:context.baseDigest,receipts:[],changes:[]},null],migrations:[]}
  function change(seq,kind,subject,amount){
    const id=JSON.stringify([lead,entity,seq])
    const row={schema,seq,id,target:entity,lead,kind,subject,amount}
    return {schema,world:key,seq,lead,baseDigest:context.baseDigest,receipts:[id],changes:[row]}
  }
  assert.equal(game.transfer(pack,'beans',1,true,true),1)
  const seven=change(7,'cargo.add','beans',game.cache[entity].beans-count)
  const cargo=await backup(game)
  assert.ok(writeNote(game,'Trail','Met '+crew.name,undefined,crew.p))
  const eight=change(8,'lead.visit',crew.id,game.fieldNotes.length-(saved.fieldNotes?.length??0))
  const visit=await backup(game)
  return {world,sector:sector.key,state,context,seven,eight,file,cargo,visit}
}

function denied(result,state,reason,field,recovery='preserve_original'){
  assert.equal(result.ok,false)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
  assert.equal(result.reason,reason)
  assert.equal(result.receipt.field,field)
  assert.equal(result.receipt.recovery,recovery)
  if(recovery==='open_pinned_version')assert.equal(result.receipt.alternative,'migrate_explicit_copy')
}

async function verify(run,foreign){
  const {world,state,context,seven,eight,file,cargo,visit}=run
  const {seed}=world
  const candidates=[foreign.seven,seven,{...seven,schema:2},seven]
  const before=structuredClone({state,context,candidates,eight})
  const batch=eligible(state,candidates,context,{...restore,batch:true})
  assert.deepEqual(batch.eligible,[1,3])
  const [neighbour,first,unsupported,duplicate]=batch.results
  denied(neighbour,state,'foreign_world','input.world','open_pinned_version')
  denied(unsupported,state,'unknown_schema','input.schema','open_pinned_version')
  assert.deepEqual(first,duplicate)
  for(const missing of [null,undefined])denied(refuse(state,missing,context),state,'missing_input','input')
  denied(refuse(state,{},context),state,'invalid_input','input.world')
  assert.deepEqual(refuse(state,foreign.seven,context),neighbour)
  assert.deepEqual(refuse(state,candidates[2],context),unsupported)
  for(let attempt=0;attempt<2;attempt++)assert.deepEqual(evaluate(state,seven,context),first)
  assert.equal(first.ok,true)
  assert.deepEqual(first.events,[])
  assert.deepEqual(first.next.slots.map(row=>row.seq),[6,7])
  assert.deepEqual(first.next.slots[0],active(state))
  assert.equal(active(first.next).shared.count,context.base.shared.count+1)
  assert.ok(Object.isFrozen(active(first.next).changes[0]))
  const check=(policy,ctx,reason,field,recovery)=>
    denied(eligible(state,seven,ctx,policy),state,reason,field,recovery)
  check({...restore,permitted:false},context,'permission_denied','policy.permitted')
  check({...restore,mode:'publish'},context,'invalid_mode','policy.mode')
  check(inspect,context,'read_only','policy.mode')
  check(restore,{...context,available:0},'storage_full','context.available','retry_original')
  check(restore,{...context,binding:foreign.context.binding},'missing_required_role','context.binding')
  check(restore,{...context,lead:foreign.context.lead},'wrong_lead','input.lead')
  assert.deepEqual(receive(state,seven,context,structuredClone(first)),first)
  const altered=structuredClone(first)
  active(altered.next).shared.count++
  denied(receive(state,seven,context,altered),state,'result_mismatch','result')

  // Persist the newly written inactive slot, then lose the marker update.
  // A native reopen must still show exactly the first transfer and receipt.
  const second=evaluate(first.next,eight,context)
  assert.equal(second.ok,true)
  assert.deepEqual(second,eligible(first.next,eight,context,restore))
  const interrupted={...second.next,active:first.next.active}
  const copies=[]
  copies[first.next.active]=cargo
  copies[second.next.active]=visit
  const record=await saveWorld(world,{progress:{checkpoint:interrupted,copies}})
  const {progress}=await restoreWorld(record,options)
  const {checkpoint:reopened}=progress
  assert.deepEqual(reopened,interrupted)
  const read=eligible(reopened,seven,{...context,available:0},inspect)
  assert.equal(read.next,reopened)
  assert.deepEqual(read.receipt,first.receipt)
  assert.deepEqual(active(reopened).receipts,seven.receipts)
  assert.equal(active(reopened).progress.visits,0)
  const gap={...eight,seq:9,changes:[{...eight.changes[0],seq:9}]}
  const refusal=eligible(reopened,gap,context,restore)
  denied(refusal,reopened,'sequence_gap','input.changes.0.seq','open_pinned_version')
  const bad=structuredClone(reopened)
  active(bad).shared.count++
  const retained=structuredClone(bad)
  const corrupt=refuse(bad,eight,context)
  denied(corrupt,bad,'corrupt_snapshot','state.slots.1','inspect_retained_copy')
  assert.equal(corrupt.receipt.slot,0)
  assert.deepEqual(bad,retained)
  for(let attempt=0;attempt<2;attempt++)assert.deepEqual(refuse(reopened,gap,context),refusal)
  assert.equal(refusal.receipt.accepted,7)
  assert.equal(refusal.receipt.resume,'resume_from_checkpoint')
  const resumed=evaluate(reopened,eight,context)
  assert.deepEqual(resumed,second)
  assert.deepEqual(active(resumed.next).receipts,[...seven.receipts,...eight.receipts])
  assert.equal(active(resumed.next).progress.visits,1)
  assert.deepEqual(eligible(resumed.next,seven,context,inspect).receipt,first.receipt)
  const stale=evaluate(resumed.next,seven,{...context,available:0})
  assert.equal(stale.next,resumed.next)
  assert.deepEqual(stale.receipt,first.receipt)
  assert.deepEqual(stale.events,[])
  assert.deepEqual({state,context,candidates,eight},before)
  assert.deepEqual(reopened,interrupted)

  const original=await load(file),after=await load(progress.copies[read.next.active])
  const selected=progress.copies[resumed.next.active]
  const saved=await load(selected)
  const id=original.partner.id
  assert.equal(runId(saved),context.lead)
  assert.equal(saved.partner.id,id)
  assert.equal(saved.cache[id].beans,active(resumed.next).shared.count)
  assert.equal(original.bag.beans,(saved.bag.beans??0)+1)
  assert.equal(original.cache[id].beans+1,after.cache[id].beans)
  assert.deepEqual(after.cache,saved.cache)
  assert.deepEqual(after.bag,saved.bag)
  assert.equal(after.fieldNotes,undefined)
  assert.equal(saved.fieldNotes.length,active(resumed.next).progress.visits)
  const {world:rebuilt}=await restoreWorld(selected,options)
  const game=new Game({...chooseSpawn(rebuilt,0,saved.p),seed},{mode:saved.mode,nonce:saved.nonce,saved})
  game.integrate(new Land(rebuilt).generate(...saved.p.map(tile),0,saved.mode,'coarse',saved.nonce))
  game.readyAtSpawn(true)
  assert.ok(recallNote(game,0))
  assert.deepEqual(game.marker,original.partner.p)
  assert.equal(game.cache[id].beans,original.cache[id].beans+1)
  assert.equal(digest(file),context.baseDigest)
  return {seed,sector:run.sector,companion:id,baseDigest:context.baseDigest,
    selected:batch.eligible,interrupted:read.receipt,resumed:resumed.receipt,cargo:game.cache[id].beans,
    denied:[neighbour.reason,unsupported.reason,refusal.reason,corrupt.reason],restoredDigest:digest(selected)}
}

test('A-SAVE.A03, A-SAVE.A04 and A-SAVE.A05 restore the right crew pack without replaying the transfer',async t=>{
  const a=await play('0'),b=await play('00')
  assert.notEqual(a.context.base.world,b.context.base.world)
  for(const [run,foreign] of [[b,a],[a,b]])t.diagnostic(JSON.stringify(await verify(run,foreign)))
})
