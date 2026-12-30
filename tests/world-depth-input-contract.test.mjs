import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {KeyBindings} from '../src/key-bindings.js'
import {describeAction} from '../src/world-depth/input/contract.js'
import {schemaDescribeAction} from '../src/world-depth/input/owner/schema.js'
import {receiveDescribeAction} from '../src/world-depth/input/client/receive.js'
import {secondaryDescribeAction} from '../src/world-depth/input/client/secondary.js'
import {readDescribeAction} from '../src/world-depth/input/owner/read.js'
import {refuseDescribeAction} from '../src/world-depth/input/owner/refuse.js'
import {orderDescribeAction} from '../src/world-depth/input/owner/order.js'
import {commitDescribeAction} from '../src/world-depth/input/owner/commit.js'
import {eligibleDescribeAction} from '../src/world-depth/input/owner/eligible.js'
import {World} from '../Elsewhere/src/world.js'
import {coastalPlaces,waterfront} from '../Elsewhere/src/coast.js'
import {boatSites} from '../Elsewhere/src/boat-sites.js'
import {berthOrder,boatSpawns} from '../src/boat-sites.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {bounds,centerBox,heading,pad,sub,tile} from '../src/geo.js'
import {HeldKeys,commandEvent,playContext} from '../src/input-keys.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {DriverInput} from '../src/drive-input.js'
import {padHelm,helmKey,helmHud} from '../src/boats/controls.js'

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

function atPier(seed){
  const w=new World(seed,{cacheScale:.05}),port=coastalPlaces(w).find(t=>t.form==='bay')
  const piers=waterfront(w,port).filter(f=>f.kind==='line'&&f.tags.man_made==='pier')
  const boats=boatSites(w,pad(bounds(piers.flatMap(f=>f.p)),14))
    .filter(s=>s.gate&&berthOrder(s)?.key==='dinghy')
  const gate=boats.find(s=>s.site==='marina')??boats[0]
  assert.ok(gate)
  const terrain=new Land(w),space=new Space(),tiles=[]
  const [x,z,a,b]=centerBox(gate.p,18)
  for(let i=tile(x);i<=tile(a);i++)for(let j=tile(z);j<=tile(b);j++){
    const sector=terrain.generate(i,j,0,'explore','coarse',0)
    tiles.push(sector)
    space.add(structuredClone(sector))
  }
  const spawn=boatSpawns(space,space.get(gate.p)).find(v=>v.id===gate.id)
  const p=spawn.boarding.p,yaw=heading(sub(spawn.p,p))
  const g=new Game({seed,town:port.name,p,centre:p,yaw},{mode:'explore',testKit:false})
  for(const sector of tiles)g.integrate(sector)
  g.readyAtSpawn()
  g.updateContext()
  assert.equal(g.prompt?.action,'helm')
  assert.equal(g.prompt.item.id,spawn.id)
  return {g,planKey:JSON.stringify([w.generatorId,w.seed,'world',1]),role:gate.gate.id,
    actor:g.prompt.item.id,distance2:g.prompt.d**2}
}

