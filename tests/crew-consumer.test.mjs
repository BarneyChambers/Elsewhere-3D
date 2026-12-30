import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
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
import {secondaryRestoreLedger,recoverSecondaryLedger} from '../src/world-depth/save/client/secondary.js'
import {syncRestoreLedger} from '../src/world-depth/save/client/sync.js'
import {openWorldStore} from '../tools/world-store.mjs'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {checkMapCopy} from '../src/recovery.js'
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
    replaceJournal:(before,after)=>db.prepare("UPDATE entries SET text=? WHERE id='journal' AND text=?")
      .run(JSON.stringify(after),JSON.stringify(before)).changes===1,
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

// Reopen both databases after the marker won the race. Only the storage
// owner can replace an unchanged destination journal. The original host
// reply is durable too, so recovery needs neither a seat nor a new order.
async function recoverPublished(dir,world){
  const {archive,source}=await use(dir,'lead',async p=>{
    const {state,copies,baseFile,context,marker}=reopen(p)
    const {request,reply}=p.read('pending')
    return {archive:await file(world,state,copies),
      source:{baseFile,published:marker,frame:{mode:'host',input:request,context,result:reply}}}
  })
  const readJournal=()=>use(dir,'copy',q=>q.read('journal'))
  const journal=await readJournal(),{id}=journal.pending
  const seq=source.published.slot.seq
  assert.equal(active(journal.ledger).seq,seq-1)
  assert.equal(journal.pending.input.seq,seq)
  assert.equal(journal.ledger.active,1-source.published.active)
  let writes=0
  const replaceJournal=(before,after)=>use(dir,'copy',q=>{
    assert.ok(Object.isFrozen(before)&&Object.isFrozen(after))
    const changed=q.replaceJournal(before,after)
    if(changed)writes++
    return changed
  })
  const secondary={id,journal,replaceJournal,readJournal}
  const open=overrides=>read(archive,{...source,secondary,...overrides})
  async function refused(overrides,reason){
    const denied=await open(overrides)
    assert.equal(denied.saved,undefined)
    assert.equal(denied.ledger.reason,reason)
  }
  const {input,context}=source.frame
  const {ledger:published}=await read(archive,source)
  const operation={id,input}
  const rejoined=recoverSecondaryLedger(journal,operation,context,published)
  assert.ok(rejoined.ok&&rejoined.replace)
  const {next}=published
  for(const damaged of [{...published,ok:1},{...published,staged:true},
    {...published,next:{...next,slots:{...next.slots}}},{...published,published:journal.ledger.active}]){
    const denied=recoverSecondaryLedger(journal,operation,context,damaged)
    assert.equal(denied.reason,'checkpoint_conflict')
    assert.equal(denied.next,journal)
    assert.equal(denied.send,false)
    assert.deepEqual(denied.events,[])
  }
  await refused({frame:{mode:'local',input,context}},'checkpoint_conflict')
  await refused({secondary:{id,journal}},'checkpoint_conflict')
  const wrong=wire(source.frame)
  wrong.result.nativeDigest=digest('other native survivor')
  await refused({frame:wrong},'native_conflict')
  const damaged=wire(journal)
  damaged.pending.expectedRevision--
  await refused({secondary:{...secondary,journal:damaged}},'revision_conflict')
  await refused({secondary:{...secondary,replaceJournal(){throw Error('storage is full')}}},'journal_unavailable')
  assert.equal(writes,0)
  assert.deepEqual(await readJournal(),journal)
  const replay=async()=>open({secondary:{...secondary,journal:await readJournal()}})
  let loaded
  if(seq===7)loaded=await open()
  else{
    // A second cut, after the durable replacement and before readback,
    // must not grant a duplicate visit on the next open.
    await refused({secondary:{...secondary,readJournal(){throw Error('readback lost')}}},'journal_unavailable')
    loaded=await replay()
  }
  assert.ok(loaded.saved,loaded.ledger.reason)
  assert.equal(loaded.secondary.send,false)
  assert.deepEqual(loaded.secondary.events,[])
  const confirmed=await readJournal()
  assert.deepEqual(loaded.secondary.next,confirmed)
  assert.equal(confirmed.pending,null)
  assert.equal(confirmed.completed.length,journal.completed.length+1)
  assert.deepEqual(confirmed.completed.slice(0,-1),journal.completed)
  assert.deepEqual(confirmed.completed.at(-1).receipt,source.frame.result.receipt)
  assert.deepEqual(confirmed.ledger,source.frame.result.next)
  assert.deepEqual(active(confirmed.ledger),source.published.slot)
  assert.deepEqual(loaded.saved.cache[loaded.saved.partner.id],{beans:2,bandage:1})
  assert.equal(loaded.saved.fieldNotes?.length??0,seq===8?1:0)
  // Another importer holding the earlier journal loses the conditional
  // write. Reopening with the confirmed receipt performs no second write.
  await refused({},'checkpoint_conflict')
  const again=await replay()
  assert.deepEqual(again.saved,loaded.saved)
  assert.deepEqual(again.secondary,loaded.secondary)
  assert.equal(writes,1)
  assert.deepEqual(await readJournal(),confirmed)
  await use(dir,'lead',p=>assert.deepEqual(p.read('published'),source.published))
  if(seq===7)await use(dir,'copy',q=>q.write('published7',confirmed))
  return {seq,previous:active(journal.ledger).seq,writes,receipts:confirmed.completed.length,
    visits:loaded.saved.fieldNotes?.length??0,acknowledged:again.secondary.receipt.seq}
}

