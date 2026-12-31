import test from 'node:test'
import assert from 'node:assert/strict'
import examples from '../Elsewhere/src/world-depth/reg/examples.json' with {type:'json'}
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {receiveCompileRegions} from '../src/world-depth/reg/client/receive.js'
import {intentCompileRegions} from '../src/world-depth/reg/client/intent.js'
import {syncCompileRegions} from '../src/world-depth/reg/client/sync.js'
import intent from '../evidence/A/A-REG.B04/vector.json' with {type:'json'}
import sync from '../evidence/A/A-REG.B06/vector.json' with {type:'json'}

// Capture the owner's read separately from the reply under test. Each
// consumer starts with a fresh deserialised exchange and no cached view.
const wire=value=>JSON.parse(JSON.stringify(value))
function exchange(row){
  const {seedUnits,request:{state,input:request},identity,success:result}=wire(row)
  const {role,at}=identity
  const {planKey,county,language,origin,region,extensions,cells,access,addresses,
    pitch=null,expansion=null}=result.receipt
  const resolution=wire({planKey,schema:1,role,county,language,origin,region,at,
    extensions,cells,access,addresses,pitch,expansion})
  const context={seed:String.fromCharCode(...seedUnits),pair:examples.pair,role,request,resolution}
  return {state,context,envelope:wire({schema:1,result,identity})}
}

test('A-REG.B04 dispatches each district intent once and preserves a newer pending request',()=>{
  for(const row of examples.cases){
    const {state:saved,context,envelope}=exchange(row)
    const {resolution,...trigger}=context
    trigger.payer=intent.payer
    const {ok,reason,receipt}=receiveCompileRegions(saved,envelope,context)
    assert.ok(ok,reason)
    const outcome={ok,reason,receipt}
    let journal={saved,history:[],pending:null}
    for(const [index,input] of intent.input.entries()){
      const command=journal.history.find(item=>item.command.id===input.id)?.command??journal.pending
      const ack={...trigger,resolution,reply:{command,envelope},observation:{command,outcome}}
      const prior=wire(journal)
      const result=intentCompileRegions(journal,input,wire(input.kind==='ack'?ack:trigger))
      assert.ok(result.ok,result.reason)
      assert.deepEqual(journal,prior)
      const {status,pending,completed,dispatch}=intent.expected[index]
      assert.equal(result.receipt.status,status)
      assert.equal(result.receipt.id,input.id)
      assert.equal(result.next.pending?.id??null,pending)
      assert.equal(result.next.history.length,completed)
      assert.deepEqual(result.events,dispatch?[{type:'compileRegions',id:input.id}]:[])
      for(const field of intent.unchanged)assert.deepEqual(result.next[field],journal[field])
      if(status==='acknowledged'||status==='replayed'){
        assert.deepEqual(result.receipt.outcome,outcome)
        result.receipt.outcome.receipt.region='edited copy'
        assert.deepEqual(result.next.history[0].outcome,outcome)
      }
      journal=wire(result.next)
    }
    for(const change of [
      r=>{r.travelEligible=true},
      r=>{r.destination.countyFunction=trigger.request.functions[1]},
      r=>{r.region=''},
      r=>{r.requiredExtension.push('invented')}
    ]){
      const changed=wire(journal)
      change(changed.history[0].outcome.receipt)
      const bad=intentCompileRegions(changed,intent.input[0],trigger)
      assert.equal(bad.reason,intent.refusal.code)
      assert.equal(bad.receipt.field,intent.refusal.field)
      assert.equal(bad.next,changed)
      assert.deepEqual(bad.events,[])
    }
  }
})

test('A-REG.B06 recovers one publication from a saved survey even after losing the reply',()=>{
  assert.equal(examples.pair.generator,GENERATOR_ID)
  for(const row of examples.cases){
    const {state,context,envelope}=exchange(row)
    const {actor,phase,refusal}=sync
    const record={actor,revision:state.revision,request:context.request,envelope}
    const start={...state,regionSync:{phase,record}}
    const host={...context,actor,acknowledged:null}
    let saved=wire(start),first
    for(const [index,input] of sync.input.entries()){
      const before=wire(saved)
      const reply=syncCompileRegions(saved,input,wire({...host,
        acknowledged:index===sync.acknowledgeAt?record:null}))
      assert.ok(reply.ok,reply.reason)
      assert.deepEqual(saved,before)
      assert.deepEqual(reply.events,[])
      const {pending,acknowledged,view}=reply.receipt
      assert.deepEqual({phase:reply.next.regionSync.phase,pending,acknowledged,visible:view!==null},
        sync.expected[index])
      for(const path of sync.unchanged){
        const read=root=>path.split('.').reduce((value,key)=>value[key],root)
        assert.deepEqual(read(reply.next),read(start))
      }
      if(view){
        first??=wire(view)
        assert.deepEqual(view,first)
        assert.deepEqual(view.at,envelope.identity.at)
        assert.equal(view.progressKey,envelope.identity.progressKey)
        assert.equal(view.anchors,28)
        assert.equal(view.functions,5)
        assert.equal(view.travelEligible,false)
        assert.deepEqual(view.back.at(-1),context.resolution.access.path[0])
        view.at[0]++
        view.back.length=0
      }
      saved=wire(reply.next)
    }
    const mismatch=syncCompileRegions(saved,{action:'reload'},
      {...host,acknowledged:{...record,actor:refusal.actor}})
    assert.equal(mismatch.reason,refusal.code)
    assert.equal(mismatch.receipt.field,refusal.field)
    assert.equal(mismatch.next,saved)
    assert.deepEqual(mismatch.events,[])
    const late=wire(record)
    late.envelope.identity.at[1]++
    assert.equal(syncCompileRegions(saved,{action:'reload',record:late},host).reason,'binding_conflict')
    assert.equal(syncCompileRegions(state,{action:'reload'},host).ok,false)
    assert.equal(syncCompileRegions(state,{action:'reload',record},host).ok,true)
  }
})
