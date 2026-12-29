import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Game} from '../src/game.js'
import {flat,advance} from './fixture.mjs'
import {speak} from '../src/company.js'
import {backupBytes,exportRun,mapChanged,runId} from '../src/saves.js'
import {backupBody,readBackup} from '../src/run-session.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {World} from '../Elsewhere/src/world.js'
import {MAX_SAVE_BYTES,MAX_CAMPAIGN_BYTES,readWorldSave,restoreWorld,saveWorld} from '../Elsewhere/src/saves.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {restoreLedger} from '../src/world-depth/save/contract.js'
import {orderRestoreLedger} from '../src/world-depth/save/owner/order.js'

const digest = data => createHash('sha256').update(data).digest('hex')
const reopen = value => JSON.parse(JSON.stringify(value))
const current = () => true
const slot = state => state.slots[state.active]
const seeds = ['0','00']
const boot = 'boot/wagon'

function newGame(seed,saved) {
  const tile = flat()
  tile.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
    {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
  tile.vehicles.push({id:'wagon',p:[1.95,-5],yaw:Math.PI,model:1,y:0})
  const game = new Game({seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},{
    mode:'explore',nonce:0,testKit:true,saved
  })
  game.integrate(tile)
  game.readyAtSpawn(!!saved)
  return game
}

// A real game backup is the immutable input. The storage fixture below keeps
// the SAVE marker and its two records outside the game's presentation state.
async function nativeBase(seed) {
  const game = newGame(seed)
  advance(game,1.7,{w:true})
  advance(game,.28)
  assert(speak(game,'join'))
  const companion = game.partner.id
  game.cache[boot] = {water:2,beans:6}
  const state = validateSurvivor(structuredClone(game.snapshot()),seed)
  const file = await backupBody({game},null,current)
  assert.equal(file,await exportRun(state))
  const {progress,world} = await restoreWorld(file,{cacheScale:.08})
  assert.equal(world.seed,seed)
  assert.equal(world.generatorId,GENERATOR_ID)
  assert.deepEqual(progress,state)
  const planKey = JSON.stringify([world.generatorId,world.seed,'world',1])
  // The test tile supplies a real wagon. Resolve the storage role through
  // the ID contract, independently of any SAVE example or live provider.
  const role = 'vehicle-cargo'
  const bindings = [{role,id:boot,siteId:'wagon',at:[1.95,0,-5],slot:0,level:0}]
  const call = {planKey,schema:1,role,entity:boot,slot:0,level:0}
  const owner = resolveRole({planKey},call,{
    pair:{game:'fixture',atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID},
    plan:{key:planKey,seed,version:1,bindings},
    lookup:(plan,name) => plan.bindings.find(b => b.role === name)
  })
  assert.equal(owner.ok,true,owner.reason)
  const {entity,siteId} = owner.receipt
  const binding = {schema:1,planKey,role,entity,siteId}
  const lead = runId(progress)
  const base = {schema:1,world:planKey,seq:6,
    shared:{role,entity,siteId,cargo:'beans',count:progress.cache[entity].beans},
    progress:{lead,companion,visits:0}}
  const context = {generator:world.generatorId,lead,binding,base,baseDigest:digest(file),available:2}
  return {file,state,context}
}

function checkpoint(ctx) {
  const {base,lead,baseDigest} = ctx
  const record = {...base,baseDigest,lead,changes:[],receipts:[]}
  return reopen({active:0,slots:[record,null],migrations:[]})
}

function change(ctx,seq,kind='cargo.add',amount=1) {
  const {base,lead} = ctx
  return {schema:1,seq,id:'event/'+seq,target:base.shared.entity,lead,kind,
    subject:kind==='cargo.add'?base.shared.cargo:base.progress.companion,amount}
}

function envelope(ctx,seq,...changes) {
  return {world:ctx.base.world,schema:1,seq,baseDigest:ctx.baseDigest,lead:ctx.lead,
    receipts:changes.map(c => c.id),changes}
}

function refuse(state,input,ctx,reason,field) {
  const before = structuredClone({state,input,ctx})
  const out = restoreLedger(state,input,ctx)
  assert.equal(out.ok,false)
  assert.equal(out.next,state)
  assert.equal(out.reason,reason)
  assert.equal(out.receipt.field,field)
  assert.deepEqual(out.events,[])
  assert.deepEqual(restoreLedger(state,input,ctx),out)
  assert.deepEqual({state,input,ctx},before)
  return out.receipt
}

function accepted(state,input,ctx) {
  const before = structuredClone({state,input,ctx})
  const out = restoreLedger(state,input,ctx)
  assert.equal(out.ok,true,out.reason)
  assert.equal(out.receipt.seq,input.seq)
  assert.deepEqual(out.events,[])
  assert.deepEqual({state,input,ctx},before)
  assert(Object.isFrozen(out.receipt))
  return out
}

async function restoreGame(file,expected) {
  const {saved,problem} = await readBackup(new Blob([file]),current)
  assert.equal(problem,undefined)
  assert.deepEqual(saved,expected)
  const game = newGame(saved.seed,saved)
  assert.equal(game.partner.id,expected.partner.id)
  assert.equal(runId(game.snapshot()),runId(expected))
  assert.deepEqual(game.cache[boot],expected.cache[boot])
  return game
}

test('load the verified game twice and retry an interrupted visit without duplicating cargo',async () => {
  for (const seed of seeds) {
    const {file,state,context:ctx} = await nativeBase(seed)
    const through6 = checkpoint(ctx)
    const seven = envelope(ctx,7,change(ctx,7))
    const eight = envelope(ctx,8,change(ctx,8,'lead.visit'))
    const a = accepted(through6,seven,ctx)
    assert.equal(a.next.active,1)
    assert.deepEqual(a.next.slots[0],through6.slots[0])
    assert.equal(slot(a.next).shared.count,7)
    assert.equal(slot(a.next).progress.visits,0)
    assert.deepEqual(slot(a.next).receipts,['event/7'])
    const b = accepted(a.next,eight,ctx)
    assert.equal(b.next.active,0)
    assert.deepEqual(b.next.slots[1],a.next.slots[1])
    assert.equal(slot(b.next).shared.count,7)
    assert.equal(slot(b.next).progress.visits,1)
    // Independent writes. Interrupt after the inactive slot is durable.
    const interrupted = reopen({...b.next,active:a.next.active})
    const read = accepted(interrupted,envelope(ctx,7),ctx)
    assert.equal(read.next,interrupted)
    assert.deepEqual(read.receipt,a.receipt)
    assert.deepEqual(slot(read.next).receipts,['event/7'])
    const repeat = accepted(interrupted,seven,{...ctx,available:0})
    assert.equal(repeat.next,interrupted)
    assert.deepEqual(repeat.receipt,a.receipt)
    const resumed = accepted(interrupted,eight,ctx)
    assert.deepEqual(resumed,b)
    const after = reopen(resumed.next)
    const stale = accepted(after,seven,ctx)
    assert.equal(stale.next,after)
    assert.equal(slot(stale.next).seq,8)
    assert.equal(stale.receipt.last,'event/7')
    assert.deepEqual(slot(stale.next).receipts,['event/7','event/8'])
    // Set the verified absolute count. Adding the change on reopen would
    // duplicate a receipt. Only the fixture performs this handoff.
    const game = await restoreGame(file,state)
    const shared = slot(resumed.next).shared
    game.cache[shared.entity][shared.cargo] = shared.count
    const installed = validateSurvivor(structuredClone(game.snapshot()),seed)
    const saved = await backupBody({game},null,current)
    const later = await restoreGame(saved,installed)
    assert.deepEqual(later.cache[boot],{water:2,beans:7})
    assert.equal(later.partner.id,ctx.base.progress.companion)
    assert.equal(digest(file),ctx.baseDigest)
    assert.deepEqual((await restoreGame(file,state)).cache[boot],{water:2,beans:6})
  }
})

test('a sequence leap, duplicate receipt, lead switch or invalid slot leaves the published checkpoint intact',async () => {
  const {context:ctx} = await nativeBase('0')
  const initial = checkpoint(ctx)
  const seven = change(ctx,7), eight = change(ctx,8,'lead.visit')
  const first = accepted(initial,envelope(ctx,7,seven),ctx).next
  for (const [input,path] of [
    [envelope(ctx,9,change(ctx,9)),'input.changes.0.seq'],
    [envelope(ctx,10,eight,change(ctx,10)),'input.changes.1.seq'],
    [envelope(ctx,9,eight),'input.seq'],[envelope(ctx,9),'input.seq']
  ]) {
    const info = refuse(first,input,ctx,'sequence_gap',path)
    assert.equal(info.accepted,7)
    assert.equal(info.recovery,'open_pinned_version')
    assert.equal(info.alternative,'migrate_explicit_copy')
    assert.equal(info.resume,'resume_from_checkpoint')
  }
  const tail = envelope(ctx,8,eight)
  refuse(first,envelope(ctx,8,{...eight,id:seven.id}),ctx,'id_conflict','input.changes.0.id')
  refuse(first,envelope(ctx,7,{...seven,amount:3}),ctx,'id_conflict','input.changes.0.id')
  refuse(first,{...tail,receipts:[seven.id]},ctx,'receipt_mismatch','input.receipts.0')
  refuse(first,tail,{...ctx,available:0},'storage_full','context.available')
  const lead = runId({seed:'0',mode:'explore',nonce:1})
  assert.notEqual(lead,ctx.lead)
  refuse(first,tail,{...ctx,lead},'wrong_lead','input.lead')
  refuse(first,{...tail,lead},ctx,'wrong_lead','input.lead')
  refuse(first,envelope(ctx,8,{...eight,lead}),ctx,'invalid_change','input.changes.0.lead')
  refuse(first,envelope(ctx,8,{...eight,amount:Infinity}),ctx,'invalid_change','input.changes.0.amount')
  refuse(first,envelope(ctx,8,{...eight,kind:'visit'}),ctx,'invalid_change','input.changes.0.kind')
  refuse(first,{...tail,schema:2},ctx,'unknown_schema','input.schema')
  refuse(first,envelope(ctx,8,{...eight,schema:2}),ctx,'unknown_schema','input.changes.0.schema')
  const wrong = JSON.stringify([GENERATOR_ID,'00','world',1])
  refuse(first,{...tail,world:wrong},ctx,'foreign_world','input.world')
  refuse(first,{...tail,baseDigest:digest('other backup')},ctx,'base_mismatch','input.baseDigest')
  refuse(first,tail,{...ctx,binding:{...ctx.binding,siteId:'other'}},'missing_required_role','context.binding')
  const damaged = reopen(first)
  slot(damaged).shared.count++
  const recover = refuse(damaged,tail,ctx,'corrupt_snapshot','state.slots.1')
  assert.equal(recover.recovery,'inspect_retained_copy')
  assert.equal(recover.slot,0)
  const partial = reopen(first)
  partial.slots[0].receipts.push('torn')
  assert.equal(accepted(partial,envelope(ctx,7),ctx).next,partial)
  refuse(partial,tail,ctx,'slot_conflict','state.slots.0')
  const prepared = accepted(first,tail,ctx)
  const interrupted = {...reopen(prepared.next),active:1}
  refuse(interrupted,envelope(ctx,8,{...eight,amount:2}),ctx,'slot_conflict','state.slots.0')
  const batch = accepted(first,envelope(ctx,8,seven,eight),{...ctx,available:1})
  assert.deepEqual(batch,prepared)
  const duplicate = accepted(batch.next,envelope(ctx,8,seven,eight),{...ctx,available:0})
  assert.equal(duplicate.next,batch.next)
  assert.equal(duplicate.receipt.count,2)
})

test('canonical decimal sequences cross the safe-integer boundary without rounding or wrapping',async () => {
  const {context:ctx} = await nativeBase('00')
  for (const [before,next] of [[Number.MAX_SAFE_INTEGER,'9007199254740992'],
                              ['18446744073709551614','18446744073709551615']]) {
    const prior = {...ctx,base:{...ctx.base,seq:before}}
    const input = envelope(prior,next,change(prior,next))
    const written = accepted(checkpoint(prior),input,prior)
    const stored = reopen(written.next)
    assert.equal(slot(stored).seq,next)
    const again = accepted(stored,input,prior)
    assert.equal(again.next,stored)
    assert.equal(again.receipt.last,'event/'+next)
    assert.equal(slot(again.next).shared.count,7)
  }
  for (const invalid of [Number.MAX_SAFE_INTEGER+1,'09007199254740992','18446744073709551616',NaN]) {
    refuse(checkpoint(ctx),envelope(ctx,invalid),ctx,'invalid_sequence','input.seq')
  }
  const full = {...ctx,base:{...ctx.base,shared:{...ctx.base.shared,count:4294967295}}}
  refuse(checkpoint(full),envelope(full,7,change(full,7)),full,'count_overflow','input.changes.0.amount')
})

test('a damaged or stale backup cannot replace the working survivor',async () => {
  const {file,state,context} = await nativeBase('0')
  const {file:other} = await nativeBase('00')
  const damaged = JSON.parse(file)
  damaged.world.progress.cache[boot].beans++
  await assert.rejects(readWorldSave(JSON.stringify(damaged)),{code:'DAMAGED_SAVE'})
  await assert.rejects(readBackup(new Blob([file.slice(0,-1)]),current),/complete Elsewhere save/)
  const stale = {...state,savedGenerator:digest('unavailable map')}
  assert.ok(mapChanged(stale))
  assert.throws(() => exportRun(stale),/matching game version/)
  const game = await restoreGame(file,state)
  const reply = {seed:game.seed,ask:async () => other}
  await assert.rejects(backupBody({game,world:reply},null,current),{code:'BACKUP_VERIFICATION'})
  assert.equal(digest(file),context.baseDigest)
  await restoreGame(file,state)
})

test('check the whole UTF-8 envelope on both sides of the native file limit',async () => {
  const {state} = await nativeBase('00')
  const source = new World(state.seed,{cacheScale:.08})
  const camera = {x:state.p[0],y:state.p[1],z:17}
  // The length is in bytes including the checksum and camera. A multibyte
  // character near the boundary catches accidental UTF-16 length checks.
  const stateAtLimit = {...state,note:'é'}
  stateAtLimit.note += 'x'.repeat(MAX_SAVE_BYTES-backupBytes(stateAtLimit))
  const exact = await saveWorld(source,{camera,progress:stateAtLimit})
  assert.equal(new TextEncoder().encode(exact).byteLength,MAX_SAVE_BYTES)
  assert.equal((await readWorldSave(exact)).progress.note,stateAtLimit.note)
  const larger = {...stateAtLimit,note:stateAtLimit.note+'!'}
  assert.equal(backupBytes(larger),MAX_SAVE_BYTES+1)
  assert.ok(backupBytes(larger)<MAX_CAMPAIGN_BYTES)
  await assert.rejects(saveWorld(source,{camera,progress:larger}),{code:'SAVE_TOO_LARGE'})
  await assert.rejects(readBackup(new Blob([exact,' ']),current),/no larger than 8 MiB/)
  if (globalThis.CompressionStream && globalThis.DecompressionStream) {
    const compact = await exportRun(larger)
    assert.ok(new TextEncoder().encode(compact).byteLength<MAX_SAVE_BYTES)
    const reopened = await readWorldSave(compact)
    assert.equal(reopened.progress.note,larger.note)
    assert.deepEqual(reopened.progress.cache[boot],state.cache[boot])
  }
})

import {limitsRestoreLedger} from '../src/world-depth/save/owner/limits.js'

async function testSaveLimits(seed) {
  const {file,state,context} = await nativeBase(seed)
  // Use an actual deposit and its backup as the independent cargo observation.
  // The recovery owner must never perform this transfer on a replay.
  const game = await restoreGame(file,state)
  const wagon = game.bootSource()
  assert.equal(wagon.id,context.binding.entity)
  assert.equal(game.transfer(wagon,'beans',1,true,true),1)
  const installed = validateSurvivor(structuredClone(game.snapshot()),seed)
  const saved = await backupBody({game},null,current)
  assert.equal(saved,await exportRun(installed))
  assert.deepEqual(installed.cache[boot],{water:2,beans:7})
  assert.equal(installed.bag.beans,undefined)
  const {world} = await restoreWorld(file,{cacheScale:.05})

  function refused(prior,request,ctx,reason,field,recovery='preserve_original') {
    const before = structuredClone({prior,request})
    const result = limitsRestoreLedger(prior,request,ctx)
    assert.equal(result.next,prior)
    assert.deepEqual(result,{ok:false,next:prior,events:[],reason,receipt:{field,recovery}})
    assert(Object.isFrozen(result.receipt))
    assert.deepEqual({prior,request},before)
  }

  // Adjacent sequence IDs in each pair collapse to the same binary64 number.
  for (const [base,first,last] of [
    [Number.MAX_SAFE_INTEGER,'9007199254740992','9007199254740993'],
    ['18446744073709551613','18446744073709551614','18446744073709551615']
  ]) {
    const ctx = {...context,base:{...context.base,seq:base}}
    const start = checkpoint(ctx)
    const cargo = change(ctx,first),visit = change(ctx,last,'lead.visit')
    const one = envelope(ctx,first,cargo),both = envelope(ctx,last,cargo,visit)
    const before = structuredClone({start,ctx,both})
    const receipt = {world:ctx.binding.planKey,schema:1,baseDigest:digest(file),lead:runId(state)}
    const early = {...receipt,seq:first,last:cargo.id,count:1}
    const final = {...receipt,seq:last,last:visit.id,count:2}
    const full = {...ctx,available:0}
    for (const available of [-1,.5,'1',undefined,NaN,Infinity,4294967296])
      refused(start,one,{...ctx,available},'invalid_context','context.available')
    const accessor = Object.defineProperty({...ctx},'available',{get(){return assert.fail('capacity getter read')}})
    refused(start,one,accessor,'invalid_context','context')
    const absent = {...ctx}
    delete absent.available
    refused(start,one,absent,'invalid_context','context')
    refused(start,{...one,seq:Number(first)},ctx,'invalid_sequence','input.seq')
    refused(start,{...one,seq:'18446744073709551616'},ctx,'invalid_sequence','input.seq')
    refused(start,envelope(ctx,first,{...cargo,amount:4294967295}),ctx,
      'count_overflow','input.changes.0.amount')
    refused(start,both,{...ctx,available:1},'storage_full','context.available','retry_original')

    const a = limitsRestoreLedger(start,one,{...ctx,available:4294967295})
    assert.equal(a.ok,true,a.reason)
    assert.deepEqual(a.events,[])
    assert.deepEqual(a.receipt,early)
    assert.equal(a.next.active,1)
    assert.deepEqual(a.next.slots[0],start.slots[0])
    assert.deepEqual(slot(a.next),{...one,shared:{...ctx.base.shared,count:installed.cache[boot].beans},
      progress:ctx.base.progress})
    // Only the new visit consumes capacity, even when the cargo is resent.
    const room = {...ctx,available:1}
    const gap = limitsRestoreLedger(a.next,envelope(ctx,last),room)
    assert.equal(gap.next,a.next)
    assert.deepEqual(gap,{ok:false,next:a.next,events:[],reason:'sequence_gap',receipt:{
      field:'input.seq',recovery:'open_pinned_version',alternative:'migrate_explicit_copy',
      resume:'resume_from_checkpoint',accepted:first}})
    const b = limitsRestoreLedger(a.next,both,room)
    assert.equal(b.ok,true,b.reason)
    assert.deepEqual(b.receipt,final)
    assert.equal(b.next.active,0)
    assert.deepEqual(slot(b.next),{...both,shared:slot(a.next).shared,
      progress:{lead:ctx.lead,companion:installed.partner.id,visits:1}})

    // Power cut after the inactive write, before publishing the new marker.
    const cut = {...b.next,active:a.next.active}
    const bytes = await saveWorld(world,{progress:{cut,pending:both}})
    const restored = await restoreWorld(bytes,{cacheScale:.05})
    const {cut:stalled,pending} = restored.progress
    assert.equal(restored.world.seed,seed)
    assert.deepEqual(stalled,cut)
    const inspect = limitsRestoreLedger(stalled,envelope(ctx,first),full)
    assert.equal(inspect.next,stalled)
    assert.deepEqual(inspect.receipt,early)
    refused(stalled,pending,full,'storage_full','context.available','retry_original')
    refused(stalled,envelope(ctx,last,{...visit,amount:2}),room,
      'slot_conflict','state.slots.0','inspect_retained_copy')
    const resumed = limitsRestoreLedger(stalled,pending,room)
    assert.deepEqual(resumed,b)
    assert.deepEqual(resumed.events,[])
    assert(Object.isFrozen(resumed.receipt))
    assert.equal(await saveWorld(restored.world,restored),bytes)

    const published = await saveWorld(world,{progress:resumed.next})
    const {progress} = await restoreWorld(published,{cacheScale:.05})
    assert.deepEqual(progress,b.next)
    for (const [request,expected] of [[one,early],[both,final],[envelope(ctx,last),final]]) {
      const again = limitsRestoreLedger(progress,request,full)
      assert.equal(again.next,progress)
      assert.deepEqual(again,{ok:true,next:progress,events:[],reason:null,receipt:expected})
      assert.equal(slot(again.next).seq,last)
    }
    assert.equal(await saveWorld(world,{progress}),published)
    assert.deepEqual({start,ctx,both},before)
  }
  const after = await restoreGame(saved,installed)
  assert.equal(after.bag.beans,undefined)
  assert.deepEqual(after.cache[boot],{water:2,beans:7})
  assert.deepEqual((await restoreGame(file,state)).cache[boot],{water:2,beans:6})
  assert.equal(digest(file),context.baseDigest)
}

test('A-SAVE.A08 resumes a stalled visit at exact u64 sequence IDs without another wagon deposit',async () => {
  for (const seed of seeds) await testSaveLimits(seed)
})

test('a cold wagon keeps one winning visit and refuses a swapped delivery before the marker moves',async () => {
  for (const seed of seeds) {
    const {file,state,context:ctx} = await nativeBase(seed)
    const original = checkpoint(ctx)
    const rows = [
      {id:'wagon',priority:7,input:envelope(ctx,7,change(ctx,7))},
      {id:'companion',priority:7,input:envelope(ctx,7,change(ctx,7,'lead.visit'))}
    ]
    const visit = orderRestoreLedger(original,rows,ctx)
    assert.ok(visit.ok,visit.reason)
    assert.equal(visit.selected,'companion')
    assert.deepEqual(orderRestoreLedger(original,rows.slice().reverse(),ctx),visit)
    assert.equal(slot(visit.next).progress.visits,1)
    assert.equal(slot(visit.next).shared.count,6)

    const delivery = envelope(ctx,8,change(ctx,8))
    const written = orderRestoreLedger(visit.next,delivery,ctx)
    assert.ok(written.ok,written.reason)
    const cut = reopen({...written.next,active:visit.next.active})
    const savedCut = reopen(cut)
    for (const altered of [{amount:2},{id:'replacement/8'}]) {
      const replacement = envelope(ctx,8,{...change(ctx,8),...altered})
      const refused = orderRestoreLedger(cut,replacement,ctx)
      assert.equal(refused.ok,false)
      assert.equal(refused.next,cut)
      assert.deepEqual(refused.events,[])
      assert.deepEqual(cut,savedCut)
    }
    const retry = orderRestoreLedger(cut,reopen(delivery),ctx)
    assert.deepEqual(retry,written)
    const cold = reopen(retry.next)
    const duplicate = orderRestoreLedger(cold,reopen(rows).reverse(),{...ctx,available:0})
    assert.ok(duplicate.ok,duplicate.reason)
    assert.equal(duplicate.next,cold)
    assert.equal(duplicate.selected,'companion')
    assert.deepEqual(duplicate.receipt,visit.receipt)
    const currentSlot = slot(cold)
    assert.deepEqual(currentSlot.receipts,['event/7','event/8'])
    assert.equal(currentSlot.progress.visits,1)
    assert.equal(currentSlot.decisions.length,1)
    assert.equal(currentSlot.shared.count,7)

    const game = await restoreGame(file,state)
    game.cache[boot].beans = currentSlot.shared.count
    const saved = await backupBody({game},null,current)
    const reopened = await restoreGame(saved,validateSurvivor(structuredClone(game.snapshot()),seed))
    assert.deepEqual(reopened.cache[boot],{water:2,beans:7})
    assert.equal(reopened.partner.id,ctx.base.progress.companion)
    assert.deepEqual((await restoreGame(file,state)).cache[boot],{water:2,beans:6})
  }
})
