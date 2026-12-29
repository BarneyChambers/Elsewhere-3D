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
import {heading,tile} from '../src/geo.js'
import {input} from './fixture.mjs'
import {chooseSpawn} from '../src/spawn.js'
import {SharedState,validateGroup,restoreState} from '../src/shared-state.js'
import {action,openSource} from '../src/server-actions.js'
import {reconcileCrewLedger} from '../src/room-ledger.js'
import {writeNote,recallNote} from '../src/field-log.js'
import {gameFormat,runId,exportRun} from '../src/saves.js'
import {backupBody,copyStart,readBackup,validateLocalRun} from '../src/run-session.js'
import {checkMapCopy} from '../src/recovery.js'
import legacy from './fixtures/save-boundaries/legacy.json' with {type:'json'}

const current=()=>true
const options={cacheScale:.06}
const pair={game:gameFormat,generator:GENERATOR_ID,atlas:GENERATOR_ID,pin:GENERATOR_ID}
const wire=x=>JSON.parse(JSON.stringify(x))
const active=s=>s.slots[s.active]
const read=(text,source)=>readBackup(new Blob([text]),current,source)
const digest=text=>createHash('sha256').update(text).digest('hex')
const file=(world,checkpoint,copies)=>saveWorld(world,{progress:{checkpoint,copies}})

function profile(world,saved,baseFile,migrations=[]){
  const lead=runId(saved),crew=saved.partner
  const key=JSON.stringify([GENERATOR_ID,world.seed,'world',1])
  const role='crew-pack',entity=crew.id,at=[crew.p[0],crew.y,crew.p[1]]
  const plan={key,seed:world.seed,version:1,bindings:[{role,id:entity,siteId:entity,level:0,slot:0,at}]}
  const request={schema:1,planKey:key,role,entity,level:0,slot:0}
  const got=resolveRole({planKey:key},request,{plan,lookup,pair})
  assert.ok(got.ok,got.reason)
  const {schema,planKey,siteId}=got.receipt
  const binding={schema,planKey,siteId,role,entity}
  const base={world:key,schema,seq:6,shared:{role,entity,siteId,cargo:'beans',count:saved.cache[entity].beans},
    progress:{lead,companion:entity,visits:saved.fieldNotes?.length??0}}
  const baseDigest=digest(baseFile),context={lead,generator:GENERATOR_ID,baseDigest,base,binding,available:1}
  const state={active:0,slots:[{...base,lead,baseDigest,receipts:[],changes:[]},null],migrations}
  function change(seq,kind,subject,amount){
    const id=JSON.stringify([lead,entity,seq])
    return {world:key,schema,seq,lead,baseDigest,receipts:[id],
      changes:[{id,schema,seq,target:entity,kind,subject,amount,lead}]}
  }
  function source(checkpoint,text,input,result){
    const published={active:checkpoint.active,slot:active(checkpoint),digest:digest(text),migrations:checkpoint.migrations}
    const frame=result?{mode:'host',input,context,result}:{mode:'local',input,context}
    return wire({baseFile,published,frame})
  }
  return {state,context,change,source}
}

async function rejected(archive,source,reason){
  const before=wire(source)
  const result=await read(archive,source)
  assert.equal(result.saved,undefined)
  assert.equal(result.ledger.reason,reason)
  assert.equal(result.ledger.published,null)
  assert.deepEqual(result.ledger.events,[])
  assert.deepEqual(source,before)
}