// Send a real helm offer through the two input owners before dispatch.
// Replaying the acknowledgement must never run KeyE again at the helm.
function boardWithRemap(){
  const examples=cases(),docks=examples.map(c=>atPier(c.seed))
  const results=[]
  for(const [i,{g,planKey,role,actor,distance2}] of docks.entries()){
    const {context,input,state:saved}=examples[i],other=docks[1-i]
    const keys=new KeyBindings(),held=new HeldKeys(),intent=choiceIntent(g)
    assert.ok(keys.assign('use',0,context.binding).ok)
    const loaded=new KeyBindings(reload(keys.save()))
    const raw=Object.assign(new Event('keydown',{cancelable:true}),{code:loaded.map.get('use')[0]})
    const action=loaded.resolve(playContext(g),raw),command=commandEvent(raw,action)
    command.preventDefault()
    assert.ok(raw.defaultPrevented)
    assert.equal(action.id,'use')
    assert.equal(command.code,'KeyE')
    assert.ok(held.press(raw.code,command.code)&&!held.press(raw.code,command.code))
    const bindings=loaded.save().overrides
    const state={...saved,planKey,bindings:{...saved.bindings,...bindings}}
    const prompt={...input,key:action.id,actor,bindings:bindings.use.slice()}
    const here={actor,role,planKey,version:1,priority:1,distance2,eligible:true}
    const request={...context,planKey,binding:raw.code,candidates:[here]}
    const preview=readDescribeAction(state,prompt,{...request,phase:'inspect'})
    assert.ok(preview.ok&&preview.next===state&&Object.isFrozen(preview.record)&&Object.isFrozen(preview.record.bindings))
    prompt.bindings[0]='KeyE'
    assert.deepEqual(preview.record.bindings,[raw.code])
    assert.equal(preview.receipt.audio,null)
    assert.equal(preview.receipt.icon,input.cue)
    const ref={key:action.id,actor,role,planKey,version:1,mode:context.mode,active:true,permission:true}
    const foreign={...here,planKey:other.planKey,actor:other.actor,role:other.role,priority:99}
    const scoped={...request,activeVersion:1,candidates:[foreign,here],
      references:[{...ref,planKey:other.planKey,role:other.role,actor:other.actor},ref]}
    const send=(changes={})=>eligibleDescribeAction(state,preview.record,{...scoped,...changes})
    for(const change of [{activeVersion:2},{references:[{...ref,permission:false}]},{capture:true}]){
      const denied=send(change)
      assert.ok(!denied.ok&&denied.next===state&&!denied.events.length)
    }
    if(context.mode==='assisted'){
      const early=send({heldMs:context.assistMs-1})
      assert.ok(early.ok&&early.next===state&&!early.events.length)
      assert.equal(early.receipt.remainingMs,1)
    }
    const data=send(),reply=reload({id:7,schema:1,generation:2,planKey,role,data})
    const read=s=>receiveDescribeAction(s,preview.record,{...scoped,reply,role,requestId:7,generation:2,
      describeAction:eligibleDescribeAction})
    const accepted=read(state)
    assert.deepEqual(accepted.events,[{key:action.id,actor,role,edge:context.edge}])
    inspectCurrentOffers(state,preview.record,scoped,here,ref,reply)
    followDockLabels(state,preview.record,scoped,reply,accepted)
    const commit=(s,c)=>commitDescribeAction(s,preview.record,c)
    const press={...scoped,expectedRevision:state.revision}
    const captured=refuseDescribeAction(state,preview.record,{...press,capture:true})
    assert.equal(captured.reason,'captured_input')
    assert.equal(captured.receipt.recovery,'release_capture')
    assert.ok(captured.next===state&&!captured.events.length)
    // Tie a second local offer with the tender. Enumeration cannot authorise
    // a different hull, and an ineligible offer cannot take the prompt.
    const rival={...here,actor:actor+'/other',role:'0/'+role}
    for(const candidates of [[here,rival],[rival,here]]){
      const order=list=>orderDescribeAction(state,preview.record,{...request,candidates:list})
      const stale=order(candidates)
      assert.ok(!stale.ok&&stale.reason==='focus_changed'&&!stale.events.length)
      assert.deepEqual(order(candidates.map(x=>x===rival?{...rival,eligible:false}:x)).events,accepted.events)
    }
    const written=commit(state,press)
    assert.deepEqual(written.events,accepted.events)
    assert.equal(written.receipt.audio,null)
    const restored=reload(written.next)
    for(const s of [state,restored]){
      const denied=commit(s,scoped)
      assert.ok(denied.reason==='invalid_revision'&&denied.next===s&&!denied.events.length)
    }
    const changed=commit(restored,{...press,expectedRevision:restored.revision})
    assert.ok(changed.reason==='revision_conflict'&&changed.next===restored&&!changed.events.length)
    assert.deepEqual(commit(restored,press),{...written,events:[]})
    g.interact(command.shiftKey,intent)
    assert.equal(g.helm?.id,actor)
    assert.equal(held.release(raw.code),command.code)
    assert.equal(loaded.resolve(playContext(g),{code:command.code}).id,'leaveHelm')
    assert.deepEqual(read(reload(accepted.next)),{...accepted,events:[]})
    const leave={...scoped,phase:'exit',edge:examples[i].exitEdge,
      binding:loaded.map.get('back')[0],references:[],candidates:[]}
    const exit=eligibleDescribeAction(accepted.next,preview.record,leave)
    const left=commit(restored,{...leave,expectedRevision:restored.revision})
    assert.ok(left.ok&&!left.events.length&&left.next.focus===saved.focus)
    assert.deepEqual(commit(reload(left.next),press),{...written,next:left.next,events:[]})
    assert.ok(exit.ok&&!exit.events.length)
    assert.equal(exit.next.focus,saved.focus)
    assert.deepEqual(exit.next.settings,saved.settings)
    assert.deepEqual(exit.next.bindings,state.bindings)

    const driver=new DriverInput(),buttons=Array.from({length:17},()=>({value:0,pressed:false}))
    const device={mapping:'standard',connected:true,buttons,axes:[0,0,0,0]},fired=[]
    const button=buttons[12],lights=g.helm.lights
    const sample=()=>padHelm(g,driver.poll([device],g.helm),(key,shift)=>{
      fired.push(key)
      helmKey(g,key,shift)
    })
    sample()
    button.pressed=true
    driver.deviceChanged(0)
    sample()
    assert.equal(g.helm.lights,lights)
    button.pressed=false
    sample()
    button.pressed=true
    sample()
    sample()
    assert.equal(driver.poll([device],null),null)
    sample()
    assert.deepEqual(fired,['KeyF'])
    assert.equal(g.helm.lights,!lights)
    assert.match(helmHud(g).hint,/Lights on/)
    results.push({planKey,role,actor,mode:context.mode,events:accepted.events,focus:exit.next.focus})
  }
  return results
}

