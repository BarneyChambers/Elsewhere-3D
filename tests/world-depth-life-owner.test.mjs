import test from 'node:test'
import assert from 'node:assert/strict'
import * as life from '../src/world-depth/life/owner/index.js'
import fixture from '../src/world-depth/life/examples.json' with {type:'json'}
import {bindChooseRoutine} from '../src/world-depth/life/client/bind.js'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {StreetNetwork,streetTiles,trafficTileSize} from '../Elsewhere/src/traffic-network.js'
import {centerBox} from '../Elsewhere/src/math.js'
import A01 from './role-life/A01.json' with {type:'json'}
import A02 from './role-life/A02.json' with {type:'json'}
import A03 from './role-life/A03.json' with {type:'json'}
import A04 from './role-life/A04.json' with {type:'json'}
import savedA05 from './role-life/A05.json' with {type:'json'}
import savedA06 from './role-life/A06.json' with {type:'json'}
import savedA07 from './role-life/A07.json' with {type:'json'}
import savedA08 from './role-life/A08.json' with {type:'json'}
import savedA09 from './role-life/A09.json' with {type:'json'}
import savedA10 from './role-life/A10.json' with {type:'json'}
import savedA11 from './role-life/A11.json' with {type:'json'}
import savedA12 from './role-life/A12.json' with {type:'json'}
import savedA13 from './role-life/A13.json' with {type:'json'}
import savedA14 from './role-life/A14.json' with {type:'json'}
import savedA15 from './role-life/A15.json' with {type:'json'}
import savedA16 from './role-life/A16.json' with {type:'json'}

import {liveExample} from './survey-replay.mjs'

const [A05,A06,A07,A08,A09,A10,A11,A12,A13,A14,A15,A16]=[savedA05,savedA06,savedA07,savedA08,savedA09,savedA10,savedA11,savedA12,savedA13,savedA14,savedA15,savedA16].map(liveExample)
const {chooseRoutine}=life
const copy=value=>JSON.parse(JSON.stringify(value))
const same=assert.deepEqual
const fields=(row,keys)=>Object.fromEntries(keys.map(key=>[key,row[key]]))
const identity=['resident','role','home','occupation','wardrobe','socialRole','memory']
const pose=r=>[r.resident,r.commandId,r.revision,r.activity,r.place,r.edge,r.side,r.elapsedMs,r.tier]

// Cut before publication and after publication. Only one delta survives.
function publish(state,input,context){
  const bytes=JSON.stringify([state,input,context])
  const result=chooseRoutine(state,input,context)
  assert.ok(result.ok,result.reason)
  assert.equal(JSON.stringify([state,input,context]),bytes)
  same(chooseRoutine(...JSON.parse(bytes)),result)
  assert.equal(result.reason,null)
  assert.equal(result.next.revision,state.revision+1)
  assert.equal(result.next.history.length,result.next.revision)
  assert.equal(result.events.length,1)
  const {receipt:r}=result
  same(result.next.routines.filter(row=>row.resident===r.resident),[r])
  same(result.next.history.at(-1).receipt,r)
  same(result.events,[{id:JSON.stringify([r.planKey,'routine',r.commandId]),cause:r.commandId,
    kind:'routine',owner:r.owner,subjects:[r.resident,r.place],version:1,gameMs:r.gameMs,
    detail:{activity:r.activity,tier:r.tier,redirected:r.redirected,revision:r.revision}}])
  const [saved,payload,host]=copy([result.next,input,context])
  const retry=chooseRoutine(saved,payload,host)
  assert.equal(retry.next,saved)
  same(retry,{ok:true,next:saved,events:[],reason:null,receipt:r})
  return result
}

function denial(state,input,context,expected){
  const before=copy([state,input,context])
  const denied=chooseRoutine(state,input,context)
  assert.equal(denied.next,state)
  same(denied,{ok:false,next:state,events:[],...expected})
  same(chooseRoutine(...before),denied)
  same([state,input,context],before)
}

