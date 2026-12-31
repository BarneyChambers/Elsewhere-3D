import test from 'node:test'
import assert from 'node:assert/strict'
import examples from '../Elsewhere/src/world-depth/reg/examples.json' with {type:'json'}
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {world} from './fixture.mjs'
import {MapControls} from '../src/map-controls.js'
import {CoopSession} from '../src/coop-session.js'
import {receiveCompileRegions} from '../src/world-depth/reg/client/receive.js'
import {bindCompileRegions} from '../src/world-depth/reg/client/bind.js'
import {intentCompileRegions} from '../src/world-depth/reg/client/intent.js'
import {syncCompileRegions} from '../src/world-depth/reg/client/sync.js'
import {secondaryCompileRegions} from '../src/world-depth/reg/client/secondary.js'
import {visibilityCompileRegions} from '../src/world-depth/reg/client/visibility.js'
import {roomVisits} from '../src/world-depth/id/owner/room-visits.js'
import intent from '../evidence/A/A-REG.B04/vector.json' with {type:'json'}
import denied from '../evidence/A/A-REG.B05/vector.json' with {type:'json'}
import sync from '../evidence/A/A-REG.B06/vector.json' with {type:'json'}
import secondary from '../evidence/A/A-REG.B07/vector.json' with {type:'json'}
import visibility from '../evidence/A/A-REG.B08/vector.json' with {type:'json'}
import release from '../evidence/A/A-REG.B09/vector.json' with {type:'json'}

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

