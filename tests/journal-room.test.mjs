import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as pause} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {worldContract} from '../Elsewhere/src/world-contract.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'
import {checkMapCopy} from '../src/recovery.js'
import {SharedState} from '../src/shared-state.js'
import {gameFormat,runId,exportRun} from '../src/saves.js'
import {copyStart,readBackup,validateLocalRun} from '../src/run-session.js'
import {stageJournalCopy} from '../src/journal-copy.js'
import {createGameServer} from '../tools/serve.mjs'
import {openWorldStore} from '../tools/world-store.mjs'
import {orderRestoreLedger as writePrior} from './fixtures/save-boundaries/journal/order.js'
import history from './fixtures/save-boundaries/crew-history.json' with {type:'json'}

const same=assert.deepEqual
const digest=text=>createHash('sha256').update(text).digest('hex')
const read=(text,source)=>readBackup(new Blob([text]),()=>true,source)
const clone=value=>JSON.parse(JSON.stringify(value))
const build='9'.repeat(64)
const profile=()=>({profile:'second-profile',cargo:'bandage'})
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const active=state=>state.slots[state.active]

async function restore(row,store,room){
  const {seed,record,backup,crew}=row
  const prior=JSON.parse(record).state
  const before=digest(record)
  assert.equal(prior.savedGenerator,history.generator)
  assert.notEqual(history.generator,GENERATOR_ID)
  await assert.rejects(read(backup),{code:'DIFFERENT_GENERATOR'})
  const launch=copyStart(validateLocalRun(prior,seed),false)
  const baseFile=await exportRun(launch.saved)
  const migrated=await read(baseFile,{original:record,launch:clone(launch)})
  assert.ok(migrated.saved,migrated.problem)
  const {saved,migrations}=migrated
  const lead=runId(saved)
  const key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const baseDigest=digest(baseFile)
  same(migrations,[{copy:lead,from:JSON.stringify([history.generator,seed,'world',1]),to:key,
    sourceDigest:before,targetDigest:baseDigest}])
  same([saved.partner.name,saved.partner.id,saved.cache[crew]],[prior.partner.name,crew,{beans:2,bandage:1}])
  assert.notEqual(lead,runId(prior))
  const world=new World(seed,{cacheScale:.06})
  const {mode,nonce}=saved,settings={seed,mode,nonce}
  const start={...chooseSpawn(world,nonce,saved.p),seed}
  const g=new Game(start,structuredClone(launch))
  const state=new SharedState(settings)
  state.bind('host',g)
  g.integrate(new Land(world).generate(...start.p.map(tile),0,mode,'coarse',nonce))
  g.readyAtSpawn(true)
  checkMapCopy(g,launch.mapCopy)
  state.sync()
  const {shared,personal}=state.checkpointGroup()
  assert.equal(shared.cache[crew],undefined)
  assert.equal(personal.host.slot,undefined)
  assert.ok(store.create(room,settings,{name:'Host',outfit:g.outfit}))
  assert.equal(store.commitWorld(room,0,personal,shared),1)
  const role='crew-pack',entity=crew,siteId=crew,schema=1
  const at=[g.partner.p[0],g.partner.y,g.partner.p[1]]
  const request={schema,planKey:key,role,entity,level:0,slot:0}
  const plan={key,seed,version:1,bindings:[{role,id:entity,siteId,level:0,slot:0,at}]}
  const hit=resolveRole({planKey:key},request,{pair,plan,lookup})
  assert.ok(hit.ok,hit.reason)
  same(hit.receipt.at,at)
  const binding={schema,planKey:key,role,entity,siteId}
  const base={world:key,schema,seq:6,shared:{role,entity,siteId,cargo:'bandage',count:saved.cache[crew].bandage},
    progress:{lead,companion:crew,visits:saved.fieldNotes?.length??0}}
  const context={generator:GENERATOR_ID,baseDigest,lead,binding,base,available:1}
  const journal={active:0,slots:[{...base,baseDigest,lead,changes:[],receipts:[]},null],migrations}
  const input=seq=>{
    const id=JSON.stringify([lead,crew,seq])
    return {world:key,lead,seq,schema,baseDigest,receipts:[id],
      changes:[{id,seq,schema,kind:'cargo.add',target:crew,subject:'bandage',amount:1,lead}]}
  }
  return {world,at,baseFile,saved,context,journal,seven:input(7),eight:input(8),launch:clone(launch)}
}