function original({state,input,context,expected}){
  const result=publish(state,input,context)
  const {receipt,journey,events,revision}=expected
  same(result,{ok:true,next:{...state,revision,routines:[receipt],history:[{input,receipt,journey}]},
    events,reason:null,receipt})
  return result
}

function at(base,state,{id,gameMs,tier,weather='clear',input=base.input}){
  const {context}=base
  const command={...context.command,id,revision:state.revision,payload:input}
  return {input,context:{...context,command,tier,weather,clock:{...context.clock,gameMs}}}
}

test('A-LIFE.A17 public chooseRoutine preserves one worker and one reservation through a full local day',()=>{
  same(Object.keys(life),['chooseRoutine'])
  assert.equal(chooseRoutine.length,3)
  const {state,input,context,expected,invalid,steps}=fixture
  assert.equal(state.schema,1)
  const first=original(fixture)
  assert.equal(first.next.history.length,expected.retryCount)
  denial(state,invalid.input,context,invalid.expected)
  let current=first.next
  for(const step of [steps.near,steps.work,steps.back,steps.home,steps.visit]){
    const row=at(fixture,current,step)
    const {next,receipt}=publish(current,row.input,row.context)
    same(fields(receipt,identity),fields(first.receipt,identity))
    same(fields(receipt,Object.keys(step.position)),step.position)
    same(next.routines,[receipt])
    current=copy(next)
  }
  // Recovering the original command never replaces today's social visit.
  same(chooseRoutine(current,input,context),{ok:true,next:current,events:[],reason:null,receipt:expected.receipt})
})

test('A-LIFE.A17 A01 required fields, A02 read and historical schema-1 compatibility',()=>{
  original(A01)
  for(const row of [A01,A02]){
    const {state,context,invalid}=row
    denial(state,invalid.input,context,invalid.expected)
  }
  const inspection=chooseRoutine(A02.state,A02.input,{...A02.context,phase:'inspect'})
  assert.equal(inspection.next,A02.state)
  same(inspection.events,A02.expected.events)
  same(fields(inspection.receipt,Object.keys(A02.expected.record)),A02.expected.record)
  const result=publish(A02.state,A02.input,A02.context)
  same(result.receipt,inspection.receipt)
  assert.equal(result.events.length,A02.compatibility.events)
  assert.equal(result.receipt.commandId,A02.compatibility.commandId)
  assert.equal(result.next.revision,A02.compatibility.revision)
})

// A03 and A04 were issued by different, older atlas builds. Do not rewrite
// either world key. A06 supplies the same test graph in this generator.
const pinned={reason:'wrong_world',receipt:{field:'state.planKey',route:'pinned-build'}}
test('A-LIFE.A17 A03 and A04 keep old worlds pinned and enforce bindings, mode and policy',()=>{
  for(const {state,input,context,expected,invalid} of [A03,A04]){
    assert.notEqual(JSON.parse(state.planKey)[0],GENERATOR_ID)
    denial(state,input,context,pinned)
    denial(state,invalid.input,invalid.context,pinned)
    same(state.edges,A06.state.edges)
    same(state.places,A06.state.places)
    same(input,A06.input)
    same(expected.journey,A06.expected.journey)
  }
  const {state,input,context,expected}=A06
  const foreign=A03.invalid.context.binding
  denial(state,input,{...context,binding:foreign},A03.invalid.expected)
  const g=A03.generation
  for(const row of g.cases){
    const fit=key=>{
      const {generation}=g.bindings[key]
      return generation===undefined?context.binding:{...context.binding,generation}
    }
    const binding=Array.isArray(row.binding)?row.binding.map(fit):fit(row.binding)
    const host={...context,binding,generation:g.context}
    const tracked={...state,generation:g.state}
    if(row.ok)same(publish(tracked,input,host).receipt,expected.receipt)
    else denial(tracked,input,host,g.refusal)
  }
  for(const [mode,policy,ok] of A04.modes){
    const scope={...state,mode}
    const host={...context,mode,clock:{...context.clock,mode,policy}}
    if(ok)same(publish(scope,input,host).receipt,expected.receipt)
    else assert.equal(chooseRoutine(scope,input,host).reason,'wrong_mode')
  }
  denial(state,A04.invalid.input,context,{reason:A04.invalid.expected.reason,receipt:A04.invalid.expected.receipt})
})