// The earlier game's exact retained bytes are the source of the explicit
// copy, never the active slot of a newer build.
async function migrate(row){
  const {seed,raw,text}=row,world=new World(seed,options)
  const original=JSON.parse(raw).state
  await assert.rejects(read(text),{code:'DIFFERENT_GENERATOR'})
  const launch=copyStart(validateLocalRun(structuredClone(original),seed))
  const start={...chooseSpawn(world,launch.nonce,launch.saved.p),seed}
  const g=new Game(start,structuredClone(launch))
  g.integrate(new Land(world).generate(...start.p.map(tile),0,g.mode,'coarse',g.nonce))
  g.readyAtSpawn(true)
  checkMapCopy(g,launch.mapCopy)
  const baseFile=await backupBody({game:g},null,current)
  const migrated=await read(baseFile,{original:raw,launch})
  assert.ok(migrated.saved,migrated.problem)
  const {saved,migrations}=migrated,id=original.partner.id
  assert.notEqual(runId(original),runId(saved))
  assert.equal(saved.partner.id,id)
  assert.deepEqual(saved.cache[id],{beans:2,bandage:1})
  assert.deepEqual(migrations,[{copy:runId(saved),from:JSON.stringify([original.savedGenerator,seed,'world',1]),
    to:JSON.stringify([GENERATOR_ID,seed,'world',1]),sourceDigest:digest(raw),targetDigest:digest(baseFile)}])
  assert.ok(Object.isFrozen(migrations)&&Object.isFrozen(migrations[0]))
  assert.equal((await read(baseFile,{original:raw,launch:copyStart(original)})).saved,undefined)
  assert.ok((await read(baseFile,{original:raw,launch:wire(launch)})).saved)
  for(const drift of [{seed:seed==='0'?'00':'0'},{mode:'survival'},{nonce:launch.nonce+1},
    {mapCopy:{}},{mapCopy:{...launch.mapCopy,vehicleY:100}}])
    assert.equal((await read(baseFile,{original:raw,launch:{...launch,...drift}})).saved,undefined)
  assert.equal((await read(baseFile,{original:legacy.rows.find(r=>r.seed!==seed).raw,launch})).saved,undefined)
  for(const edit of [s=>s.cache[id].beans++,s=>s.health--,s=>s.cache['drop/camp-kit'].wood++]){
    const altered=wire(saved)
    edit(altered)
    const changed=await exportRun(altered)
    assert.ok((await read(changed)).saved)
    const blocked=await read(changed,{original:raw,launch})
    assert.equal(blocked.saved,undefined)
    assert.equal(blocked.migrations,undefined)
  }
  const {state,change,source}=profile(world,saved,baseFile,migrations)
  assert.ok(writeNote(g,'Trail','Back with '+g.partner.name,undefined,g.partner.p))
  const visit=await backupBody({game:g},null,current)
  const seven=change(7,'lead.visit',id,g.fieldNotes.length-(saved.fieldNotes?.length??0))
  const prepared=await read(await file(world,state,[baseFile,null]),source(state,baseFile,seven))
  assert.equal(prepared.ledger.staged,true)
  assert.equal(prepared.saved,undefined)
  const committed=prepared.ledger.next
  const archive=await file(world,committed,[baseFile,visit])
  const restored=await read(archive,source(committed,visit,seven))
  assert.deepEqual(restored.ledger.next.migrations,migrations)
  assert.deepEqual(active(restored.ledger.next).receipts,seven.receipts)
  assert.deepEqual(restored.saved.cache[id],original.cache[id])
  assert.deepEqual(restored.saved.fieldNotes,g.fieldNotes)
  const stale=source(committed,visit,seven)
  stale.published.migrations[0].sourceDigest=digest(text)
  await rejected(archive,stale,'checkpoint_conflict')
  const missing=source(committed,visit,seven)
  delete missing.published.migrations
  await rejected(archive,missing,'checkpoint_conflict')
  const damaged=wire(committed)
  damaged.migrations[0].targetDigest=digest(raw)
  await rejected(await file(world,damaged,[baseFile,visit]),source(damaged,visit,seven),'invalid_checkpoint')
  const foreign=wire(committed)
  foreign.migrations[0].copy=runId(original)
  await rejected(await file(world,foreign,[baseFile,visit]),source(foreign,visit,seven),'checkpoint_conflict')
  assert.equal(row.raw,raw)
  assert.equal(row.text,text)
  const content=wire(saved)
  assert.ok(content.slot)
  delete content.slot
  return {seed,companion:id,contentDigest:digest(await exportRun(content)),
    sourceDigest:digest(raw),targetDigest:digest(baseFile),copy:runId(saved),
    migrations:restored.ledger.next.migrations.length,last:restored.ledger.receipt.seq}
}

function approach(game,role){
  const start=game.p.slice(),target=game.partner.p.slice()
  const distance=()=>Math.hypot(game.p[0]-target[0],game.p[1]-target[1])
  const walk={...input,w:true}
  let steps=0
  while(distance()>1.45&&steps<280){
    game.camYaw=heading([target[0]-game.p[0],target[1]-game.p[1]])
    game.walk(walk,1/30)
    steps++
  }
  for(let i=0;i<12;i++)game.walk(input,1/30)
  const end=game.p.slice(),metres=Math.hypot(end[0]-start[0],end[1]-start[1])
  assert.ok(distance()<2.4&&steps>0&&metres>.1,JSON.stringify({role,start,target,steps,end,metres}))
  return {role,start,target,steps,end,metres}
}

