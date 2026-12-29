import test from 'node:test'
import assert from 'node:assert/strict'
import archive from '../src/world-depth/arc/examples.json' with {type:'json'}
import {moveChapter} from '../src/world-depth/arc/contract.js'
import {validRack,rackMinutes,rackLeft} from '../src/camp/rack-time.js'

const clone=value=>JSON.parse(JSON.stringify(value))
const units=value=>Array.from({length:value.length},(_,i)=>value.charCodeAt(i))
const original=archive.exchange

// The ID fixture is a logical projection. Only world-bearing fields vary.
function world(seed) {
  const f=clone(original)
  const key=JSON.stringify([f.context.pair.generator,seed,'world',1])
  f.state.planKey=key
  for(const context of [f.context,f.invalid.context]) {
    context.command.world=key
    context.clock.planKey=key
    const binding=context.route.binding
    if(binding) {
      binding.planKey=key
      binding.entity=JSON.stringify([key,'entity',binding.canonicalRole,binding.slot])
      binding.progressKey=JSON.stringify([key,'progress',binding.role,binding.slot])
    }
  }
  f.expected.next.planKey=key
  f.expected.next.history[0].start.grant.planKey=key
  f.invalid.expected.next.planKey=key
  for(const e of f.expected.events) {
    e.id=JSON.stringify([key,'arc',f.state.household,e.cause,e.kind])
  }
  return f
}

function invoke(state,input,context) {
  const before=JSON.stringify([state,input,context])
  const result=moveChapter(state,input,context)
  assert.equal(JSON.stringify([state,input,context]),before)
  assert.deepEqual(clone(result),result)
  if(!result.ok) {
    assert.equal(result.next,state)
    assert.deepEqual(result.events,[])
  }
  return result
}

function command(state,step,base=original.context) {
  const context=clone(base)
  context.command.id=step.id
  context.command.revision=state.revision
  context.command.payload=clone(step.input)
  return context
}

function act(state,step,base) {
  return invoke(state,clone(step.input),command(state,step,base))
}

function denied(result,reason,field) {
  assert.equal(result.ok,false)
  assert.equal(result.reason,reason)
  assert.equal(result.receipt.field,field)
  assert.deepEqual(result.events,[])
}

function retained(state,initial) {
  assert.deepEqual(state.leads,initial.leads)
  assert.deepEqual(state.home.rights,initial.home.rights)
  assert.deepEqual(state.home.storage,initial.home.storage)
  assert.deepEqual(state.links,initial.links)
  assert.deepEqual(state.clock,initial.clock)
  assert.equal(state.leads[0].money,0)
  assert.notDeepEqual(state.leads[0].journal,state.leads[1].journal)
  assert.notDeepEqual(state.leads[0].perceptions,state.leads[1].perceptions)
}

test('the existing hearth stops drying when the fire expires',()=>{
  const {game,fire,expected}=clone(archive.compatibility)
  const before=clone({game,fire})
  assert.deepEqual({valid:validRack(fire),minutes:rackMinutes(fire.rack.id,fire.rack.n),left:rackLeft(game,fire)},expected)
  assert.deepEqual({game,fire},before)
})