const inspect=context=>({...context,phase:'inspect',diagnostics:true})
function read(row){
  const {state,input,context,expected,invalid}=row
  const result=chooseRoutine(state,input,inspect(context))
  assert.equal(result.next,state)
  same(fields(result,Object.keys(expected)),expected)
  same(fields(result.receipt,Object.keys(expected.record)),expected.record)
  denial(invalid.state??state,invalid.input,inspect(invalid.context??context),invalid.expected)
  return result
}

test('A-LIFE.A17 A05 recovery, A06 closure and resource limits retain the original household',()=>{
  read(A05)
  denial(A05.state,A05.absent.input,inspect(A05.context),A05.absent.expected)
  const {state,input,context,invalid,steps,refusals}=A06
  const first=original(A06)
  denial(state,invalid.input,invalid.context,invalid.expected)
  for(const change of [...A06.resources,{id:'storm'}]){
    const work=copy(first.next)
    const target=work.places.find(p=>p.id===input.destination)
    if(change.remove)work.places=work.places.filter(p=>p!==target)
    else if(change.field)target[change.field]=change.value
    const step=change.id==='storm'?steps.storm:steps.closed
    const row=at(A06,work,step)
    const {receipt,next}=publish(work,input,row.context)
    same(fields(receipt,Object.keys(step.position)),step.position)
    same(next.routines,[receipt])
    assert.equal(receipt.place,input.fallback)
    assert.equal(receipt.redirected,true)
    work.places.find(p=>p.id===input.fallback).usable=false
    denial(work,input,row.context,refusals.unavailable)
  }
  const child=copy(state)
  child.residents[0].dependent=true
  denial(child,input,context,refusals.dependent)
})

test('A-LIFE.A17 A07 ranked inspections select the same complete command in every order',()=>{
  const {state,input,context,invalid,expected,commit}=A07
  for(const order of A07.permutations){
    const choices=order.map(i=>input[i])
    same(chooseRoutine(state,choices,context),expected)
    const result=publish(state,choices,{...context,phase:'commit'})
    same(result.receipt,expected.receipt)
    same(result.events,[commit.event])
    same(result.next.history[0].journey,commit.journey)
  }
  denial(invalid.state,invalid.input,invalid.context,invalid.expected)
})

test('A-LIFE.A17 A08 exact local windows, clock validity and separate tier capacities',()=>{
  read(A08)
  const {state,input,context}=A08
  function inspectCase(prior,request,host,expected){
    const scope=inspect(host)
    if(!expected.ok)return denial(prior,request,scope,expected)
    const result=chooseRoutine(prior,request,scope)
    assert.equal(result.next,prior)
    assert.equal(result.ok,true)
    if(expected.record)same(result.record,expected.record)
    if(expected.position)same(result.record,{...A08.expected.record,shift:request.shift,...expected.position})
  }
  for(const {gameMs,expected} of A08.clock)
    inspectCase(state,input,{...context,clock:{...context.clock,gameMs}},expected)
  for(const {budget,tier,expected} of A08.budgets)
    inspectCase({...state,budget},input,{...context,tier},expected)
  for(const {shift,expected} of A08.windows){
    const payload={...input,shift}
    inspectCase(state,payload,{...context,command:{...context.command,payload}},expected)
  }
})