test('A-REG.B05 a rejected visit clears the preview and the same map can retry',async()=>{
  const {input,expected,refusal}=denied
  const g=world({mode:'explore'})
  g.districtStops={planKey:viewWorldKey(g.seed),rows:wire(input.stops)}
  g.marker=wire(input.marker)
  const old={marker:g.marker,districtStops:g.districtStops}
  const results=[input.first,input.retry]
  const app={game:g,panelId:'map',world:{ask(operation,task){
    assert.equal(operation,'districts')
    assert.equal(task.foot,null)
    return wire(results.shift())
  }}}
  const map=app.map={g,app,center:g.p.slice(),preview:{key:'unchecked'},draw(){}}
  const controls=new MapControls(map),prior=globalThis.document
  const button={setAttribute(name,value){this[name]=value}},updates={}
  try{
    globalThis.document={getElementById:id=>({mapDistrict:button,mapUpdates:updates})[id]}
    controls.group='districts'
    await controls.findDistrict(false)
    assert.equal(map.preview,expected.preview)
    assert.equal(map.searching,null)
    assert.equal(button['aria-busy'],String(expected.inputLocked))
    assert.equal(controls.districtDenial.reason,refusal.code)
    assert.equal(controls.districtDenial.action,refusal.action)
    assert.match(updates.textContent,/Could not verify visited districts/)
    assert.doesNotMatch(updates.textContent,/Saved destination|Checked your|DS0/)
    for(const key of denied.unchanged)assert.equal(g[key],old[key])
    await controls.findDistrict(false)
    assert.equal(controls.districtDenial,null)
    assert.match(updates.textContent,/Checked your visited districts/)
    for(const role of expected.verified)assert.ok(updates.textContent.includes(role))
    assert.deepEqual(results,[])
    assert.deepEqual(g.districtStops.rows,input.stops)
    assert.deepEqual(g.marker,input.marker)
  }finally{
    controls.dispose()
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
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

test('A-REG.B07 both guide consumers keep the accepted route on a crossed delivery',()=>{
  for(const [index,row] of examples.cases.entries()){
    const {state:saved,context,envelope}=exchange(row)
    const {request}=context,payer='worker'
    const bound=bindCompileRegions(saved,envelope,{...context,settlement:request.settlements[0]})
    assert.ok(bound.ok,bound.reason)
    const {ok,reason,receipt}=receiveCompileRegions(saved,wire(envelope),context)
    const first=intentCompileRegions({saved,pending:null,history:[]},secondary.input,{...context,payer})
    const command=first.next.pending
    const ack=intentCompileRegions(first.next,{kind:'ack',id:command.id},{...context,payer,
      observation:{command,outcome:{ok,reason,receipt}},reply:{command,envelope}})
    assert.equal(ack.receipt.status,'acknowledged')
    const record={actor:payer,revision:saved.revision,request,envelope}
    const reopened=syncCompileRegions(saved,{action:'reload',record},{...context,actor:payer,acknowledged:null})
    const {outcome}=ack.receipt,prior=wire(bound.receipt)
    const shown=secondaryCompileRegions(bound.receipt,outcome)
    assert.ok(shown.ok,shown.reason)
    assert.deepEqual(shown.receipt,{role:receipt.destination.role,countyFunction:receipt.destination.countyFunction,
      width:receipt.width,reservationEligible:true,travelEligible:false,...secondary.expected[index]})
    assert.deepEqual(secondaryCompileRegions(bound.receipt,outcome,reopened.receipt.view),shown)
    const crossed=wire(outcome)
    crossed.receipt.destination.progressKey='different reservation'
    const failed=secondaryCompileRegions(bound.receipt,crossed)
    assert.equal(failed.reason,secondary.refusal.code)
    assert.equal(failed.receipt.field,secondary.refusal.field)
    assert.equal(failed.next,bound.receipt)
    assert.deepEqual(failed.events,[])
    for(const field of secondary.unchanged)assert.deepEqual(failed.next[field],prior[field])
    const changed=wire(reopened.receipt.view)
    changed.metres++
    assert.equal(secondaryCompileRegions(bound.receipt,outcome,changed).receipt.field,'view')
    assert.deepEqual(secondaryCompileRegions(bound.receipt,outcome),shown)
  }
})

test('A-REG.B08 only the original seat sees its confirmed personal footprint',async()=>{
  const {input:{role,epoch,rows},expected,refusal}=visibility
  const g=world({mode:'explore'}),planKey=viewWorldKey(g.seed)
  g.districtStops={planKey,rows:wire(rows)}
  g.marker=[19,31]
  const owner={g,role,epoch,active:true},visibleTo=visibilityCompileRegions(owner)
  const outcome={book:{planKey,rows:[rows[0]]},here:null,diagnostic:'private survey',inventory:['private item']}
  const hidden={get book(){return assert.fail('looked up private coordinates for a different player')}}
  assert.equal(visibleTo({...owner},hidden),expected.otherSeat)
  assert.equal(visibleTo({...owner,role:'host'},hidden),expected.otherSeat)
  const shown=visibleTo(owner,outcome)
  assert.deepEqual(shown,{book:outcome.book,here:null})
  assert.deepEqual(shown.book.rows.map(r=>r.role),expected.owner)
  shown.book.rows[0].at[0]++
  assert.deepEqual(g.districtStops.rows,rows)
  const forged=wire(outcome)
  forged.book.rows[0].at[0]++
  assert.equal(visibleTo(owner,forged),refusal.publicValue)
  assert.equal(visibleTo(owner,{...outcome,here:'DS02'}),refusal.publicValue)
  const before={districtStops:wire(g.districtStops),marker:wire(g.marker)}
  const replies=[]
  const visit=roomVisits({current:seat=>seat===owner,send:(seat,m)=>replies.push(m),
    terrain:{ask:async()=>({known:expected.owner,here:null})},
    save(){assert.fail('viewing the list wrote a new footprint')}})
  await visit(owner,{op:'districts',remember:false,seq:1,epoch})
  assert.deepEqual(replies,[{type:'districts',seq:1,book:outcome.book,here:null}])
  const delayed=visit(owner,{op:'districts',remember:false,seq:2,epoch})
  owner.epoch++
  await delayed
  assert.equal(replies.length,1)
  assert.equal(visibleTo(owner,hidden),expected.replacement)
  for(const field of visibility.unchanged)assert.deepEqual(g[field],before[field])
})

test('A-REG.B09 a replaced map releases its pending read and ignores old room notifications',()=>{
  const g=world({mode:'explore'}),original=new CoopSession({}),next=new CoopSession({})
  original.game=next.game=g
  g.marker=[5,3]
  g.districtStops={planKey:viewWorldKey(g.seed),rows:wire(denied.input.stops)}
  const saved={marker:g.marker,districtStops:g.districtStops}
  const app={game:g,panelId:'map',online:original}
  const map=app.map={g,app,draw(){assert.fail('an obsolete room changed the Field Map')}}
  const controls=new MapControls(map),prior=globalThis.document
  let cancelled=0
  const updates=[]
  try{
    globalThis.document={getElementById:()=>null}
    controls.group='districts'
    controls.findDistrict=remember=>updates.push(remember)
    controls.bind({},()=>{})
    const lost=original.districtLost,ready=original.districtReady
    original.districtRequest={finish(result){
      assert.equal(result,null)
      original.districtRequest=null
      cancelled++
    }}
    controls.bind({},()=>{})
    // Old callbacks are stale even while the same session remains visible.
    lost()
    ready()
    const rebound=original.districtReady
    app.online=next
    controls.bind({},()=>{})
    rebound()
    assert.deepEqual(updates,release.refusal.events)
    assert.equal(original.districtReady,null)
    assert.equal(original.districtLost,null)
    assert.equal(cancelled,release.expected.oldRequestsCancelled)
    const current=next.districtReady
    current()
    assert.deepEqual(updates,[false])
    controls.dispose()
    controls.dispose()
    current()
    assert.equal(updates.length,release.expected.updates)
    assert.equal([next.districtReady,next.districtLost].filter(Boolean).length,release.expected.activeAfterClose)
    for(const field of release.unchanged)assert.equal(g[field],saved[field])
  }finally{
    controls.dispose()
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})