test('literal producer and consumer records agree after portable save and interruption',()=>{
  const bytes=JSON.stringify(original)
  const {state,input,context,expected,invalid}=JSON.parse(bytes)
  assert.deepEqual(JSON.parse(bytes),original)
  assert.deepEqual(units(JSON.parse(state.planKey)[1]),archive.seedUnits)
  assert.deepEqual(world(JSON.parse(state.planKey)[1]),original)
  assert.equal(context.pair.pin,context.pair.atlas)
  assert.equal(context.command.tick,0)
  assert.equal(context.route.binding.slot,0)
  assert.equal(Object.hasOwn(context.route.binding,'at'),false)
  assert.equal(Object.hasOwn(context.clock,'pending'),false)
  const bad=clone(context)
  bad.route.binding=null
  assert.deepEqual(bad,invalid.context)
  assert.deepEqual(input,invalid.input)
  assert.deepEqual(invalid.expected.next,state)
  for(let i=0;i<2;i++) {
    const result=invoke(state,invalid.input,invalid.context)
    assert.deepEqual(result,invalid.expected)
    denied(result,'missing_destination','context.route.binding')
    assert.equal(result.receipt.publicReturn,state.publicReturn)
    assert.equal(result.receipt.previous,null)
  }
  const preview=invoke(state,input,{...context,phase:'inspect'})
  assert.equal(preview.next,state)
  assert.deepEqual(preview.receipt,expected.receipt)
  assert.deepEqual(preview.events,[])
  assert.deepEqual(invoke(state,input,context),expected)
  const reopened=JSON.parse(bytes)
  const restored=invoke(reopened.state,reopened.input,reopened.context)
  assert.deepEqual(restored,expected)
  assert.deepEqual(restored.next.home,{...state.home,base:input.base})
  retained(restored.next,state)
  assert.deepEqual(restored.events.map(e=>e.kind),['handover','reward','scene'])
  assert.deepEqual(restored.next.changes,['home-transferred'])
  assert.deepEqual(restored.next.facts,['offer','deed','missed','handed-over'])
  const saved=clone(restored.next)
  const retry=invoke(saved,input,context)
  assert.equal(retry.ok,true)
  assert.equal(retry.next,saved)
  assert.deepEqual(retry.events,archive.retry.events)
  assert.equal(retry.receipt.commandId,archive.retry.receiptId)
  assert.deepEqual(retry.receipt,restored.receipt)
  assert.equal(saved.history.length,archive.retry.receipts)
  assert.equal(JSON.stringify(original),bytes)
})

test('campaign, predecessors and accessibility gate the shared transfer',()=>{
  for(const refusal of archive.refusals) {
    const {state,input,context}=clone(original)
    context.route[refusal.key]=clone(refusal.value)
    const result=invoke(state,input,context)
    denied(result,refusal.reason,refusal.field)
    assert.deepEqual(result.next,original.state)
    assert.equal(result.receipt.publicReturn,state.publicReturn)
  }
  const {state,input,context}=clone(original)
  state.facts=['offer']
  input.facts=['offer']
  context.command.payload=clone(input)
  denied(invoke(state,input,context),'missing_predecessor','context.route.requires')
  input.facts.push('deed')
  context.command.payload=clone(input)
  denied(invoke(state,input,context),'facts_conflict','input.facts')
})

test('both leads can switch in chapters one and two with a read-only free-roam return',()=>{
  const {state,input,context,expected}=clone(original)
  const handed=invoke(state,input,context)
  assert.deepEqual(handed,expected)
  const switched=act(clone(handed.next),archive.switch)
  assert.deepEqual(switched.receipt,archive.switch.receipt)
  assert.deepEqual(switched.events.map(e=>e.kind),archive.switch.effects)
  assert.equal(switched.next.lead,'b')
  assert.equal(switched.next.chapter,1)
  assert.deepEqual(switched.next.home,handed.next.home)
  retained(switched.next,state)
  const saved=clone(switched.next)
  assert.equal(Object.hasOwn(archive.resume.input,'next'),false)
  for(let i=0;i<2;i++) {
    const read=act(saved,archive.resume)
    assert.equal(read.next,saved)
    assert.deepEqual(read.receipt,archive.resume.receipt)
    assert.deepEqual(read.events,[])
    assert.equal(read.next.history.length,2)
  }
  const cut=act(saved,archive.cut)
  assert.equal(cut.ok,true)
  assert.deepEqual(cut.next.facts,archive.cut.facts)
  assert.deepEqual(cut.events.map(e=>e.kind),['cut'])
  const closed=clone(cut.next)
  for(const lead of ['a','b']) {
    const start=lead==='a'?closed:clone(switched.next)
    const step={id:'other-'+lead,input:{...archive.switch.input,lead:lead==='a'?'a':'a',chapter:start.chapter,facts:start.facts}}
    const other=act(start,step)
    assert.equal(other.ok,true)
    assert.equal(other.next.lead,'a')
    const back=act(other.next,{id:'return-'+lead,input:{...step.input,lead:'b'}})
    assert.equal(back.ok,true)
    assert.equal(back.next.lead,'b')
    retained(back.next,state)
    assert.deepEqual(back.next.home,handed.next.home)
  }
  for(const row of closed.history) {
    const replayContext=command(closed,row)
    replayContext.command.revision=row.receipt.revision-1
    const retry=invoke(closed,row.input,replayContext)
    assert.equal(retry.next,closed)
    assert.deepEqual(retry.receipt,row.receipt)
    assert.deepEqual(retry.events,[])
  }
  const conflict=clone(input)
  conflict.lead='b'
  const changed=clone(context)
  changed.command.payload=clone(conflict)
  denied(invoke(closed,conflict,changed),'id_conflict','context.command.id')
  for(const next of ['handover','cut','visit']) {
    const step={id:'again-'+next,input:{...archive.cut.input,facts:closed.facts,next}}
    denied(act(closed,step),next==='visit'?'visit_closed':'invalid_transition','input.next')
  }
  assert.deepEqual(closed.changes,['home-transferred'])
  assert.equal(closed.history.length,3)
})