test('A-LIFE.A17 A09 resumes a saved request only against matching host facts',()=>{
  const {state,input,context,invalid,refusals}=A09
  const baseline=original(A09)
  denial(state,invalid.input,invalid.context,invalid.expected)
  const held=chooseRoutine(state,input,{...context,phase:'inspect'})
  assert.equal(held.next,state)
  same(held.events,[])
  same(held.receipt,baseline.receipt)
  const pending=copy(held.pending)
  same(pending,{version:A09.pendingVersion,revision:state.revision,input,context})
  same(publish(copy(state),input,{...context,pending}),baseline)
  for(const [key,change] of [['version',{version:2}],['stale',{revision:1}],
    ['pending',{context:{...context,tier:'near'}}]]){
    denial(state,input,{...context,pending:{...pending,...change}},refusals[key])
  }
  const closed=copy(state)
  closed.places.find(p=>p.id===input.destination).open=false
  const alternate=publish(closed,input,{...context,pending})
  assert.equal(alternate.receipt.place,input.fallback)
  assert.equal(alternate.receipt.redirected,true)
})

test('A-LIFE.A17 A10 emits only the accepted alternative and A11 detaches each read',()=>{
  const {state,input,context,expected,invalid,alternatives}=A10
  same(publish(state,input,context),expected)
  const host=copy(context)
  delete host.command
  same(publish(state,alternatives,host),expected)
  denial(invalid.state,invalid.input,invalid.context,invalid.expected)
  const {record}=read(A11)
  assert.ok(Object.isFrozen(record))
  for(const name of A11.shared)assert.ok(Object.isFrozen(record[name]))
  const newer=copy(A11.state)
  newer.residents[0].memory.push(A11.memoryChange)
  const changed=chooseRoutine(newer,A11.input,inspect(A11.context))
  same(changed.record.memory,newer.residents[0].memory)
  same(record,A11.expected.record)
  assert.notEqual(changed.record.memory,newer.residents[0].memory)
})

test('A-LIFE.A17 A12 one contested door has one winner and a separately authorized redirect',()=>{
  const {state,input,context,rival,overlap,reconsider,invalid}=A12
  const alone=original(A12)
  const race={...context,contender:rival}
  const hold=chooseRoutine(state,input,{...race,phase:'inspect'})
  assert.equal(hold.next,state)
  same(hold.events,[])
  const winner=publish(state,input,{...race,pending:copy(hold.pending)})
  same(winner,{...alone,overlap})
  denial(state,invalid.input,invalid.context,invalid.expected)
  denial(winner.next,rival.input,{...rival.context,pending:copy(hold.contender)},overlap.refusal)
  const redirected=publish(winner.next,reconsider.input,reconsider.context)
  same(fields(redirected.receipt,Object.keys(reconsider.expected)),reconsider.expected)
  same(redirected.next.routines,[winner.receipt,redirected.receipt])
  for(const key of ['resident','door','socket'])assert.notEqual(winner.receipt[key],redirected.receipt[key])
})

test('A-LIFE.A17 A13 migration distinguishes prior releases from same-generator recoveries',()=>{
  for(const {state,seed} of A13.historical.checkpoints){
    const control=A13.controls.find(row=>row.seed===seed)
    assert.equal(JSON.parse(state.planKey)[0],A13.historical.release.generator)
    denial(state,control.input,control.context,pinned)
  }
  for(const {state,input,context,invalid,expected} of A13.controls){
    assert.equal(JSON.parse(state.planKey)[0],GENERATOR_ID)
    assert.equal(Object.hasOwn(state.history[0],'journey'),false)
    const result=publish(state,input,context)
    same(result,expected)
    same(result.next.history[0].receipt,state.history[0].receipt)
    assert.ok(result.next.history[0].journey)
    // A recovered inspection and a one-row partition may not bypass migration.
    const held=chooseRoutine(state,input,{...context,phase:'inspect'})
    assert.equal(held.next,state)
    assert.ok(held.pending)
    const restored={...context,pending:copy(held.pending)}
    same(publish(copy(state),input,restored),expected)
    const batch={...context,partitions:[[{input,context}]]}
    same(chooseRoutine(state,input,batch).next,expected.next)
    const later=at({input,context},expected.next,{id:'work',tier:'near',gameMs:input.shift.start})
    const joined=chooseRoutine(state,input,{...later.context,partitions:batch.partitions})
    const arrived=publish(expected.next,input,later.context)
    same(joined.next,arrived.next)
    same(joined.events,[...expected.events,...arrived.events])
    const missing=copy(state)
    missing.places=missing.places.filter(site=>site.id!==input.destination)
    for(const scope of [context,restored,batch,{...context,phase:'inspect'}]){
      denial(missing,input,scope,{reason:'incomplete_journey',
        receipt:{field:'state.history[0].journey',route:'pinned-build'}})
    }
    denial(invalid.state,invalid.input,invalid.context,invalid.expected)
  }
})

