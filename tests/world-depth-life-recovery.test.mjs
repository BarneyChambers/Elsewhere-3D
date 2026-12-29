import test from 'node:test'
import assert from 'node:assert/strict'
import {World,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import fixture from '../src/world-depth/life/examples.json' with {type:'json'}
import {chooseRoutine} from '../src/world-depth/life/contract.js'
import {allocationChooseRoutine as allocate} from '../src/world-depth/life/owner/allocation.js'
import {overlapChooseRoutine as overlap} from '../src/world-depth/life/owner/overlap.js'
import {intentChooseRoutine as intent} from '../src/world-depth/life/client/intent.js'
import {focusChooseRoutine as focus} from '../src/world-depth/life/client/focus.js'

const copy=value=>JSON.parse(JSON.stringify(value))
const options={cacheScale:.04}

// Two independent host commands request the same door and socket. These
// are controlled contract residents in a real save, not a generated roster.
function shift(world){
  const {state,input,context}=copy(fixture)
  const planKey=JSON.stringify([world.generatorId,world.seed,'world',1])
  state.planKey=context.clock.planKey=context.binding.planKey=context.command.world=planKey
  state.mode=context.mode=context.clock.mode='explore'
  context.clock.policy='exploration'
  state.generation=context.generation=context.binding.generation=11
  state.residents.push({...copy(state.residents[0]),resident:'s',wardrobe:'coat',memory:['藍','🛶']})
  const other=copy(context)
  other.command.id='s1'
  other.binding.entity=other.command.target=other.command.payload.resident='s'
  other.tier='near'
  const contender={context:other,input:copy(other.command.payload)}
  return {state,input,context,contender}
}

test('a released projection cannot read from or dispose a replacement handle',()=>{
  const scope=allocate.createScope()
  const empty={handles:0,records:0,bytes:0}
  assert.deepEqual(scope.ledger(),empty)
  let old
  for(const seed of ['0','00','00','0']){
    const {state,contender:{input,context}}=shift(new World(seed,options))
    const original=copy({state,input,context})
    const live=scope.acquire()
    assert.equal(scope.acquire(),null)
    if(old){
      assert.equal(old.read(state,input,context),null)
      assert.equal(old.release(),false)
    }
    const {record,ok,events}=live.read(state,input,context)
    assert.equal(ok,true)
    assert.deepEqual(events,[])
    assert.deepEqual(record.memory,['藍','🛶'])
    assert.ok([record,record.memory,record.shift,record.route].every(Object.isFrozen))
    assert.equal(live.read(state,input,context).record,record)
    assert.deepEqual(scope.ledger(),{handles:1,records:1,bytes:Buffer.byteLength(JSON.stringify(record))})
    assert.equal(live.read(state,input,{...context,authority:'guest'}).ok,false)
    assert.deepEqual({state,input,context},original)
    assert.ok(!Object.isFrozen(state.residents[1].memory))
    state.residents[1].memory.push('harbour')
    const newer=live.read(state,input,context).record
    assert.notEqual(newer,record)
    assert.deepEqual(newer.memory,['藍','🛶','harbour'])
    assert.deepEqual(record.memory,['藍','🛶'])
    assert.equal(live.release(),true)
    assert.deepEqual(scope.ledger(),empty)
    old=live
  }
})

for(const seed of ['0','00'])test('a cold restore keeps one resident reservation and the original focus in '+seed,async()=>{
  const world=new World(seed,options)
  const {state,input,context,contender}=shift(world)
  const envelope={...context,contender}
  const before=copy({state,input,envelope})
  const primary=chooseRoutine(state,input,context)
  const preview=overlap(state,input,{...envelope,phase:'inspect'})
  assert.equal(preview.ok,true)
  assert.deepEqual(preview.events,[])
  const win=overlap(state,input,envelope)
  assert.equal(win.ok,true,win.reason)
  assert.deepEqual(win.next,primary.next)
  assert.deepEqual(win.events,primary.events)
  assert.equal(win.events.length,1)
  assert.deepEqual(win.overlap.shared,{resident:false,door:true,socket:true})
  assert.equal(win.overlap.refusal.reason,'stale_revision')
  assert.deepEqual(win.overlap.refusal.events,[])
  assert.deepEqual({state,input,envelope},before)
  const saved=await saveWorld(world,{progress:{state:win.next,input,envelope}})
  const reopened=await restoreWorld(saved,options)
  const latest=reopened.progress.state
  assert.deepEqual(latest,win.next)
  const retry=overlap(latest,reopened.progress.input,reopened.progress.envelope)
  assert.equal(retry.ok,true,retry.reason)
  assert.equal(retry.next,latest)
  assert.deepEqual(retry.receipt,win.receipt)
  assert.deepEqual(retry.events,[])
  const denied=overlap(latest,contender.input,contender.context)
  assert.equal(denied.reason,'stale_revision')
  assert.equal(denied.next,latest)
  assert.deepEqual(denied.events,[])
  assert.equal(await saveWorld(reopened.world,{progress:reopened.progress}),saved)

  const queued=intent(state,input,context)
  const ack=intent(state,input,context,queued.request,copy(primary))
  assert.equal(ack.status,'acknowledged')
  const pending={id:'near',target:'r',revision:latest.revision}
  const view={world:latest.planKey,generation:11,resident:'r',pending,rows:[
    {resident:'s',label:'Baker',location:'home'},{resident:'r',label:'Baker',location:'work'}]}
  const select=selection=>focus(state,primary,ack.presentation,ack,selection)
  const first=select(view)
  assert.equal(first.ok,true,first.reason)
  assert.equal(first.focus.index,1)
  assert.deepEqual(first.focus.pending,pending)
  assert.notEqual(first.focus.pending,pending)
  const moved=copy(view)
  moved.rows.reverse()
  moved.rows[0].label='Boulangère'
  moved.rows[0].location='marché'
  const second=select(moved)
  assert.equal(second.focus.resident,'r')
  assert.equal(second.focus.index,0)
  assert.equal(second.focus.label,'Boulangère')
  assert.equal(second.focus.location,'marché')
  const stale=select({...moved,generation:10})
  assert.equal(stale.focus.resident,'r')
  assert.equal(stale.focus.pending,null)
  const removed=select({...moved,rows:moved.rows.slice(1)})
  assert.equal(removed.focus.entry,'residents')
  assert.equal(removed.focus.resident,null)
  assert.equal(removed.focus.pending,null)
  assert.equal(removed.focus.explanation,'selected_resident_removed')
  for(const reading of [first,second,stale,removed]){
    assert.deepEqual(reading.events,[])
    assert.equal(reading.dispatch,false)
    assert.equal(reading.request,null)
  }
  const hostile=copy(view)
  Object.defineProperty(hostile.rows[0],'label',{get(){return assert.fail('executed a view getter')}})
  assert.equal(select(hostile).reason,'invalid_focus')
  assert.equal(select({...view,world:JSON.stringify([world.generatorId,seed+'0','world',1])}).reason,'wrong_world')
})