function openRoom(world,previous){
  const approaches=[]
  const settings={seed:world.seed,mode:'explore',nonce:0}
  const room=new SharedState(settings,previous?.shared)
  const land=new Land(world)
  function join(role){
    const saved=previous&&restoreState(settings,previous.personal[role],previous.shared)
    const start={...chooseSpawn(world,settings.nonce,saved?.p),seed:world.seed}
    const game=new Game(start,{...settings,saved,testKit:false})
    room.bind(role,game)
    game.integrate(land.generate(...start.p.map(tile),0,game.mode,'coarse',game.nonce))
    game.readyAtSpawn(!!saved)
    room.sync()
    if(!saved){
      const source=game.partner.id
      approaches.push(approach(game,role))
      assert.ok(action(game,{cmd:'contactAction',k:'join',source}))
      action(game,{cmd:'contactAction',k:'packs',source})
      assert.equal(openSource(game)?.id,source)
    }
    return game
  }
  const host=join('host'),guest=join('guest')
  return {room,host,guest,approaches}
}

function snapshot(room){
  const {personal,shared}=room.checkpointGroup()
  validateGroup(room.settings,personal,shared)
  const saved=restoreState(room.settings,personal.host,shared)
  assert.equal(shared.cache[saved.partner.id],undefined)
  assert.equal(personal.guest.cache[saved.partner.id],undefined)
  return saved
}

// The edited files are valid imports by themselves. Only the host can
// tell that part of their contents belongs to a different checkpoint.
async function rejectForeignProgress(room,prior,input,context,saved){
  const original=wire(prior),before=room.checkpointGroup()
  for(const edit of [s=>s.health--,s=>s.cache['drop/camp-kit'].wood++]){
    const altered=wire(saved)
    edit(altered)
    const text=await exportRun(altered)
    const opened=await read(text)
    assert.deepEqual(opened.saved,altered)
    const response=await reconcileCrewLedger(room,room.games.get('host'),prior,input,context,text)
    assert.equal(response.next,prior)
    assert.equal(response.reason,'checkpoint_conflict')
    assert.equal(response.receipt.field,'host.copy')
    assert.equal(Object.hasOwn(response,'nativeDigest'),false)
    assert.deepEqual(response.events,[])
    assert.deepEqual(prior,original)
    assert.deepEqual(room.checkpointGroup(),before)
  }
}