test('A-LIFE.A17 A14 a missing workplace uses its actual public refuge without rewriting the request',()=>{
  const view=read(A14)
  const {state,input,context,provider,expected}=A14
  const committed=publish(state,input,context)
  same(committed.receipt,view.receipt)
  assert.equal(committed.next.routines.length,1)
  assert.equal(committed.next.history[0].journey.available,false)
  assert.equal(committed.receipt.destination,expected.repair.rejected)
  const reopened=copy(committed.next)
  reopened.places.push(provider)
  const prior=chooseRoutine(reopened,input,inspect(context))
  same(prior.repair,A14.replay)
  same(prior.receipt,view.receipt)
  assert.equal(prior.next,reopened)
  const work={...state,places:[...state.places,provider]}
  const active=chooseRoutine(work,input,inspect(context))
  assert.equal(active.receipt.place,input.destination)
  assert.equal(active.repair,null)
})

// Use A15's controlled residents on real street geometry. The placement
// provider remains separate. Neither entry nor pavement comes from a stub.
function streets(world,state){
  const network=new StreetNetwork()
  for(const {id,patch} of streetTiles(world,world.home.p).reverse())network.attach(id,patch)
  const size=trafficTileSize
  const centre=world.home.p.map(x=>Math.floor(x/size+.5)*size)
  const features=new Map(world.query(centerBox(centre,2.5*size+48),19).map(f=>[f.id,f]))
  for(const {id,from,to,side} of state.edges){
    const lane=network.edges.get(id)
    assert.ok(lane.walk)
    same([lane.from.id,lane.to.id],[from,to])
    assert.equal(lane.way.includes('/pavement-1/')?'left':'right',side)
    assert.ok(lane.to.next.some(e=>e.walk&&e.to===lane.from&&e.way===lane.way))
  }
  const {resident,role,wardrobe}=state.residents[0]
  const entry={id:resident,role,wardrobe,planKey:state.planKey,generation:state.generation}
  return {entry,world,network,features}
}

function walk(street,prior,input,context,point){
  const result=publish(prior,input,context)
  const view=bindChooseRoutine(street,prior,result,context)
  assert.ok(view.ok,view.reason)
  assert.equal(view.pose.visible,context.tier==='near')
  same([view.placement.x,view.placement.z],point)
  return result
}

function batches(row){
  const {state,first,expected}=row
  const batch=name=>({...first.context,partitions:A15.batches[name].map(group=>group.map(key=>row[key]))})
  const single=chooseRoutine(state,first.input,batch('single'))
  same({...fields(single,['ok','events','reason','receipt','range']),journey:single.next.history[0].journey},expected)
  const joined=chooseRoutine(state,first.input,batch('joined'))
  same(joined.range,row.joined)
  same(joined.next.routines.map(pose),row.positions)
  assert.equal(joined.events.length,2)
  same(chooseRoutine(state,first.input,{...first.context,partitions:[[row.second],[first,row.second]]}),joined)
  denial(state,first.input,batch('negative'),row.refusal)
  const restricted=copy(state)
  restricted.residents[1].dependent=true
  denial(restricted,first.input,batch('joined'),A15.refusals.dependent)
}

