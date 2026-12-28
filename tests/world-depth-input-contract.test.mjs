import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {KeyBindings} from '../src/key-bindings.js'
import {describeAction} from '../src/world-depth/input/contract.js'
import {schemaDescribeAction} from '../src/world-depth/input/owner/schema.js'
import {receiveDescribeAction} from '../src/world-depth/input/client/receive.js'

// Use the same saved bytes for the binding producer and prompt consumer.
// These identities are inert until the atlas supplies generated roles.
const bytes=readFileSync(new URL('../src/world-depth/input/examples.json',import.meta.url),'utf8')
const cases=()=>JSON.parse(bytes).cases
const reload=x=>JSON.parse(JSON.stringify(x))

test('a saved remap supplies the displayed shortcut and survives a conflict',()=>{
  for(const {state,input,context,expected} of cases()){
    const keys=new KeyBindings()
    assert.equal(keys.resolve('foot',{code:'KeyE'}).id,input.key)
    assert.equal(keys.assign(input.key,0,context.binding).ok,true)
    const saved=keys.save()
    const conflict=keys.assign(input.key,0,state.bindings.forward[0])
    assert.ok(conflict.conflicts.some(x=>x.action.id==='forward'))
    assert.deepEqual(keys.save(),saved)

    const loaded=new KeyBindings(reload(saved))
    const action=loaded.resolve('foot',{code:context.binding})
    assert.equal(action.id,input.key)
    assert.deepEqual([loaded.label(action.id)],input.bindings)
    const preview=describeAction(state,input,{...context,phase:'inspect'})
    assert.deepEqual(preview,{ok:true,next:state,events:[],reason:null,receipt:expected.receipt})
    assert.equal(preview.receipt.binding,loaded.label(action.id))
    for(const mode of ['hold','toggle','tap']){
      const prompt=describeAction(state,input,{...context,mode,phase:'inspect'})
      assert.deepEqual(prompt,{...preview,receipt:{...expected.receipt,mode}})
    }
  }
})

function exercise(record){
  const {seed,state,input,context,expected,exitEdge}=record
  const before=reload(record)
  assert.equal(context.planKey,JSON.stringify(['generator-test',seed,'world',1]))
  if(context.mode==='assisted'){
    const early=describeAction(state,input,{...context,heldMs:context.assistMs-1})
    assert.deepEqual(early,{ok:true,next:state,events:[],reason:null,
      receipt:{...expected.receipt,remainingMs:1}})
  }

  // Drop a calculation before publication, then resume from the original save.
  const discarded=describeAction(state,input,context)
  assert.deepEqual(record,before)
  const resumed=describeAction(reload(state),reload(input),reload(context))
  assert.deepEqual(resumed,discarded)
  assert.deepEqual(resumed,{ok:true,next:{...state,...expected.changes},
    events:expected.events,reason:null,receipt:expected.receipt})
  const saved=reload(resumed)
  const again=describeAction(reload(saved.next),input,context)
  assert.deepEqual(again,{...saved,events:[]})
  if(context.mode==='assisted'){
    assert.deepEqual(describeAction(reload(saved.next),input,
      {...context,heldMs:context.heldMs+1}),again)
  }
  assert.equal(Object.keys(again.next.acceptedEdges).length,expected.receiptCount)
  const refused=describeAction(reload(saved.next),{...input,cost:1},context)
  assert.equal(refused.reason,'edge_conflict')
  assert.deepEqual(refused.events,[])
  assert.deepEqual(refused.next.acceptedEdges,saved.next.acceptedEdges)

  const exit={...context,phase:'exit',binding:input.cancel,edge:exitEdge}
  for(const binding of [context.binding,'KeyY']){
    const wrong=describeAction(reload(saved.next),input,{...exit,binding})
    assert.equal(wrong.ok,false)
    assert.deepEqual(wrong.next,saved.next)
    assert.deepEqual(wrong.events,[])
  }
  for(const wrong of [{actor:'someone-else'},{key:'other'},{cancel:'KeyY'},{actor:'other',cancel:'KeyY'}]){
    const forged={...input,...wrong}
    const denied=describeAction(reload(saved.next),forged,{...exit,binding:forged.cancel})
    assert.equal(denied.reason,'prompt_conflict')
    assert.deepEqual(denied.next,saved.next)
    assert.deepEqual(denied.events,[])
  }
  const left=describeAction(reload(saved.next),input,exit)
  assert.equal(Object.hasOwn(left.next,'activePrompt'),false)
  assert.equal(left.receipt.binding,input.cancel)
  assert.equal(left.ok,true)
  assert.deepEqual(left.events,[])
  assert.equal(left.next.revision,saved.next.revision+1)
  assert.equal(left.next.focus,state.focus)
  assert.equal(Object.hasOwn(left.next,'returnFocus'),false)
  assert.deepEqual(left.next.settings,state.settings)
  assert.deepEqual(left.next.bindings,state.bindings)
  assert.deepEqual(describeAction(reload(left.next),input,exit),left)
  const delayed=describeAction(reload(left.next),input,context)
  assert.deepEqual(delayed,{...again,next:left.next})
  assert.deepEqual(record,before)
  return saved
}