async function waitFor(test){
  const end=Date.now()+45000
  while(!test()){
    if(Date.now()>end)throw Error('No room response for '+String(test))
    await pause(15)
  }
}

async function connect(server,room,role,sockets){
  const origin='http://127.0.0.1:'+server.address().port
  const ws=new WebSocket(origin.replace('http','ws')+'/ws',{origin})
  sockets.push(ws)
  const messages=[],decisions=[],state={}
  let fault
  ws.on('error',e=>{fault=e})
  ws.on('message',data=>{
    const m=JSON.parse(data)
    if(['error','saveError'].includes(m.type))fault=Error(m.message)
    if(m.type==='frame'){
      Object.assign(state,m.data)
      decisions.push(...m.decisions||[])
    }else messages.push(m)
  })
  const send=data=>ws.send(JSON.stringify(data))
  const wait=done=>waitFor(()=>{
    if(fault)throw fault
    return done()
  })
  const next=async(type,seq)=>{
    const match=m=>m.type===type&&(seq===undefined||seq===m.seq)
    await wait(()=>messages.some(match))
    return messages.splice(messages.findIndex(match),1)[0]
  }
  await once(ws,'open')
  send({type:role==='host'?'host':'join',name:role,outfit:'hiker',room,build,protocol:2,worldContract})
  const welcome=await next('welcome')
  assert.ok(welcome.dedicated&&welcome.durable&&welcome.role===role)
  send({type:'load'})
  await next('ready')
  send({type:'active'})
  await wait(()=>state.pack)
  return {welcome,ws,send,decisions,state,wait,save:async seq=>{
    send({type:'save',seq})
    return (await next('saved',seq)).revision
  }}
}