test('a remapped press boards only the local tender and a held controller button cannot toggle on reconnect',()=>{
  const [a,b]=boardWithRemap()
  assert.notEqual(a.planKey,b.planKey)
  assert.notEqual(a.actor,b.actor)
})

// A neighbouring world or an older publication can share the exact pier
// and hull names. The host and prompt must agree on the surviving offer.
function inspectCurrentOffers(state,input,request,here,ref,reply){
  const {role}=here
  const deliver=(prior,batch,provider=eligibleDescribeAction)=>receiveDescribeAction(prior,input,{
    ...batch,reply,role,requestId:reply.id,generation:reply.generation,describeAction:provider
  })
  const clean={...request,candidates:[here],references:[ref]}
  const preview=readDescribeAction(state,input,{...clean,phase:'inspect'})
  assert.ok(preview.ok)
  for(const old of [{version:0},{planKey:request.candidates[0].planKey}]){
    const obsolete={...here,...old,priority:99}
    for(const candidates of [[obsolete,here],[here,obsolete]]){
      const mixed={...clean,candidates,references:[{...ref,...old},ref]}
      assert.deepEqual(readDescribeAction(state,input,{...mixed,phase:'inspect'}),preview)
      assert.deepEqual(deliver(state,mixed),reply.data)
      assert.deepEqual(deliver(state,mixed,schemaDescribeAction),reply.data)
      const replay=deliver(reload(reply.data.next),mixed)
      assert.deepEqual(replay,{...reply.data,events:[]})
      const removed=deliver(state,{...mixed,candidates:[obsolete]})
      assert.ok(!removed.ok&&removed.next===state&&!removed.events.length)
    }
  }
  const other=request.candidates[0].role
  for(const [change,reason] of [
    [{candidates:[here,{...here}]},'invalid_focus'],
    [{references:[ref,{...ref}]},'invalid_focus'],
    [{candidates:[here,{...here,role:other,priority:0}],references:[ref,{...ref,role:other}]},'role_conflict']
  ]){
    const denied=deliver(state,{...clean,...change})
    assert.equal(denied.reason,reason)
    assert.ok(!denied.ok&&denied.next===state&&!denied.events.length)
  }
}