async function publish(dir,live){
  const {world,room,host}=live
  const interrupted=Error('Published before the second journal was durable')
  await assert.rejects(use(dir,'lead',async p=>{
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
    throw interrupted
  }),error=>error===interrupted)
  const recovery=await recoverPublished(dir,world)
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
    return {saved:opened.saved,receipt,request,reply,sync:result.sync,recovery}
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
  return {seed,binding:context.binding,approaches,accepted:accepted.sync,copy,done:done.sync,replies,recovery:[accepted.recovery,done.recovery]}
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

// Captured from the immediately preceding generator with native Records,
// exportRun and a joined crew. Preserve the exact storage and backup bytes
// so relabelling a current survivor cannot satisfy the copy checks.
async function migrate(seed,dir,earlier){
  const world=new World(seed,options)
  const {lead,source,record,backup,version,trip}=earlier
  assert.equal(earlier.seed,seed)
  assert.notEqual(version,GENERATOR_ID)
  const old=JSON.parse(record).state
  assert.equal(old.savedGenerator,version)
  assert.equal(old.partner.id,earlier.crew)
  assert.equal(old.partner.joined,true)
  assert.equal(runId(old),lead)
  await use(dir,'copy',p=>p.records.storage.setItem(source,record))
  // Reject even an authentic portable document at the wrong generator.
  await assert.rejects(read(backup),e=>e.code==='DIFFERENT_GENERATOR')
  const launch=await use(dir,'copy',async p=>{
    const [entry]=await p.records.list(lead)
    const {saved,changed}=await readCheckpoint(p.records,entry)
    assert.equal(changed,true)
    assert.deepEqual(saved,old)
    assert.throws(()=>exportRun(saved),/matching game version/)
    assert.equal(p.records.storage.getItem(source),record)
    return copyStart(saved,false)
  })
  assert.equal(launch.seed,seed)
  assert.ok(launch.mapCopy)
  const copy=runId(launch.saved)
  assert.notEqual(copy,lead)
  const portable=await exportRun(launch.saved)
  const accepted=await read(portable,{original:record,launch:wire(launch)})
  assert.ok(accepted.saved,accepted.problem)
  assert.deepEqual(accepted.saved,wire(launch.saved))
  assert.deepEqual(accepted.migrations,[{copy,from:JSON.stringify([version,seed,'world',1]),
    to:JSON.stringify([GENERATOR_ID,seed,'world',1]),sourceDigest:digest(record),targetDigest:digest(portable)}])
  const bad=wire(launch)
  bad.saved.cache[earlier.crew].beans++
  const refused=await read(portable,{original:record,launch:bad})
  assert.equal(refused.saved,undefined)
  assert.match(refused.problem,/Keep the original/)
  const profileCopy=profile(world,accepted.saved,portable,accepted.migrations)
  const {state,context}=profileCopy
  const {world:planKey,schema,seq,baseDigest}=active(state)
  const frame={mode:'local',input:{world:planKey,schema,seq,lead:copy,baseDigest,changes:[],receipts:[]},context}
  const marker=published(state,portable)
  const archive=await file(world,state,[portable,null])
  const grant={baseFile:portable,published:marker,frame}
  const opening=await read(archive,grant)
  assert.ok(opening.saved,opening.problem)
  assert.deepEqual(opening.saved,accepted.saved)
  assert.deepEqual(opening.ledger.next.migrations,accepted.migrations)
  const wrong=wire(grant)
  wrong.published.migrations[0].sourceDigest=digest(backup)
  const rejected=await read(archive,wrong)
  assert.equal(rejected.saved,undefined)
  assert.equal(rejected.ledger.reason,'checkpoint_conflict')
  assert.equal(rejected.ledger.receipt.field,'published.migrations')
  await use(dir,'copy',p=>p.write('migration',{archive,grant}))
  async function restore(saved,mapCopy){
    const w=new World(seed,options)
    const start={...chooseSpawn(w,saved.nonce,saved.p),seed}
    const game=new Game(start,{mode:saved.mode,nonce:saved.nonce,saved,testKit:false,slot:saved.slot})
    game.integrate(new Land(w).generate(...start.p.map(tile),0,game.mode,'coarse',game.nonce))
    game.readyAtSpawn(true)
    if(mapCopy)checkMapCopy(game,mapCopy)
    assert.equal(game.dead,false)
    assert.equal(runId(game),copy)
    await restoredTrip(game,trip)
    assert.deepEqual(game.cache[game.partner.id],earlier.cargo)
    return game
  }
  const game=await use(dir,'copy',async p=>{
    const durable=p.read('migration')
    const recovered=await read(durable.archive,durable.grant)
    assert.deepEqual(recovered.ledger.next.migrations,accepted.migrations)
    assert.equal(p.records.storage.getItem(source),record)
    return restore(recovered.saved,launch.mapCopy)
  })
  assert.ok(writeNote(game,'Trail','Visit with '+game.partner.name,undefined,game.partner.p))
  assert.equal(game.fieldNotes.length,1)
  await use(dir,'copy',async p=>{
    const result=await p.records.put(game.snapshot())
    assert.ok(result.checkpoint)
    assert.equal(p.records.storage.getItem(source),record)
  })
  const result=await use(dir,'copy',async p=>{
    const [entry]=await p.records.list(copy)
    const {saved,changed}=await readCheckpoint(p.records,entry)
    assert.equal(changed,false)
    assert.equal(saved.savedGenerator,GENERATOR_ID)
    const again=await restore(saved)
    assert.equal(again.fieldNotes.length,1)
    assert.deepEqual(again.fieldNotes,game.fieldNotes)
    const [prior]=await p.records.list(lead)
    const retained=await readCheckpoint(p.records,prior)
    assert.equal(retained.changed,true)
    assert.deepEqual(retained.saved,old)
    assert.equal(p.records.storage.getItem(source),record)
    return {seed,original:lead,crew:again.partner.id,route:again.route,metres:trip.metres,cargo:again.cache[again.partner.id],
      migrations:opening.ledger.next.migrations,storedVisits:again.fieldNotes.length,originalDigest:digest(record),
      portableRefusal:'DIFFERENT_GENERATOR',staleLog:rejected.ledger.reason,preserved:true}
  })
  return result
}

test('A prior crew checkpoint only resumes through an explicit new slot on this generator',async()=>{
  const path=new URL('./fixtures/save-boundaries/crew-history.json',import.meta.url)
  const archive=JSON.parse(readFileSync(path,'utf8'))
  assert.equal(archive.generator,'347f57073d8d1af3e48d064e0d8a59be1cb1ca8d06120e215076c7aa0887b5f3')
  assert.deepEqual(archive.samples.map(r=>r.seed),['00','0'])
  for(const earlier of archive.samples){
    assert.equal(earlier.version,archive.generator)
    const dir=mkdtempSync(join(tmpdir(),'crew-history-'))
    try{await migrate(earlier.seed,dir,earlier)}
    finally{rmSync(dir,{recursive:true,force:true})}
  }
})

// Damage one private input in the already interrupted room. Leave the game,
// accepted profile and other evidence intact through a real process restart.
function interruptHistory(dir,child,retry,seed){
  const db=new DatabaseSync(join(dir,'worlds.sqlite'))
  try{
    const history=db.prepare("SELECT entries FROM crew_stows WHERE room='crew'")
    const pending=db.prepare("SELECT capture FROM crew_retries WHERE room='crew'")
    const saved=db.prepare("SELECT revision,guest_save FROM worlds WHERE room='crew'")
    const before=saved.get(),entries=history.get().entries,capture=pending.get().capture
    const [movement]=JSON.parse(entries),op=JSON.parse(capture)
    assert.deepEqual(op.stows,[movement])
    const other={...movement,entity:JSON.parse(before.guest_save).partner.id}
    assert.notEqual(other.entity,movement.entity)
    const change=db.prepare("UPDATE crew_stows SET entries=? WHERE room='crew' AND entries=?")
    if(!retry){
      const store=openWorldStore(dir,1,true,undefined,()=>({profile:'second-profile',cargo:'beans'}))
      try{
        for(const bad of [null,{},[null],[other],[movement,movement],[{...movement,left:movement.held}],
          [{...movement,to:1.5}],[{...movement,cargo:'missing item'}],[{...movement,extra:0}]]){
          const bytes=JSON.stringify(bad)
          assert.equal(change.run(bytes,entries).changes,1)
          const opened=store.openCheckpoints('crew',before.revision)
          try{assert.equal(opened.crewStows,undefined)}
          finally{opened.close()}
          assert.equal(change.run(entries,bytes).changes,1)
        }
      }finally{store.close()}
    }
    const replace=retry?db.prepare("UPDATE crew_retries SET capture=? WHERE room='crew' AND capture=?"):change
    const original=retry?capture:entries
    const damaged=retry?(seed==='0'?'':JSON.stringify({...op,stows:[other]})):(seed==='0'?'{':'[null]')
    // An empty array is well formed but cannot prove this particular
    // movement. A later room checkpoint still contains the real stow.
    for(const bytes of retry?[damaged,JSON.stringify({...op,stows:[]})]:[damaged]){
      const revision=saved.get().revision
      assert.equal(replace.run(bytes,original).changes,1)
      const result=child(retry?'retry':'movement')
      assert.ok(result.revision>revision)
      assert.equal(result.writes,0)
      assert.equal(history.get().entries,retry?entries:bytes)
      assert.equal(pending.get().capture,retry?bytes:capture)
      // Give only the original bytes back. The next fresh host must settle
      // the preserved operation exactly once, even after the room advanced.
      assert.equal(replace.run(original,bytes).changes,1)
    }
    if(retry){
      // Fail the last statement in the repair transaction, after a valid
      // replacement was prepared. Neither half may survive this process.
      const approved=db.prepare("SELECT * FROM crew_copies WHERE room='crew'")
      const prior=approved.get(),revision=saved.get().revision
      db.exec(`CREATE TRIGGER hold_retry BEFORE DELETE ON crew_retries
        WHEN OLD.room='crew' BEGIN SELECT RAISE(IGNORE); END`)
      try{
        const result=child('retry')
        assert.ok(result.revision>revision)
        assert.equal(result.writes,0)
        assert.deepEqual(approved.get(),prior)
        assert.equal(pending.get().capture,capture)
        assert.equal(history.get().entries,entries)
      }finally{db.exec('DROP TRIGGER hold_retry')}
    }
  }finally{db.close()}
}

// Deliberately interrupt the isolated writer after the host's room save.
// The next process must use only the previously committed private records.
async function coldCrew(seed,hold=null,acquire=false){
  const dir=mkdtempSync(join(tmpdir(),'crew-publication-'))
  try{
    const world=new World(seed,options)
    const live=openRoom(world)
    if(acquire)assert.ok(action(live.guest,{cmd:'drop',k:'beans'}))
    const initial=checkpoint(dir,live.room,0)
    const legacy=openWorldStore(dir,1,true)
    try{assert.equal(await legacy.readCrew('crew',initial),null)}
    finally{legacy.close()}
    const source=fileURLToPath(new URL('./fixtures/save-boundaries/crew-room.mjs',import.meta.url))
    function child(phase){
      const processResult=spawnSync(process.execPath,[source,dir,phase],
        {encoding:'utf8',timeout:120000,windowsHide:true})
      assert.equal(processResult.status,phase==='publish'||phase==='acquire'?73:0,
        processResult.error?.message||processResult.stderr)
      const out=JSON.parse(processResult.stdout)
      assert.equal(out.phase,phase)
      return out
    }
    if(hold){
      const failed=child(hold)
      assert.equal(failed.primary,2)
      assert.equal(failed.secondary,1)
      assert.equal(failed.status,'incomplete')
      interruptHistory(dir,child,hold==='damaged',seed)
      const again=child('restore')
      assert.equal(again.accepted,failed.retained)
      assert.equal(again.crew,live.host.partner.id)
      assert.equal(again.seq,1)
      assert.equal(again.writes,1)
      assert.equal(again.beans,2)
      assert.equal(again.pack,failed.pack)
      return {...again,failed}
    }
    const first=child(acquire?'acquire':'publish')
    assert.equal(first.prior,0)
    assert.equal(first.seq,1)
    const again=child(acquire?'fresh':'recover')
    assert.equal(again.seed,seed)
    assert.equal(again.crew,live.host.partner.id)
    assert.equal(again.digest,first.digest)
    assert.equal(again.revision,first.revision)
    assert.equal(again.rejoined,true)
    assert.equal(again.events,acquire?4:3)
    assert.equal(again.writes,acquire?2:1)
    assert.equal(again.beans,2)
    return again
  }finally{rmSync(dir,{recursive:true,force:true})}
}

test('The dedicated owner recovers a private host transfer after a process interruption',async()=>{
  const a=await coldCrew('0'),b=await coldCrew('00')
  assert.notEqual(a.crew,b.crew)
  assert.notEqual(a.digest,b.digest)
})

test('A damaged movement history or retry preserves the primary room and exact pending crew capture across restarts',async()=>{
  for(const fault of ['hold','damaged']){
    const a=await coldCrew('0',fault),b=await coldCrew('00',fault)
    assert.notEqual(a.crew,b.crew)
    assert.notEqual(a.digest,b.digest)
  }
})

test('A newly acquired bean can enter the private crew pack and reopen without a second transfer',async()=>{
  for(const seed of ['0','00']){
    const next=await coldCrew(seed,null,true)
    assert.equal(next.pack,1)
    assert.deepEqual(next.next,{seq:2,beans:3,pack:0})
  }
})