async function exerciseRoom(seed){
  const world=new World(seed,options)
  const {room,host,guest,approaches}=openRoom(world)
  const base=snapshot(room),baseFile=await exportRun(base)
  const id=base.partner.id,other=guest.partner.id
  assert.notEqual(id,other)
  const {state,context,change,source}=profile(world,base,baseFile)
  const request={cmd:'stow',k:'beans',source:id,count:1}
  assert.equal(action(guest,request),false)
  assert.equal(action(host,request),true)
  const transferred=snapshot(room)
  const cargo=await exportRun(transferred)
  const seven=change(7,'cargo.add','beans',transferred.cache[id].beans-base.cache[id].beans)
  assert.equal(seven.changes[0].amount,1)
  assert.equal(base.bag.beans,(transferred.bag.beans??0)+1)
  const before=room.checkpointGroup()
  const denied=await reconcileCrewLedger(room,guest,state,seven,context,cargo)
  assert.equal(denied.reason,'permission_denied')
  assert.equal(denied.next,state)
  const excess=change(7,'cargo.add','beans',2)
  const refused=await reconcileCrewLedger(room,host,state,excess,context,cargo)
  assert.equal(refused.reason,'checkpoint_conflict')
  assert.equal(refused.next,state)
  assert.equal((await reconcileCrewLedger(room,host,state,seven,context)).reason,'checkpoint_conflict')
  assert.equal((await reconcileCrewLedger(room,host,state,seven,context,transferred)).reason,'checkpoint_conflict')
  for(const [key,value] of [['replica',true],['guest',true],['serverReplica',true],['metroParty',null],
    ['parcelReaders',null],['nonce',host.nonce+1]]){
    const had=Object.hasOwn(host,key),old=host[key]
    host[key]=value
    try{
      const stale=await reconcileCrewLedger(room,host,state,seven,context,cargo)
      assert.equal(stale.reason,'permission_denied')
      assert.equal(stale.next,state)
      assert.deepEqual(stale.events,[])
    }finally{if(had)host[key]=old;else delete host[key]}
  }
  await rejectForeignProgress(room,state,seven,context,transferred)
  const first=await reconcileCrewLedger(room,host,state,seven,context,cargo)
  assert.ok(first.ok,first.reason)
  assert.equal(first.nativeDigest,digest(cargo))
  assert.deepEqual(room.checkpointGroup(),before)
  const initial=await file(world,state,[baseFile,null])
  const pending=await read(initial,source(state,baseFile,seven,first))
  assert.equal(pending.saved,undefined)
  assert.equal(pending.ledger.staged,true)
  assert.deepEqual(pending.ledger.receipt,first.receipt)
  const accepted=pending.ledger.next
  assert.deepEqual(accepted,first.next)
  assert.deepEqual(active(accepted).receipts,seven.receipts)
  assert.equal(active(accepted).shared.count,transferred.cache[id].beans)
  assert.ok(writeNote(host,'Trail','Visit with '+host.partner.name,undefined,host.partner.p))
  const visited=snapshot(room),visit=await exportRun(visited)
  const eight=change(8,'lead.visit',id,visited.fieldNotes.length-(transferred.fieldNotes?.length??0))
  const stale=await reconcileCrewLedger(room,host,accepted,seven,context,cargo)
  assert.equal(stale.reason,'checkpoint_conflict')
  const second=await reconcileCrewLedger(room,host,accepted,eight,context,visit)
  assert.ok(second.ok,second.reason)
  assert.equal(second.nativeDigest,digest(visit))
  const interrupted={...second.next,active:accepted.active}
  const files=[visit,cargo],archive=await file(world,interrupted,files)
  const recovered=await read(archive,source(accepted,cargo,seven))
  assert.equal(recovered.ledger.receipt.seq,7)
  assert.deepEqual(active(recovered.ledger.next).receipts,seven.receipts)
  assert.equal(recovered.saved.fieldNotes,undefined)
  assert.deepEqual(recovered.saved.cache[id],{beans:2,bandage:1})

  // A fresh room recovers both seat-specific packs from its real split
  // checkpoint. The old actor object can no longer answer for this seat.
  const text=await saveWorld(world,{progress:room.checkpointGroup()})
  const {world:cold,progress}=await restoreWorld(text,options)
  const reopened=openRoom(cold,progress)
  const report=(actor,s,i,native=visit)=>reconcileCrewLedger(reopened.room,actor,s,i,context,native)
  assert.equal((await report(host,interrupted,eight)).reason,'permission_denied')
  await rejectForeignProgress(reopened.room,interrupted,eight,context,visited)
  const retry=await report(reopened.host,interrupted,eight)
  assert.deepEqual(retry,second)
  const staged=await read(archive,source(accepted,cargo,eight,retry))
  assert.equal(staged.saved,undefined)
  assert.equal(staged.ledger.staged,true)
  const done=staged.ledger.next,complete=await file(cold,done,files)
  await rejectForeignProgress(reopened.room,done,seven,context,visited)
  const duplicate=await report(reopened.host,done,seven)
  assert.equal(duplicate.next,done)
  assert.deepEqual(duplicate.receipt,first.receipt)
  assert.equal(duplicate.nativeDigest,digest(visit))
  const response=source(done,visit,seven,duplicate)
  const result=await read(complete,response)
  assert.deepEqual(result.ledger.receipt,first.receipt)
  assert.deepEqual(result.ledger.events,[])
  assert.equal(active(result.ledger.next).seq,8)
  assert.deepEqual(active(result.ledger.next).receipts,[...seven.receipts,...eight.receipts])
  assert.deepEqual(result.saved.cache[id],{beans:2,bandage:1})
  assert.equal(result.saved.fieldNotes.length,1)
  const copied=copyStart(result.saved,false)
  assert.notEqual(runId(copied.saved),context.lead)
  assert.deepEqual(copied.saved.cache[id],result.saved.cache[id])
  const live=snapshot(reopened.room)
  assert.deepEqual(result.saved.cache[id],live.cache[id])
  assert.deepEqual(result.saved.bag,live.bag)
  assert.deepEqual(result.saved.fieldNotes,live.fieldNotes)
  assert.ok(recallNote(reopened.host,0))
  assert.deepEqual(reopened.host.marker,host.partner.p)
  assert.deepEqual(reopened.guest.cache[other],{beans:1,bandage:1})
  assert.equal(reopened.guest.fieldNotes,undefined)
  await rejected(complete,source(done,visit,seven,first),'result_mismatch')
  const wrongFile=await file(cold,done,[cargo,cargo])
  await rejected(wrongFile,source(done,cargo,seven,duplicate),'native_conflict')
  for(const edit of [s=>s.bag.beans=(s.bag.beans??0)+1,s=>s.cache[id].bandage++,s=>s.partner.joined=false]){
    const changed=wire(visited)
    edit(changed)
    const text=await exportRun(changed)
    assert.equal((await report(reopened.host,done,seven,text)).reason,'checkpoint_conflict')
    await rejected(await file(cold,done,[text,cargo]),source(done,text,seven,duplicate),'native_conflict')
  }
  const otherVisit=wire(visited)
  otherVisit.fieldNotes[0].text='Another entry with the same count'
  const substituted=await exportRun(otherVisit)
  const mismatch=await report(reopened.host,done,seven,substituted)
  assert.equal(mismatch.reason,'checkpoint_conflict')
  assert.equal(mismatch.receipt.field,'host.copy')
  // Keep the original approval. Replacing both the file and the storage
  // digest after approval cannot authorise another same-count Trail.
  const changed=source(done,substituted,seven,duplicate)
  assert.equal(changed.published.digest,digest(substituted))
  assert.equal(changed.frame.result.nativeDigest,digest(visit))
  await rejected(await file(cold,done,[substituted,cargo]),changed,'native_conflict')
  const missing=wire(response)
  delete missing.frame.result.nativeDigest
  await rejected(complete,missing,'result_mismatch')
  assert.deepEqual((await read(complete,response)).saved,result.saved)
  const drift=wire(accepted),staleSource=source(accepted,cargo,seven)
  for(const s of drift.slots)s.progress.visits++
  staleSource.published.slot=active(drift)
  staleSource.frame.context.base.progress.visits++
  await rejected(await file(cold,drift,[baseFile,cargo]),staleSource,'base_mismatch')
  return {complete,response,observed:{seed,host:id,guest:other,approaches,binding:context.binding,
    receipt:first.receipt.seq,recovered:recovered.ledger.receipt.seq,firstCount:recovered.saved.cache[id].beans,
    receipts:active(result.ledger.next).receipts,retained:duplicate.nativeDigest,
    active:active(result.ledger.next).seq,visits:live.fieldNotes.length,pack:live.cache[id]}}
}