async function exercise(row,t){
  const {seed,crew,record}=row
  const dir=await mkdtemp(join(tmpdir(),'journal-return-'))
  const room=randomBytes(16).toString('hex')
  const sockets=[]
  let server,store,db
  const close=async()=>{
    for(const socket of sockets.splice(0))socket.terminate()
    if(server){await server.stop();server=null}
    if(db){db.close();db=null}
    if(store){store.close();store=null}
  }
  try{
    let identity=profile()
    store=openWorldStore(dir,1,true,undefined,()=>identity)
    const setup=await restore(row,store,room)
    const {world,baseFile,saved,context,journal,seven,eight,launch}=setup
    const start=async()=>{
      server=createGameServer({worldDir:dir,dedicated:true,serverBuild:build,maxPlayers:2,crewProfile:profile})
      server.server.listen(0,'127.0.0.1')
      await once(server.server,'listening')
      return connect(server.server,room,'host',sockets)
    }
    const host=await start()
    const guest=await connect(server.server,room,'guest',sockets)
    assert.equal(guest.welcome.shared.cache[crew],undefined)
    assert.ok(!JSON.stringify(guest.welcome).includes('second-profile'))
    assert.equal(host.state.pack.bag.bandage,2)
    const zero=await host.save(1)
    const initial=await store.readCrew(room,zero)
    same(initial.saved.cache[crew],{bandage:1,beans:2})
    const act=(seq,data)=>host.send({type:'action',seq,data})
    const stow={cmd:'stow',k:'bandage',count:1,source:crew}
    act(1,{cmd:'contactAction',k:'packs',source:crew})
    act(2,stow)
    await host.wait(()=>host.decisions.length>=2)
    same(host.decisions.map(r=>r[0]),[1,2])
    same(host.decisions[1],[2,true])
    const first=await host.save(2)
    const sevenHost=await store.readCrew(room,first)
    same(sevenHost.saved.cache[crew],{bandage:2,beans:2})
    db=new DatabaseSync(join(dir,'worlds.sqlite'),{readOnly:true})
    const rows=db.prepare('SELECT revision,approval,journal FROM crew_copies WHERE room=?')
    const opening=rows.get(room)
    // The second transfer reaches the real writer. No acknowledgement
    // from it reaches the disconnected client or its other profile.
    host.ws.pause()
    act(3,stow)
    host.send({type:'save',seq:3})
    await waitFor(()=>{
      const r=rows.get(room)
      return r.revision>opening.revision&&!JSON.parse(r.journal).pending
    })
    const captured=rows.get(room)
    same(host.decisions.map(r=>r[0]),[1,2])
    same(host.decisions[1],[2,true])
    const second=captured.revision
    const eightHost=await store.readCrew(room,second)
    same(eightHost.saved.cache[crew],{bandage:3,beans:2})
    same([sevenHost.saved.bag.bandage,eightHost.saved.bag.bandage??0],[1,0])
    const native=copy=>exportRun({...copy.saved,slot:saved.slot})
    const cargo=await native(sevenHost),last=await native(eightHost)
    const kept=writePrior(journal,[{id:seven.receipts[0],priority:1,input:seven}],context)
    assert.ok(kept.ok,kept.reason)
    const previous=JSON.stringify(kept.next)
    const stage=await stageJournalCopy(world,previous,eight,context,[last,cargo])
    assert.ok(stage.ok,stage.reason)
    const archive=stage.text
    const {progress}=await readWorldSave(archive)
    const marker=(state,text)=>({active:state.active,slot:active(state),digest:digest(text),migrations:journal.migrations})
    const source=(input,published,available=1)=>({previous,baseFile,published,frame:{mode:'local',input,context:{...context,available}}})
    const old=marker(kept.next,cargo)
    const restored=await read(archive,source(seven,old,0))
    assert.ok(restored.saved,restored.ledger?.reason||restored.problem)
    same(restored.saved.cache[crew],{bandage:2,beans:2})
    same(active(restored.ledger.next).receipts,seven.receipts)
    same(restored.ledger.events,[])
    assert.equal((await read(archive,source(eight,old,0))).ledger.reason,'storage_full')
    const staged=await read(archive,source(eight,old))
    assert.ok(staged.ledger.staged)
    same(staged.ledger.next,progress.checkpoint)
    const current=marker(progress.checkpoint,last)
    const file={original:record,launch,archive,source:source(eight,current,0)}
    const storage=join(dir,'profile-two')
    await mkdir(storage)
    const {archive:out,...retained}=file
    const bytes=JSON.stringify(retained)
    await writeFile(join(storage,'copy'),out,{flag:'wx'})
    await writeFile(join(storage,'records'),bytes,{flag:'wx'})
    const verified=await read(archive,file.source)
    assert.ok(verified.saved,verified.ledger?.reason||verified.problem)
    const reconcile=({archive,...records})=>store.reconcileJournal(room,second,archive,JSON.stringify(records))
    const receipt=await reconcile(file)
    assert.ok(receipt.ok,receipt.reason)
    same(receipt.events,[])
    same([receipt.accepted,receipt.local.seq,receipt.host.seq],[second,8,2])
    same(receipt.local,verified.ledger.receipt)
    same(receipt.host,eightHost.receipt)
    same(receipt.migrations,journal.migrations)
    same(receipt.log,verified.ledger.migrationLog)
    same(receipt,await reconcile(file))
    const child=fileURLToPath(new URL('./fixtures/save-boundaries/journal/reopen-room.mjs',import.meta.url))
    const result=spawnSync(process.execPath,[child,dir,room,String(second)],{encoding:'utf8',timeout:30000})
    assert.equal(result.status,0,result.error?.message||result.stderr)
    same(JSON.parse(result.stdout),receipt)
    identity={...profile(),profile:'unrelated'}
    assert.equal((await reconcile(file)).ok,false)
    identity=profile()
    const interrupted=reconcile(file)
    identity=null
    assert.equal((await interrupted).ok,false)
    identity=profile()
    assert.equal((await store.reconcileJournal(room,first,archive,bytes)).ok,false)
    same(rows.get(room),captured)
    const changed=clone(file)
    changed.source=source(seven,old,0)
    assert.equal((await reconcile(changed)).ok,false)
    const foreign=clone(file)
    foreign.original=history.samples.find(x=>x.seed!==seed).record
    assert.equal((await reconcile(foreign)).ok,false)
    const corrupt=clone(file)
    corrupt.source.published.digest=digest(cargo)
    assert.equal((await reconcile(corrupt)).ok,false)
    const claim=clone(file)
    claim.source.frame.mode='host'
    claim.source.frame.result=receipt.host
    assert.equal((await reconcile(claim)).ok,false)
    // Matching bag counts and a freshly computed local checksum cannot
    // approve a different survivor in either of the two copies.
    for(const i of [0,1]){
      const edited=clone(progress),doc=clone(file)
      const active=i===edited.checkpoint.active
      const saved=structuredClone((active?eightHost:sevenHost).saved)
      saved.health=saved.health>10?saved.health-1:saved.health+1
      const changed=edited.copies[i]=await native({saved})
      if(active)doc.source.published.digest=digest(changed)
      doc.archive=await saveWorld(world,{progress:edited})
      assert.ok((await read(doc.archive,doc.source)).saved)
      same(await reconcile(doc),{ok:false,events:[],reason:'checkpoint_conflict',receipt:{recovery:'preserve_original'}})
    }
    same(rows.get(room),captured)
    await close()
    // A running simulation can autosave between welcome and the private
    // read. Check one cold revision, then prove the host reopens that revision.
    db=new DatabaseSync(join(dir,'worlds.sqlite'),{readOnly:true})
    const {revision}=db.prepare('SELECT revision FROM worlds WHERE room=?').get(room)
    store=openWorldStore(dir,1,true,undefined,profile)
    const cold=await store.readCrew(room,revision)
    assert.ok(cold,'accepted crew copy missing from the closed world')
    same(cold.receipt,eightHost.receipt)
    const reopened=await readFile(join(storage,'copy'),'utf8')
    const records=await readFile(join(storage,'records'),'utf8')
    same([reopened,records],[archive,bytes])
    same(await store.reconcileJournal(room,revision,reopened,records),receipt)
    same(digest(JSON.parse(records).original),digest(record))
    const back=await start()
    assert.equal(back.welcome.revision,revision)
    const p=back.welcome.personal
    same(p.cache[crew],{beans:2,bandage:3})
    same([p.partner.id,p.partner.name,p.bag.bandage??0],[crew,saved.partner.name,0])
    same(cold.saved.cache[crew],p.cache[crew])
    t.diagnostic('JOURNAL_COPY '+JSON.stringify({seed,lead:context.lead,base:context.baseDigest,
      previous:digest(previous),archive:digest(archive),records:digest(records),accepted:receipt.accepted}))
    return {seed,companion:crew,name:p.partner.name,at:setup.at,original:digest(record),from:history.generator,to:GENERATOR_ID,
      prior:restored.ledger.receipt.seq,local:receipt.local.seq,host:receipt.host.seq,receipts:active(verified.ledger.next).receipts.length,
      cargo:p.cache[crew],log:receipt.log.map(e=>[e.fromSeq,e.toSeq])}
  }finally{
    await close()
    await rm(dir,{recursive:true,force:true,maxRetries:4})
  }
}

test('old generator crew copies agree with private live host transfers after an interrupted journal write',async t=>{
  const known=new Map()
  for(const seed of ['0','00','00','0']){
    const result=await exercise(history.samples.find(row=>row.seed===seed),t)
    if(known.has(seed))same(result,known.get(seed))
    else known.set(seed,result)
    t.diagnostic('CREW_JOURNAL '+JSON.stringify(result))
  }
  assert.notEqual(known.get('0').companion,known.get('00').companion)
  assert.notDeepEqual(known.get('0').at,known.get('00').at)
})