test('A-LIFE.A17 A15 two actual streets survive a cold mid-commute promotion and return',async()=>{
  const saved=[],options={cacheScale:.12}
  for(const row of A15.cases){
    const {seed,state,first,town,expected}=row
    const world=new World(seed,options)
    assert.equal(world.home.name,town)
    assert.equal(state.planKey,JSON.stringify([world.generatorId,seed,'world',1]))
    batches(row)
    const far=publish(state,first.input,first.context)
    same(far.receipt,expected.receipt)
    const bytes=await saveWorld(world,{progress:{prior:state,first,far}})
    saved.push({row,bytes})
  }
  same(saved.map(s=>s.row.seed),['0','00'])
  for(const {row,bytes} of saved.reverse()){
    const {world,progress}=await restoreWorld(bytes,options)
    const {prior,first,far}=progress
    same(prior,row.state)
    same(first,row.first)
    const {input,context}=first
    const {shift}=input
    const {mid,points,duration,itinerary}=row
    const street=streets(world,prior)
    same(walk(street,prior,input,context,points[0]),far)
    const times=[mid,mid,shift.start,shift.end,shift.end+duration]
    const observations=[pose(far.receipt)]
    let current=far.next
    for(let i=1;i<times.length;i++){
      const request=at(first,current,{id:['commute','near','work','leave','home'][i],
        gameMs:times[i],tier:i===4?'far':'near'})
      const {receipt,next}=walk(street,current,input,request.context,points[i])
      same(fields(receipt,identity),fields(far.receipt,identity))
      same(next.routines,[receipt])
      observations.push(pose(receipt))
      if(i===1){
        same(points[0],points[1])
        const edge=prior.edges.find(e=>e.id===receipt.edge)
        assert.ok(receipt.elapsedMs>0&&receipt.elapsedMs<edge.ms)
        assert.equal(receipt.elapsedMs,far.receipt.elapsedMs)
      }
      if(receipt.activity==='work'){
        assert.equal(receipt.side,prior.edges.at(-1).side)
        const closed=copy(next)
        closed.places.find(place=>place.id===input.destination).open=false
        const fallback=at(first,closed,{id:'closed',gameMs:shift.start+100,tier:'near'})
        const diverted=walk(street,closed,input,fallback.context,points[5])
        assert.equal(diverted.receipt.place,input.fallback)
        same(diverted.next.routines,[diverted.receipt])
      }
      current=next
    }
    same(observations,itinerary)
    assert.equal(current.routines[0].place,input.home)
    assert.equal(current.routines[0].door,prior.places.find(p=>p.id===input.home).door)
  }
})

test('A-LIFE.A17 A16 explains the selected command and remembers why alternatives lost',()=>{
  const {state,input,context,invalid,expected}=A16
  const host={...context,diagnostics:true}
  const result=chooseRoutine(state,input,host)
  same(result,expected)
  same(chooseRoutine(state,input.toReversed(),host),expected)
  const saved=copy(result.next)
  saved.places.find(place=>place.id===result.receipt.destination).open=false
  const repeat=chooseRoutine(saved,input,host)
  assert.equal(repeat.next,saved)
  same(repeat.events,[])
  same(repeat.receipt,expected.receipt)
  same(repeat.diagnostics,{...expected.diagnostics,delta:A16.noChange})
  denial(invalid.state,invalid.input,{...invalid.context,diagnostics:true},invalid.expected)
  for(const [change,rejections] of Object.entries(A16.diversions)){
    const scope=copy(state)
    const request={...host,command:input.find(row=>row.command.id===result.receipt.commandId).command}
    const site=scope.places.find(p=>p.id===result.receipt.destination)
    if(change==='storm')request.weather='storm'
    else if(change==='closed')site.open=false
    else scope.places=scope.places.filter(p=>p!==site)
    const choice=chooseRoutine(scope,request.command.payload,request)
    same(choice.diagnostics.rejected,rejections)
    assert.equal(choice.receipt.place,result.receipt.fallback)
  }
})