// Follow the same physical offer and its host packet through B04. Reading
// the map, retrying a delivery or refusing it never sends a second key.
function followDockLabels(action,input,context,reply,primary) {
  const state={action,pending:null,completed:[]}
  const request={...context,requestId:reply.id,generation:reply.generation,role:reply.role,controller:true}
  const read=(state,context,pad=true)=>secondaryDescribeAction(state,input,context,pad)
  const preview=read(state,{...request,phase:'inspect'},false)
  assert.ok(preview.visible&&!preview.events.length&&!preview.dispatch)
  assert.equal(preview.next,state)
  assert.ok(!Object.hasOwn(preview.view.panels,'controller'))
  const pending=read(state,request)
  assert.ok(pending.dispatch&&!pending.events.length&&!pending.visible)
  const interrupted=reload(pending.next)
  for(const packet of [{...reply,id:8},{...reply,generation:1},
    {...reply,data:{...reply.data,receipt:{...primary.receipt,hint:'a different action'}}}]){
    const refused=read(interrupted,{...request,reply:packet})
    assert.ok(!refused.ok&&!refused.visible&&!refused.dispatch)
    assert.equal(refused.next,interrupted)
    assert.equal(refused.view,null)
    assert.deepEqual(refused.events,[])
  }
  const answer=read(interrupted,{...request,reply})
  const {receipt,view}=answer
  assert.ok(answer.ok&&answer.visible&&!answer.dispatch,answer.reason)
  assert.deepEqual(answer.next.action,primary.next)
  assert.deepEqual(answer.events,primary.events)
  assert.deepEqual(receipt,primary.receipt)
  assert.equal(receipt.audio,null)
  assert.ok(Object.isFrozen(view)&&Object.isFrozen(view.bindings)&&Object.isFrozen(view.panels))
  for(const name of ['keyboard','controller','world','map'])assert.equal(view.panels[name],receipt.hint)
  for(const k of ['planKey','binding','edge','actor','mode','icon','cost','cancel','remainingMs'])
    assert.equal(view[k],receipt[k])
  assert.equal(view.role,reply.role)
  assert.equal(view.revision,action.revision+1)
  assert.deepEqual(view.bindings,input.bindings)
  assert.notEqual(view.bindings,input.bindings)
  const saved=reload(answer.next)
  const copy=reload(saved)
  for(const changes of [{layer:'hidden'},{capture:true},{remap:'cancelled'},{remap:'conflict'}]){
    const refused=read(saved,{...request,edge:'press/other',requestId:8,...changes})
    assert.ok(!refused.ok&&!refused.visible&&!refused.events.length&&!refused.dispatch)
    assert.deepEqual(refused.view,view)
    assert.equal(refused.next.action.focus,action.focus)
    assert.deepEqual(refused.next.action.bindings,action.bindings)
    assert.deepEqual(refused.next.action.acceptedEdges,primary.next.acceptedEdges)
    assert.deepEqual(saved,copy)
  }
  const retried=read(saved,{...request,reply})
  assert.equal(retried.next,saved)
  assert.ok(!retried.events.length&&!retried.visible&&!retried.dispatch)
  assert.deepEqual(retried.view,view)
  const unplugged=read(saved,{...request,reply},false)
  assert.equal(unplugged.next,saved)
  assert.ok(!unplugged.visible&&!unplugged.events.length)
  assert.equal(unplugged.view.panels.map,view.panels.map)
  assert.ok(!Object.hasOwn(unplugged.view.panels,'controller'))
  const leave={...request,phase:'exit',edge:'exit/other',binding:input.cancel,requestId:8,candidates:[],references:[]}
  const last=read(saved,leave)
  assert.ok(last.dispatch&&!last.events.length&&!last.visible)
  assert.deepEqual(last.view,view)
  const data=eligibleDescribeAction(saved.action,input,leave)
  const closed=read(reload(last.next),{...leave,reply:{...reply,id:8,data}})
  assert.ok(closed.ok&&!closed.visible&&closed.view===null,closed.reason)
  assert.equal(closed.next.action.focus,action.focus)
  assert.equal(closed.next.action.revision,action.revision+2)
  const late=read(reload(closed.next),{...request,reply})
  assert.ok(late.ok&&!late.visible&&!late.events.length&&!late.dispatch)
  assert.equal(late.view,null)
  assert.deepEqual(late.next,closed.next)
}