test('voluntary visit pauses contacts and a failed handover retains the recovered checkpoint',()=>{
  const {state}=clone(original)
  const visit=act(state,archive.visit)
  assert.equal(visit.ok,true)
  assert.equal(visit.next.lock,'visit')
  assert.deepEqual(visit.next.paused,state.contacts)
  assert.deepEqual(visit.receipt.resume.available,[])
  const locked=act(visit.next,archive.locked)
  denied(locked,archive.locked.reason,archive.locked.field)
  assert.deepEqual(locked.receipt.previous,visit.receipt)
  const recovered=act(clone(visit.next),archive.recover)
  assert.equal(recovered.ok,true)
  assert.equal(recovered.next.lock,null)
  assert.deepEqual(recovered.next.paused,state.paused)
  assert.deepEqual(recovered.next.facts,archive.visitedHandover.input.facts)
  const bytes=JSON.stringify(recovered.next)
  const step=archive.visitedHandover
  const context=command(recovered.next,step)
  const bad=clone(context)
  bad.route.binding=null
  const refusal=invoke(recovered.next,step.input,bad)
  denied(refusal,'missing_destination','context.route.binding')
  assert.deepEqual(refusal.receipt.previous,recovered.receipt)
  assert.equal(refusal.receipt.publicReturn,state.publicReturn)
  assert.equal(JSON.stringify(refusal.next),bytes)
  const pending=invoke(recovered.next,step.input,context)
  assert.equal(pending.ok,true)
  const restored=invoke(JSON.parse(bytes),clone(step.input),clone(context))
  assert.deepEqual(restored,pending)
  assert.deepEqual(restored.next.facts,step.facts)
  assert.deepEqual(restored.events.map(e=>e.kind),['handover','reward','scene'])
  retained(restored.next,state)
  const retry=invoke(clone(restored.next),step.input,context)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(retry.receipt,restored.receipt)
  const old=act(state,archive.visit)
  const replay=invoke(clone(restored.next),archive.visit.input,command(state,archive.visit))
  assert.deepEqual(replay.receipt,old.receipt)
  assert.deepEqual(replay.events,[])
})

test('world identities survive reversed order, portable saves and cross-world rejection',()=>{
  function run(row) {
    const {state,input,context,expected,invalid}=world(row.seed)
    assert.deepEqual(units(JSON.parse(state.planKey)[1]),row.units)
    const snapshot=JSON.stringify(state)
    const refusal=invoke(state,invalid.input,invalid.context)
    assert.deepEqual(refusal,invalid.expected)
    assert.deepEqual(invoke(JSON.parse(snapshot),invalid.input,invalid.context),refusal)
    const result=invoke(JSON.parse(snapshot),input,context)
    assert.deepEqual(result,expected)
    const swap=act(clone(result.next),archive.switch,context)
    assert.deepEqual(swap.receipt,archive.switch.receipt)
    retained(swap.next,state)
    return {key:state.planKey,entity:context.route.binding.entity,effects:result.events.map(e=>e.id),chapter:swap.next.chapter,lead:swap.next.lead}
  }
  const forward=archive.worlds.map(run)
  const reverse=archive.worlds.slice().reverse().map(run).reverse()
  assert.deepEqual(forward,reverse)
  for(const [i,row] of forward.entries()) {
    for(const other of forward.slice(i+1)) {
      assert.notEqual(row.key,other.key)
      assert.notEqual(row.entity,other.entity)
      assert.ok(row.effects.every(id=>!other.effects.includes(id)))
    }
  }
  const left=world(archive.worlds[0].seed)
  left.context.route.binding=world(archive.worlds[1].seed).context.route.binding
  denied(invoke(left.state,left.input,left.context),'wrong_world','context.route.binding.planKey')
})

