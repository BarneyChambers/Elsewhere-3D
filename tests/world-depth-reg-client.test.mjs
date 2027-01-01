import test from 'node:test'
import assert from 'node:assert/strict'
import {currentWorld} from '../Elsewhere/tests/current-world.js'
import archived from '../Elsewhere/src/world-depth/reg/examples.json' with {type:'json'}
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {syncCompileRegions} from '../src/world-depth/reg/client/sync.js'
import sync from '../evidence/A/A-REG.B06/vector.json' with {type:'json'}

// Capture the owner's read separately from the reply under test. Each
// consumer starts with a fresh deserialised exchange and no cached view.
const examples=currentWorld(archived)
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