test('busy dock decisions survive interruption, replay, exit and reverse load order',()=>{
  const [a,b]=cases()
  assert.equal(Object.hasOwn(a.input,'blocked'),false)
  assert.equal(b.input.blocked,null)
  assert.equal(b.state.revision,0)
  assert.equal(a.input.cost,0)
  assert.notEqual(a.context.planKey,b.context.planKey)
  const [first,second]=[a,b].map(exercise)
  assert.deepEqual(cases().reverse().map(exercise),[second,first])
  const foreign=describeAction(reload(first.next),b.input,b.context)
  assert.equal(foreign.reason,'world_conflict')
  assert.deepEqual(foreign.events,[])
  assert.deepEqual(foreign.next.acceptedEdges,first.next.acceptedEdges)
})

test('one-field refusals are retryable and restore focus without changing bindings',()=>{
  for(const {state,input,context,expected} of cases()){
    const focused={...state,...expected.changes}
    const recovered={...focused,focus:state.focus}
    delete recovered.returnFocus
    delete recovered.activePrompt
    for(const {field,value,reason} of expected.mutations){
      assert.notEqual(context[field],value)
      const changed={...context,[field]:value}
      const refusal={ok:false,next:state,events:[],reason,receipt:{field:'context.'+field}}
      assert.deepEqual(describeAction(reload(state),input,changed),refusal)
      assert.deepEqual(describeAction(reload(state),input,reload(changed)),refusal)
      assert.deepEqual(describeAction(reload(focused),input,{...changed,edge:'denied-8'}),
        {...refusal,next:recovered})
    }
    const reversed=describeAction(reload(state),input,
      {...context,candidates:context.candidates.slice().reverse()})
    assert.deepEqual(reversed.events,expected.events)
  }
})

test('world identity preserves exact UTF-16 code units through JSON',()=>{
  const [{state,input,context}]=cases()
  const seeds=['\u00e9','e\u0301','\ud800','\u{1f6f6}'.repeat(40)]
  const keys=seeds.map(seed=>{
    const planKey=JSON.stringify(['generator-test',seed,'world',1])
    const result=describeAction(reload(state),input,reload({...context,planKey}))
    assert.equal(result.ok,true)
    assert.equal(JSON.parse(reload(result).receipt.planKey)[1],seed)
    return result.next.planKey
  })
  assert.equal(new Set(keys).size,seeds.length)
  const tooLong=JSON.stringify(['generator-test',seeds.at(-1)+'x','world',1])
  const denied=describeAction(state,input,{...context,planKey:tooLong})
  assert.deepEqual(denied,{ok:false,next:state,events:[],reason:'invalid_world',receipt:{field:'context.planKey'}})
})

for(const {seed,state,input,context} of cases()){
  test('the dock reader releases only its active prompt on '+JSON.stringify(seed),()=>{
    const data=schemaDescribeAction(state,input,context)
    assert.equal(data.ok,true)
    const role=data.events[0].role
    const reply=reload({id:5,generation:2,schema:1,planKey:context.planKey,role,data})
    const read=(saved,action=input,changes={})=>receiveDescribeAction(saved,action,{
      ...context,describeAction:schemaDescribeAction,requestId:5,generation:2,role,reply,...changes
    })
    const accepted=read(state)
    assert.deepEqual(accepted,data)
    const active=reload(accepted.next)
    const before=reload(active)
    assert.equal(active.focus,input.actor)
    assert.equal(active.settings.muted,true)
    assert.deepEqual(read(active),{...data,events:[]})
    for(const change of [{generation:3},{reply:{...reply,schema:2}},{reply:{...reply,planKey:'foreign'}}]){
      const refused=read(active,input,change)
      assert.equal(refused.ok,false)
      assert.equal(refused.next,active)
      assert.deepEqual(refused.events,[])
      if(change.reply?.schema===2)assert.equal(refused.receipt.recovery,'reload_matching_world')
    }
    for(const overlap of [
      {...input,cancel:context.binding},
      {...input,bindings:[...input.bindings,input.cancel]}
    ]){
      for(const [action,request] of [
        [overlap,{}],
        [overlap,{edge:'inspect',phase:'inspect'}],
        [{...overlap,actor:'elsewhere'},{edge:'other'}],
        [overlap,{edge:'exit',phase:'exit'}],
        [overlap,{edge:'missing',candidates:[]}]
      ]){
        const denial=read(active,action,request)
        assert.equal(denial.reason,'binding_conflict')
        assert.equal(denial.receipt.field,'input.cancel')
        assert.equal(denial.next,active)
        assert.deepEqual(denial.events,[])
      }
      const rejected=read(active,overlap,{edge:'denied-new'})
      assert.equal(rejected.reason,'binding_conflict')
      assert.deepEqual(rejected.events,[])
      const restored={...active,focus:state.focus}
      delete restored.activePrompt
      delete restored.returnFocus
      assert.deepEqual(rejected.next,restored)
      assert.deepEqual(active,before)
      const retry=reload(rejected.next)
      assert.deepEqual(read(retry,overlap,{edge:'denied-new'}).next,restored)
      const next={...context,edge:'next-valid'}
      const valid=schemaDescribeAction(retry,input,next)
      assert.equal(valid.ok,true,valid.reason)
      assert.deepEqual(read(retry,input,{edge:next.edge,reply:{...reply,data:reload(valid)}}),valid)
      assert.equal(valid.events.length,1)
    }
  })
}
