import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld} from '../Elsewhere/src/saves.js'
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
import {Records,gameFormat,runId,exportRun} from '../src/saves.js'
import {copyStart,readBackup,readCheckpoint,saveLocal} from '../src/run-session.js'
import {recoverWalk} from '../src/ground-walk.js'
import {markGround} from '../src/map-return.js'
import {restoreDirections,routeIntent} from '../src/itinerary.js'
import {intentRestoreLedger} from '../src/world-depth/save/client/intent.js'
import {secondaryRestoreLedger} from '../src/world-depth/save/client/secondary.js'
import {syncRestoreLedger} from '../src/world-depth/save/client/sync.js'
import {openWorldStore} from '../tools/world-store.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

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
  return {state,context,change}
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

function returnTrip(game){
  const {id,name}=game.partner
  for(const k of ['wait','follow'])assert.ok(action(game,{cmd:'contactAction',k,source:id}))
  const watch=game.partner.passbook.watch
  assert.equal(watch.returned,game.day)
  assert.equal(game.partner.passbook.event,'back')
  const kit=game.drops.find(d=>d.id==='drop/camp-kit')
  const plan=recoverWalk(game,kit.p,'camp',game.p)
  assert.ok(plan?.metres>0)
  assert.ok(markGround(game,{p:kit.p,points:plan.p,metres:plan.metres},'camp'))
  return wire({id,name,watch,path:game.route,metres:plan.metres})
}