test('exact UTF-16 units and unsigned chapter bounds survive JSON exchange',()=>{
  for(const row of archive.utf16) {
    const seed=String.fromCharCode(...row.units)
    const {state,input,context,expected}=clone(world(seed))
    assert.deepEqual(units(JSON.parse(state.planKey)[1]),row.units)
    const result=invoke(state,input,context)
    if(row.valid)assert.deepEqual(result,expected)
    else denied(result,'wrong_world','state.planKey')
  }
  for(const chapter of [-1,0.5,256,255]) {
    const {state,input,context}=clone(original)
    input.chapter=chapter
    context.command.payload=clone(input)
    denied(invoke(state,input,context),chapter===255?'invalid_transition':'invalid_chapter','input.chapter')
  }
})

import {commitMoveChapter} from '../src/world-depth/arc/owner/commit.js'
import {refuseMoveChapter} from '../src/world-depth/arc/owner/refuse.js'

for(const seed of ['0','00'])test('a missing route can recover and publish one chapter on '+seed,()=>{
  const {state,input,context,invalid,expected}=world(seed)
  const saved=clone(state)
  const denied=refuseMoveChapter(state,input,invalid.context)
  assert.equal(denied.next,state)
  assert.equal(denied.reason,'missing_destination')
  assert.equal(denied.category,'denied')
  assert.equal(denied.recovery,'restore_binding_and_retry')
  assert.equal(denied.receipt.publicReturn,state.publicReturn)
  assert.deepEqual(denied.events,[])
  assert.equal(refuseMoveChapter(state,undefined,context).category,'absent')
  const proposal=refuseMoveChapter(state,input,context)
  assert.deepEqual(proposal.receipt,expected.receipt)
  assert.deepEqual(proposal.events,[])
  assert.deepEqual(state,saved)
  const preview=commitMoveChapter(state,input,{...context,phase:'inspect'})
  assert.equal(preview.next,state)
  assert.deepEqual(preview.events,[])
  const accepted=commitMoveChapter(state,input,context)
  assert.deepEqual(accepted,expected)
  assert.deepEqual(state,saved)
  const loaded=clone(accepted.next)
  const retry=commitMoveChapter(loaded,input,invalid.context)
  assert.equal(retry.next,loaded)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(retry.receipt,accepted.receipt)
  assert.equal(loaded.history.length,1)
  retained(loaded,saved)
})

import {orderMoveChapter} from '../src/world-depth/arc/owner/order.js'

for(const seed of ['0','00'])test('two competing handovers choose one home and keep its receipt on '+seed,()=>{
  const {state,input,context}=world(seed)
  const choices=[{id:'late',priority:4,input:clone(input)},{id:'early',priority:4,input:clone(input)}]
  const order={priority:1,alternatives:choices}
  const original=clone({state,input,context,order})
  const selected=orderMoveChapter(state,input,context,order)
  assert.equal(selected.ok,true)
  assert.equal(selected.receipt.commandId,'early')
  assert.equal(selected.next.history.length,1)
  const command={...context.command,id:'early'}
  assert.deepEqual(selected,commitMoveChapter(state,input,{...context,command}))
  const reverse={priority:1,alternatives:choices.toReversed()}
  assert.deepEqual(orderMoveChapter(state,input,context,reverse),selected)
  const clash=orderMoveChapter(state,input,context,{priority:1,alternatives:[choices[0],choices[0]]})
  assert.equal(clash.reason,'duplicate_candidate')
  assert.equal(clash.next,state)
  assert.deepEqual(clash.events,[])
  const loaded=clone(selected.next)
  const retry=orderMoveChapter(loaded,input,context,{...reverse,priority:8})
  assert.equal(retry.next,loaded)
  assert.deepEqual(retry.receipt,selected.receipt)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(loaded,selected.next)
  assert.deepEqual({state,input,context,order},original)
})

import {intentMoveChapter} from '../src/world-depth/arc/client/intent.js'