async function compareGeneration(){
  const forward=[],reverse=[]
  // Rebuild the room, seats and native terrain from scratch for each pass.
  for(const group of [forward,reverse]){
    const rows=group===forward?legacy.rows:legacy.rows.slice().reverse()
    const rooms=[]
    for(const row of rows){
      const migration=await migrate(row)
      const current=await exerciseRoom(row.seed)
      group.push({migration,...current.observed})
      rooms.push(current)
    }
    const [a,b]=rooms
    for(const [run,other] of [[a,b],[b,a]]){
      const foreign=wire(run.response)
      foreign.frame.result=other.response.frame.result
      await rejected(run.complete,foreign,'result_mismatch')
    }
  }
  assert.deepEqual(forward.map(x=>x.seed),['0','00'])
  assert.deepEqual(reverse.map(x=>x.seed),['00','0'])
  assert.notEqual(forward[0].binding.planKey,forward[1].binding.planKey)
  assert.notDeepEqual(forward[0].approaches[0].target,forward[1].approaches[0].target)
  // Each explicit copy has its own native slot. Verify the difference and
  // compare the full re-export after removing just that newly minted slot.
  for(const [i,a] of forward.entries()){
    const b=reverse[reverse.length-1-i]
    assert.notEqual(a.migration.copy,b.migration.copy)
    assert.notEqual(a.migration.targetDigest,b.migration.targetDigest)
    const {copy,targetDigest}=a.migration
    assert.deepEqual({...b,migration:{...b.migration,copy,targetDigest}},a)
  }
  return {forward,reverse}
}

test('crew identity, actual approaches and interrupted recovery survive both world generation orders',async t=>{
  t.diagnostic(JSON.stringify(await compareGeneration()))
})