async function restoredTrip(game,trip){
  assert.equal(game.partner.id,trip.id)
  assert.equal(game.partner.name,trip.name)
  assert.equal(game.partner.follow,true)
  assert.deepEqual(game.partner.passbook.watch,trip.watch)
  assert.equal(game.partner.passbook.event,'back')
  assert.deepEqual(game.marker,trip.path.at(-1))
  const intent=routeIntent(game)
  assert.equal(intent.ground,'camp')
  assert.ok(await restoreDirections(game))
  assert.deepEqual(routeIntent(game),intent)
  assert.deepEqual(game.route,trip.path)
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
      approaches.at(-1).trip=returnTrip(game)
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

// Node has no browser profile. Give the game's real synchronous Records
// outlet a separate on-disk Storage per profile, closing it between reads.
function openProfile(dir,name){
  const db=new DatabaseSync(join(dir,name+'.sqlite'))
  db.exec('CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, text TEXT NOT NULL)')
  const get=db.prepare('SELECT text FROM entries WHERE id=?')
  const put=db.prepare('INSERT OR REPLACE INTO entries VALUES (?,?)')
  const storage={
    getItem:key=>get.get(key)?.text??null,
    setItem:(key,text)=>put.run(key,text),
    removeItem:key=>db.prepare('DELETE FROM entries WHERE id=?').run(key),
    get length(){return db.prepare('SELECT count(*) AS n FROM entries').get().n},
    key:i=>db.prepare('SELECT id FROM entries ORDER BY id LIMIT 1 OFFSET ?').get(i)?.id??null
  }
  return {records:new Records(undefined,storage),close:()=>db.close(),
    read:key=>JSON.parse(storage.getItem(key)),write:(key,value)=>storage.setItem(key,JSON.stringify(value))}
}

async function use(dir,name,fn){
  const p=openProfile(dir,name)
  try{return await fn(p)}
  finally{p.close()}
}

function checkpoint(dir,room,revision){
  const store=openWorldStore(dir,1,true)
  try{
    if(!revision){
      const appearance=role=>({name:role,outfit:room.games.get(role).outfit})
      assert.ok(store.create('crew',room.settings,appearance('host')))
      store.load('crew','guest',appearance('guest'))
    }
    const {personal,shared}=room.checkpointGroup()
    const next=store.commitWorld('crew',revision,personal,shared)
    assert.throws(()=>store.commitWorld('crew',revision,personal,shared),/Stale dedicated checkpoint/)
    return next
  }finally{store.close()}
}

function rejoin(dir,revision){
  const store=openWorldStore(dir,1,true)
  try{
    const host=store.load('crew','host'),guest=store.load('crew','guest')
    assert.equal(host.revision,revision)
    assert.equal(guest.revision,revision)
    assert.deepEqual(host.shared,guest.shared)
    const personal={host:host.personal,guest:guest.personal},shared=host.shared
    validateGroup(host.game,personal,shared)
    const world=new World(host.game.seed,options)
    return {world,...openRoom(world,{personal,shared})}
  }finally{store.close()}
}

// Test storage owns two real native files and a separate publication
// pointer. A stage must survive closing the database before it can publish.
function published(state,text){
  return {active:state.active,slot:active(state),digest:digest(text),migrations:state.migrations}
}
function reopen(p){
  const marker=p.read('published'),rows=[p.read('slot0'),p.read('slot1')]
  const {baseFile,context,migrations}=p.read('base')
  const state={active:marker.active,slots:rows.map(r=>r?.slot??null),migrations}
  const copies=rows.map(r=>r?.text??null)
  return {state,copies,baseFile,context,marker}
}
function inspect(state,context){
  const {world,seq,schema,lead,baseDigest}=active(state)
  return syncRestoreLedger(state,{world,seq,schema,lead,baseDigest,changes:[],receipts:[]},context)
}

// The native backup reader must first accept the entire host envelope.
// Pass only that reader's checked pure transition to the sync adapter.
async function consume(world,p,request,reply,last){
  const {state,copies,baseFile,context,marker}=reopen(p)
  const frame={mode:'host',input:request,context,result:reply}
  const archive=await file(world,state,copies)
  const opened=await read(archive,{baseFile,published:marker,frame})
  const {ok,next,events,reason,receipt,nativeDigest}=opened.ledger
  if(!ok)return {opened}
  const result=syncRestoreLedger(state,request,context,{ok,next,events,reason,receipt},...last?[last]:[])
  assert.ok(result.ok,result.reason)
  assert.equal(result.sync.action,opened.ledger.staged?'stage':'acknowledge')
  assert.equal(nativeDigest,reply.nativeDigest)
  if(!opened.ledger.staged)assert.equal(nativeDigest,digest(copies[state.active]))
  return {opened,result}
}

async function stage(dir,live,request,text){
  const {world,room,host,guest}=live
  return use(dir,'lead',async p=>{
    const {state,context,marker}=reopen(p)
    const operation={id:request.receipts[0],input:request}
    const prior=await use(dir,'copy',q=>q.read('journal'))??{ledger:state,pending:null,completed:[]}
    assert.deepEqual(prior.ledger,state)
    const queued=secondaryRestoreLedger(prior,operation,context)
    assert.deepEqual(queued,intentRestoreLedger(prior,operation,context))
    assert.equal(queued.send,true)
    await use(dir,'copy',q=>q.write('journal',queued.next))
    assert.equal((await reconcileCrewLedger(room,guest,state,request,context,text)).reason,'permission_denied')
    const reply=await reconcileCrewLedger(room,host,state,request,context,text)
    assert.ok(reply.ok,reply.reason)
    assert.equal(reply.nativeDigest,digest(text))
    const {opened,result}=await consume(world,p,request,reply)
    assert.equal(opened.saved,undefined)
    assert.equal(result.sync.action,'stage')
    assert.equal(result.view.available,false)
    assert.equal(result.view.seq,marker.slot.seq)
    assert.equal(result.receipt.seq,request.seq)
    p.write('pending',{request,receipt:result.receipt,reply})
    p.write('slot'+result.next.active,{slot:active(result.next),text})
    // Keep the inactive bytes but lose the ACK. Only the already published
    // marker survives reopening the receiving profile.
    const reopened=reopen(p).state
    assert.equal(reopened.active,state.active)
    await use(dir,'copy',q=>q.write('journal',{...queued.next,ledger:reopened}))
    assert.deepEqual(p.read('published'),marker)
    return result.receipt
  })
}

async function publish(dir,live){
  const {world,room,host}=live
  await use(dir,'lead',async p=>{
    const {state,context,copies}=reopen(p)
    const {request,receipt}=p.read('pending')
    const operation={id:request.receipts[0],input:request}
    const waiting=await use(dir,'copy',q=>q.read('journal'))
    assert.deepEqual(waiting.ledger,state)
    const retry=secondaryRestoreLedger(waiting,operation,context,{retry:operation.id})
    assert.equal(retry.send,true)
    assert.equal(secondaryRestoreLedger(retry.next,operation,context,{retry:operation.id}).send,false)
    const candidate=copies[1-state.active]
    const reply=await reconcileCrewLedger(room,host,state,request,context,candidate)
    assert.ok(reply.ok,reply.reason)
    const {result}=await consume(world,p,request,reply,receipt)
    assert.equal(result.sync.action,'stage')
    assert.equal(result.next.active,1-state.active)
    assert.deepEqual(active(result.next),state.slots[result.next.active])
    assert.equal(reply.nativeDigest,digest(candidate))
    // Consume exactly the transition verified by the native reader.
    const {ok,next,events,reason}=result
    const response={id:operation.id,result:{ok,next,events,reason,receipt:result.receipt}}
    const settled=secondaryRestoreLedger(retry.next,operation,context,response)
    assert.deepEqual(settled,intentRestoreLedger(retry.next,operation,context,response))
    assert.deepEqual(settled.receipt,receipt)
    assert.deepEqual(settled.next.ledger,next)
    assert.deepEqual(settled.events,[])
    p.write('published',published(next,candidate))
    await use(dir,'copy',q=>{
      q.write('journal',settled.next)
      if(receipt.seq===7)q.write('published7',settled.next)
    })
  })
  return use(dir,'lead',async p=>{
    const {state,copies,context}=reopen(p)
    const {request,receipt,reply:late}=p.read('pending')
    const delayed=await consume(world,p,request,late,receipt)
    assert.equal(delayed.result.sync.action,'acknowledge')
    assert.deepEqual(delayed.result.events,[])
    const reply=await reconcileCrewLedger(room,host,state,request,context,copies[state.active])
    const {opened,result}=await consume(world,p,request,reply,receipt)
    assert.ok(opened.saved)
    assert.deepEqual(delayed.opened.saved,opened.saved)
    assert.deepEqual(delayed.result,result)
    assert.equal(result.sync.action,'acknowledge')
    assert.deepEqual(result.receipt,receipt)
    assert.deepEqual(result.events,[])
    assert.deepEqual(result.view,inspect(state,context).view)
    p.write('accepted'+request.seq,{receipt,request,reply})
    return {saved:opened.saved,receipt,request,reply,sync:result.sync}
  })
}

async function readLocal(records,id){
  const [entry]=await records.list(id)
  assert.equal(entry.id,id)
  const {saved,changed}=await readCheckpoint(records,entry)
  assert.equal(changed,false)
  return {entry,saved}
}

async function secondProfile(dir,world,change,trip){
  // Transfer only the durable archive, selected marker and verified base.
  // Never persist a transient view or the host Game in the other profile.
  const exported=await use(dir,'lead',async p=>{
    const {state,copies,baseFile,context,marker}=reopen(p)
    const {request,receipt}=p.read('accepted7')
    assert.equal(active(state).seq,7)
    assert.equal(state.slots[1-state.active].seq,8)
    assert.equal(inspect(state,context).sync.count,1)
    const source={baseFile,published:marker,frame:{mode:'local',input:request,context}}
    return {archive:await file(world,state,copies),source,receipt}
  })
  await use(dir,'copy',p=>p.write('import',exported))
  const result=await use(dir,'copy',async p=>{
    const {archive,source,receipt}=p.read('import')
    const journal=p.read('journal')
    const retained={id:source.frame.input.receipts[0],journal}
    const {saved,ledger,secondary}=await read(archive,{...source,secondary:retained})
    assert.ok(secondary?.ok,ledger.reason)
    assert.equal(secondary.send,false)
    assert.deepEqual(secondary.events,[])
    assert.deepEqual(secondary.receipt,receipt)
    assert.deepEqual(secondary.next,journal)
    assert.equal(secondary.next.pending.input.seq,8)
    assert.equal(secondary.next.pending.expectedRevision,7)
    assert.equal(secondary.next.completed.length,1)
    assert.deepEqual(secondary.next.completed[0].receipt,receipt)
    assert.ok(Object.isFrozen(secondary.next.ledger.slots[0]))
    const torn=wire(retained)
    torn.journal.ledger.slots[1-ledger.published].shared.count++
    const recovered=await read(archive,{...source,secondary:torn})
    assert.deepEqual(recovered.saved,saved)
    assert.deepEqual(recovered.secondary.receipt,receipt)
    assert.equal(recovered.secondary.send,false)
    const broken=wire(retained)
    broken.journal.pending.expectedRevision=6
    const denied=await read(archive,{...source,secondary:broken})
    assert.equal(denied.saved,undefined)
    assert.equal(denied.ledger.reason,'revision_conflict')
    assert.deepEqual(p.read('journal'),journal)
    const {input,context}=source.frame
    assert.ok(ledger.ok,ledger.reason)
    const resumed=syncRestoreLedger(ledger.next,input,context)
    assert.equal(resumed.next,ledger.next)
    assert.deepEqual(resumed.receipt,receipt)
    assert.equal(resumed.sync.seq,7)
    assert.equal(resumed.sync.count,1)
    assert.equal(resumed.view.progress.visits,0)
    assert.deepEqual(active(resumed.next).receipts,[receipt.last])
    const id=saved.partner.id
    assert.deepEqual(saved.cache[id],{beans:2,bandage:1})
    assert.equal(saved.fieldNotes,undefined)
    const bad=[
      [change(9,'lead.visit',id,1),'sequence_gap'],
      [{...input,schema:2},'unknown_schema'],
      [{...input,world:JSON.stringify([GENERATOR_ID,world.seed+'0','world',1])},'foreign_world']
    ]
    const settled=p.read('published7')
    for(const [request,reason] of bad){
      const invoke={id:JSON.stringify(['invalid',reason]),input:request}
      const failed=secondaryRestoreLedger(settled,invoke,context)
      assert.equal(failed.next,settled)
      assert.equal(failed.reason,reason)
      assert.deepEqual(failed,intentRestoreLedger(settled,invoke,context))
      assert.deepEqual(p.read('published7'),settled)
      const rejected=syncRestoreLedger(ledger.next,request,context)
      assert.equal(rejected.next,ledger.next)
      assert.equal(rejected.reason,reason)
      assert.equal(rejected.view.available,false)
      assert.equal(rejected.view.recovery,'open_pinned_version')
      assert.equal(rejected.view.alternative,'migrate_explicit_copy')
      const denied=await read(archive,{...source,frame:{...source.frame,input:request}})
      assert.equal(denied.saved,undefined)
      assert.equal(denied.ledger.reason,reason)
      assert.deepEqual(p.read('import'),exported)
    }
    const copy=copyStart(saved,false)
    assert.notEqual(runId(copy.saved),context.lead)
    assert.ok((await p.records.put(copy.saved)).checkpoint)
    return {id:runId(copy.saved),lead:context.lead,sync:resumed.sync,refusals:bad.map(row=>row[1])}
  })
  // A separately opened save catalogue, survivor and terrain exercise the
  // actual copy. Another profile writer later changes its health on disk.
  await use(dir,'copy',async p=>{
    const {entry,saved}=await readLocal(p.records,result.id)
    const cold=new World(world.seed,options)
    const start={...chooseSpawn(cold,saved.nonce,saved.p),seed:world.seed}
    const game=new Game(start,{mode:saved.mode,nonce:saved.nonce,saved,testKit:false})
    game.integrate(new Land(cold).generate(...start.p.map(tile),0,game.mode,'coarse',game.nonce))
    game.readyAtSpawn(true)
    assert.equal(runId(game),result.id)
    assert.equal(game.partner.id,saved.partner.id)
    assert.equal(game.partner.joined,true)
    await restoredTrip(game,trip)
    assert.deepEqual(game.cache[game.partner.id],{beans:2,bandage:1})
    assert.equal(game.fieldNotes,undefined)
    const release=p.records.hold(entry,()=>{})
    try{
      const revised=wire(saved)
      revised.health--
      await use(dir,'copy',async other=>{
        assert.ok((await other.records.put(revised)).checkpoint)
      })
      const app={game,records:p.records}
      assert.equal(await saveLocal(app,game),false)
      assert.equal(app.saveWarning,true)
      assert.match(app.saveProblem,/changed in another tab/)
      assert.deepEqual(await app.lastWrite,{saved:false,conflict:true})
    }finally{release()}
    assert.deepEqual(p.read('import'),exported)
    result.editedHealth=saved.health-1
  })
  return result
}

async function history(dir,live,copy,oldHost,done){
  const {world,room,host}=live
  return use(dir,'lead',async p=>{
    const {state,copies,context,marker}=reopen(p)
    const {request,receipt,reply}=p.read('accepted7')
    const text=copies[state.active]
    const stale=await consume(world,p,request,reply,receipt)
    assert.equal(stale.opened.ledger.reason,'result_mismatch')
    assert.equal(stale.opened.saved,undefined)
    const old=await reconcileCrewLedger(room,oldHost,state,request,context,text)
    assert.equal(old.reason,'permission_denied')
    const fresh=await reconcileCrewLedger(room,host,state,request,context,text)
    assert.ok(fresh.ok,fresh.reason)
    assert.equal(fresh.next,state)
    assert.deepEqual(fresh.receipt,receipt)
    const {opened,result}=await consume(world,p,request,fresh,receipt)
    assert.equal(result.receipt.seq,7)
    assert.deepEqual(result.sync,done.sync)
    assert.deepEqual(result.events,[])
    assert.deepEqual(active(result.next).receipts,[receipt.last,done.receipt.last])
    const changed=wire(opened.saved)
    changed.fieldNotes[0].text='Another Trail with the same count'
    const edited=await exportRun(changed)
    const owner=await reconcileCrewLedger(room,host,state,request,context,edited)
    assert.equal(owner.reason,'checkpoint_conflict')
    assert.equal(owner.receipt.field,'host.copy')
    const files=copies.slice()
    files[state.active]=edited
    const rejected=await read(await file(world,state,files),{baseFile:p.read('base').baseFile,
      published:{...marker,digest:digest(edited)},frame:{mode:'host',input:request,context,result:fresh}})
    assert.equal(rejected.saved,undefined)
    assert.equal(rejected.ledger.reason,'native_conflict')
    assert.deepEqual(reopen(p).marker,marker)
    const original=await readLocal(p.records,copy.lead)
    assert.deepEqual(original.saved.cache[host.partner.id],{beans:1,bandage:1})
    await use(dir,'copy',async other=>{
      const {saved}=await readLocal(other.records,copy.id)
      assert.equal(saved.health,copy.editedHealth)
      assert.deepEqual(saved.cache[host.partner.id],{beans:2,bandage:1})
      assert.equal(saved.fieldNotes,undefined)
    })
    // A real in-game marker change invalidates a once-good portable file
    // even though the crew counts and all sequence numbers still agree.
    assert.ok(recallNote(host,0))
    assert.deepEqual(host.marker,host.partner.p)
    const moved=await reconcileCrewLedger(room,host,state,request,context,text)
    assert.equal(moved.reason,'checkpoint_conflict')
    assert.equal(moved.receipt.field,'host.copy')
    assert.deepEqual(reopen(p).marker,marker)
    return {acknowledged:result.receipt.seq,published:result.sync.seq,delayed:stale.opened.ledger.reason,
      substituted:rejected.ledger.reason,oldSeat:old.reason,changedMarker:moved.reason}
  })
}

async function exercise(seed,dir){
  const world=new World(seed,options),live={world,...openRoom(world)}
  const {room,host,guest,approaches}=live
  const base=snapshot(room),baseFile=await exportRun(base)
  const {context,state,change}=profile(world,base,baseFile)
  const id=host.partner.id,other=guest.partner.id
  assert.notEqual(id,other)
  await use(dir,'lead',async p=>{
    assert.ok((await p.records.put(wire(base))).checkpoint)
    p.write('base',{baseFile,context,migrations:state.migrations})
    p.write('slot0',{slot:active(state),text:baseFile})
    p.write('published',published(state,baseFile))
  })
  const request={cmd:'stow',k:'beans',source:id,count:1}
  assert.equal(action(guest,request),false)
  assert.equal(action(host,request),true)
  const moved=snapshot(room),cargo=await exportRun(moved)
  const seven=change(7,'cargo.add','beans',moved.cache[id].beans-base.cache[id].beans)
  assert.equal(seven.changes[0].amount,1)
  const first=checkpoint(dir,room,0)
  await stage(dir,live,seven,cargo)
  const cold=rejoin(dir,first)
  const accepted=await publish(dir,cold)
  assert.equal(accepted.sync.seq,7)
  assert.deepEqual(accepted.saved.cache[id],{beans:2,bandage:1})
  assert.ok(writeNote(cold.host,'Trail','Visit with '+cold.host.partner.name,undefined,cold.host.partner.p))
  const visited=snapshot(cold.room),visit=await exportRun(visited)
  const eight=change(8,'lead.visit',id,visited.fieldNotes.length-(moved.fieldNotes?.length??0))
  const second=checkpoint(dir,cold.room,first)
  await stage(dir,cold,eight,visit)
  const copy=await secondProfile(dir,cold.world,change,approaches[0].trip)
  const final=rejoin(dir,second)
  await restoredTrip(final.host,approaches[0].trip)
  await restoredTrip(final.guest,approaches[1].trip)
  const done=await publish(dir,final)
  assert.equal(done.sync.seq,8)
  assert.deepEqual(done.saved.cache[id],moved.cache[id])
  assert.deepEqual(final.guest.cache[other],{beans:1,bandage:1})
  assert.equal(final.guest.fieldNotes,undefined)
  const replies=await history(dir,final,copy,cold.host,done)
  return {seed,binding:context.binding,approaches,accepted:accepted.sync,copy,done:done.sync,replies}
}

async function observe(seed){
  const dir=mkdtempSync(join(tmpdir(),'crew-consumer-'))
  try{return await exercise(seed,dir)}
  finally{rmSync(dir,{recursive:true,force:true})}
}

test('new crew consumers reconcile real host checkpoints and keep an interrupted change private',async()=>{
  const a=await observe('0'),b=await observe('00')
  assert.notEqual(a.binding.planKey,b.binding.planKey)
  assert.notEqual(a.binding.siteId,b.binding.siteId)
  assert.notDeepEqual(a.approaches[0].trip.path,b.approaches[0].trip.path)
  assert.notDeepEqual(a.approaches[0].target,b.approaches[0].target)
  const first=[a,b],reverse=[await observe('00'),await observe('0')]
  for (const [i,row] of first.entries()) {
    const again=reverse[1-i]
    // Each successful import owns a new local record. Only the allocated
    // copy key differs. Its original profile, contents and history survive.
    const key=JSON.parse(row.copy.id),fresh=JSON.parse(again.copy.id)
    assert.equal(key.length,4)
    assert.equal(fresh.length,4)
    assert.deepEqual(key.slice(0,3),JSON.parse(row.copy.lead))
    assert.deepEqual(fresh.slice(0,3),key.slice(0,3))
    assert.ok(key[3]&&fresh[3])
    assert.notEqual(key[3],fresh[3])
    assert.deepEqual({...again,copy:{...again.copy,id:row.copy.id}},row)
  }
  console.log('CREW_CONSUMER',JSON.stringify([...first,...reverse]))
})