for(const seed of ['0','00'])test('a pending household handover survives a bad reply and a cold reload on '+seed,()=>{
  const {state,input,context,expected}=world(seed)
  const before=clone({state,input,context})
  const choice={action:'handover',id:context.command.id}
  const sent=intentMoveChapter(state,choice,context)
  assert.equal(sent.ok,true)
  assert.equal(sent.next,state)
  assert.deepEqual(sent.events,[])
  assert.equal(sent.receipt.status,'waiting')
  assert.ok(Object.isFrozen(sent.pending.context.command))
  const packet=clone(sent.pending)
  const rival=intentMoveChapter(state,{action:'visit',id:'other'},context,packet)
  assert.equal(rival.reason,'intent_pending')
  assert.equal(rival.pending,packet)
  const host=commitMoveChapter(state,packet.input,context)
  assert.deepEqual(host,expected)
  const misdirected=clone(host)
  misdirected.receipt.resume.home='other'
  const refused=intentMoveChapter(state,choice,context,packet,misdirected)
  assert.equal(refused.reason,'resume_conflict')
  assert.equal(refused.next,state)
  assert.equal(refused.pending,packet)
  assert.deepEqual(refused.events,[])
  const retry=intentMoveChapter(clone(state),choice,context,clone(refused.pending))
  assert.equal(retry.receipt.status,'waiting')
  assert.deepEqual(retry.pending,sent.pending)
  const published=intentMoveChapter(retry.next,choice,context,retry.pending,clone(host))
  assert.deepEqual(published,host)
  assert.equal(published.next.history.length,1)
  const restored=clone(published.next)
  const delayed=intentMoveChapter(restored,choice,context,packet,misdirected)
  assert.equal(delayed.next,restored)
  assert.deepEqual(delayed.receipt,host.receipt)
  assert.deepEqual(delayed.events,[])
  assert.equal(Object.hasOwn(delayed,'pending'),false)
  assert.deepEqual({state,input,context},before)
})

test('reopening after a lead switch retires a pending chapter view and delivers the new journal once',async()=>{
  const {releaseMoveChapter}=await import('../src/world-depth/arc/client/release.js')
  const {allocationMoveChapter}=await import('../src/world-depth/arc/owner/allocation.js')
  for(const seed of ['0','00']){
    const {state,input,context}=world(seed)
    const household=invoke(state,input,context)
    assert.equal(household.ok,true)
    const seat=releaseMoveChapter()
    const previews=allocationMoveChapter.scope()
    const delivered=[],waiting=[],closed=[],cancelled=[]
    const connect=save=>{
      const index=waiting.length
      const onWake=notify=>{
        waiting.push(notify)
        return ()=>closed.push(index)
      }
      const resume=clone(archive.resume)
      resume.input.lead=save.lead
      const request=command(save,resume,context)
      const reader=previews.acquire()
      try{
        const shown=reader.read(save,resume.input,request)
        assert.ok(shown.ok&&shown.input.lead===save.lead)
        assert.equal(previews.ledger().bytes,Buffer.byteLength(JSON.stringify(shown)))
        assert.equal(reader.read(clone(save),clone(resume.input),clone(request)),shown)
        return seat.attach(save,resume.input,request,
          onWake,view=>delivered.push(view),()=>cancelled.push(index))
      }finally{
        reader.release()
        assert.deepEqual(previews.ledger(),{handles:0,records:0,bytes:0,working:0})
        assert.equal(reader.read(save,resume.input,request),null)
      }
    }
    const previous=connect(clone(household.next))
    assert.equal(previous.ok,true,previous.reason)
    const switched=act(clone(household.next),archive.switch,context)
    assert.equal(switched.ok,true,switched.reason)
    const saved=clone(switched.next)
    const current=connect(saved)
    assert.equal(current.ok,true,current.reason)
    assert.notEqual(previous.view.lead,current.view.lead)
    assert.equal(waiting[0](),false)
    assert.deepEqual(delivered,[])
    assert.equal(waiting[1](),true)
    assert.equal(waiting[1](),false)
    assert.equal(seat.exit(),false)
    assert.deepEqual(delivered,[current.view])
    assert.deepEqual(current.view.leads,saved.leads)
    assert.equal(current.view.resume.freeRoam,saved.publicReturn)
    assert.deepEqual(closed,[0,1])
    assert.deepEqual(cancelled,[0,1])
    assert.deepEqual(current.events,[])
    assert.deepEqual(saved,switched.next)
    retained(saved,state)
  }
})
