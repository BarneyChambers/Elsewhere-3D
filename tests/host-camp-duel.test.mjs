import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {campJournal} from '../src/world-depth/host/owner/camp-journal.js'
import {setTimeout as delay} from 'node:timers/promises'
import {Worker,workerData,parentPort} from 'node:worker_threads'
import {mkdtemp,readFile,writeFile,rm,rmdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {worldIdentity} from '../Elsewhere/src/world-contract.js'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {gameFormat} from '../src/saves.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {action,menuAction,packAction} from '../src/server-actions.js'
import {vicinity} from '../src/vicinity.js'
import {pickup,searchCamp} from './camp-controls.mjs'
import {encodeFrame,refreshAfterAction} from '../src/server-frame.js'
import {transferPlan} from '../src/transfer-plan.js'
import {items} from '../src/items.js'
import {applyCommand} from '../src/world-depth/host/contract.js'
import {roomCampAction,roomCampReply} from '../src/world-depth/host/owner/room-camp.js'
import {prepareCheckpoint} from '../tools/checkpoint-codec.mjs'
import {CoopSession} from '../src/coop-session.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import examples from '../src/world-depth/host/examples.json' with {type:'json'}
const options={cacheScale:.06}
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const source='drop/camp-kit'
const guests=['guest','guest2']

function resolveCamp(world,kit){
  const key=JSON.stringify([GENERATOR_ID,world.seed,'world',1])
  const role=kit.id,entity=JSON.stringify([key,'entity',role,0]),at=[kit.p[0],kit.y,kit.p[1]]
  const plan={key,seed:world.seed,version:1,bindings:[{role,id:entity,siteId:role,slot:0,level:0,at}]}
  const selected=resolveRole({planKey:key},{schema:1,planKey:key,role,entity,level:0,slot:0},{plan,pair,lookup})
  assert.ok(selected.ok,selected.reason)
  assert.deepEqual(selected.receipt.at,at)
  const {planKey,schema,siteId}=selected.receipt
  return {planKey,schema,siteId,role,entity}
}

function grantsFor(world,owner,binding){
  const state=structuredClone(examples.cases.find(f=>f.seed===world.seed).state)
  const {planKey:worldKey,role,entity,siteId}=binding
  assert.equal(state.target.source,source)
  assert.equal(state.target.cargo,'wall')
  assert.equal(state.grants.length,guests.length)
  state.grants.forEach((g,i)=>{g.actor=guests[i];g.roles=[role]})
  state.world=worldKey
  state.otherTargets=[]
  Object.assign(state.target,{id:entity,siteId,role,stock:owner.cache[source].wall})
  assert.equal(state.target.stock,1)
  return state
}

function arena(world,checkpoint,dedicated=false,invites,database,resume=false){
  const {seed,home}=world,settings={seed,mode:'explore',nonce:0}
  const shared=new SharedState(settings,checkpoint?.shared)
  const land=new Land(world).generate(...home.p.map(tile),0)
  function player(role){
    const saved=role&&checkpoint&&restoreState(settings,checkpoint.personal[role],checkpoint.shared)
    const g=new Game({seed,p:home.p,centre:home.p,town:home.name,yaw:0},{...settings,testKit:false,saved})
    if(role)shared.bind(role,g)
    g.integrate(structuredClone(land))
    g.readyAtSpawn(!!saved)
    const kits=g.drops.filter(d=>d.id===source)
    assert.equal(kits.length,1)
    if(!saved){g.p=kits[0].p.slice();g.reveal(kits[0])}
    return g
  }
  const owner=player('host'),actors=Object.fromEntries(guests.map(role=>[role,player(role)]))
  shared.sync()
  const kit=owner.drops.find(d=>d.id===source)
  const binding=resolveCamp(world,kit)
  const state=checkpoint?.host??grantsFor(world,owner,binding)
  assert.equal(state.target.id,binding.entity)
  assert.equal(state.target.siteId,binding.siteId)
  const room={id:'a'.repeat(32),shared,state,binding,tick:checkpoint||resume?26:20,gameMs:checkpoint||resume?2600:2000}
  if(!dedicated)room.database=database??new DatabaseSync(':memory:')
  function connect(actor){
    const game=player(),notices=[],sent=[]
    const connection=room.state.grants.find(g=>g.actor===actor).connection
    // In-memory welcome, load and active.
    const online=new CoopSession({...!dedicated&&{camp:{room,connection}},origin:'https://example.invalid',change(){},
      hello:{type:'join',room:room.id,seed,name:actor,outfit:'hiker'},
      socket:()=>({readyState:1,bufferedAmount:0,send:s=>sent.push(JSON.parse(s)),close(){this.readyState=3}})})
    online.connect()
    const ws=online.ws,read=packet=>ws.onmessage({data:JSON.stringify(packet)})
    ws.onopen()
    assert.equal(sent.at(-1).type,'join')
    const config={...settings,generator:GENERATOR_ID}
    read({type:'welcome',room:room.id,role:actor,game:config,dedicated:true,durable:true,invites,
      generator:GENERATOR_ID,worldId:worldIdentity(config),online:3})
    assert.equal(online.state,'online')
    online.prepare(game)
    online.attach(game,event=>notices.push(event))
    online.load()
    assert.equal(sent.at(-1).type,'load')
    read({type:'ready',...dedicated&&{campVersion:1}})
    assert.equal(sent.at(-1).type,'active')
    assert.equal(game.roadSeat,actor)
    assert.ok(game.serverReplica)
    return {online,game,notices,sent,read}
  }
  const clients=Object.fromEntries(guests.map(role=>[role,connect(role)]))
  // Read the actual booted room. Before connecting, this process had
  // only a new world, its original grants and a handle to the host store.
  return {room,owner:room.shared.games.get('host'),actors:Object.fromEntries(
    guests.map(role=>[role,room.shared.games.get(role)])),clients,take:packAction('take','wall',kit)}
}

const wall=g=>g.bag.wall??0
const stock=g=>g.cache[source]?.wall??0
const bySeat=read=>Object.fromEntries(guests.map(actor=>[actor,read(actor)]))

// A local 250 ms round-trip schedule. Both legitimate commands
// leave at t=0. The host serialises arrivals at t=125. Deliver replies in
// the opposite order at t=250. This does not measure a physical network.
async function race({owner,room,actors,clients,take},order,retry){
  const [winner,loser]=order
  const before=structuredClone(room.state)
  const observations=[],inputs={},pending={},leg=125
  let now=0,started
  function observe(){
    observations.push({ms:now,elapsedMs:Math.round(performance.now()-started),revision:room.state.worldRevision,stock:stock(owner),
      seats:bySeat(actor=>{
        const {game,online}=clients[actor]
        return {held:wall(actors[actor]),shown:wall(game),available:stock(game),
          pending:online.monitor.pending.size,ui:online.commandResult?.ui??null}
      })})
  }
  const send={}
  for(const actor of guests){
    const {online}=clients[actor]
    // Most guests receive only their room invitation. Also exercise a local
    // welcome with a list, changing the second entry alone on cold return.
    if(actor===guests[1])online.invites=[room.id,'other']
    if(retry){
      const record=retry.pending[actor],input=retry.inputs[actor]
      assert.equal(online.prepareCampTake(take,input),false)
      assert.equal(online.camp.prepare(online,take,input).commit(),undefined)
      assert.equal(await online.restoreCampTake(input),false)
      const edited=JSON.parse(record)
      edited.generation++
      assert.equal(await online.restoreCampTake(JSON.stringify(edited)),false)
      assert.equal(await online.restoreCampTake(retry.pending[actor===winner?loser:winner]),false)
      const list=online.invites,invitation=online.hello.room
      delete online.hello.room
      assert.equal(await online.restoreCampTake(record),false)
      online.hello.room=invitation
      if(list){
        online.invites=undefined
        assert.equal(await online.restoreCampTake(record),false)
      }
      online.invites=[room.id,'replacement']
      assert.equal(await online.restoreCampTake(record),false)
      online.invites=list
      assert.equal(online.seq,0)
      assert.equal(online.monitor.pending.size,0)
      assert.equal(online.commandResult,null)
    }
    const submit=retry?await online.restoreCampTake(retry.pending[actor]):online.prepareCampTake(take)
    assert.equal(typeof submit,'function')
    const input=inputs[actor]=structuredClone(online.awaitingCommand.request.input)
    assert.equal(input.actor,actor)
    assert.equal(input.tick,retry?26:20)
    assert.equal(input.revision,0)
    if(retry){
      assert.deepEqual(input,{...retry.inputs[actor],tick:26})
      assert.equal(await online.checkpointCampTake(),null)
      assert.equal(await online.restoreCampTake(retry.pending[actor]),false)
    }else{
      const record=pending[actor]=await online.checkpointCampTake()
      assert.equal(typeof record,'string')
      assert.equal(record.includes(room.id),false)
      assert.equal(record.includes('other'),false)
      assert.equal(input.id.includes(room.id),false)
    }
    assert.equal(online.command(take),false)
    assert.equal(online.monitor.pending.size,1)
    send[actor]=submit
  }
  assert.notEqual(inputs[winner].id,inputs[loser].id)
  started=performance.now()
  observe()
  await delay(leg)
  now+=leg
  const replies={}
  for(const actor of order){
    replies[actor]=send[actor]()
    assert.equal(typeof replies[actor],'function')
    assert.equal(send[actor](),undefined)
    assert.equal(room.state.worldRevision,1)
    assert.equal(wall(actors[winner]),1)
    assert.equal(wall(actors[loser]),0)
  }
  observe()
  assert.equal(wall(owner),0)
  assert.equal(room.state.committed.length,1)
  const {receipt,event}=room.state.committed[0]
  assert.equal(receipt.actor,winner)
  assert.equal(receipt.id,inputs[winner].id)
  assert.equal(receipt.tick,20)
  assert.equal(receipt.count,1)
  assert.equal(event.detail.cargo,'wall')
  assert.equal(room.state.target.holder,winner)
  assert.equal(room.state.target.revision,1)
  assert.equal(room.state.target.stock,0)
  assert.equal(stock(owner),0)
  for(const actor of guests){
    const {game,online}=clients[actor]
    assert.equal(online.monitor.pending.size,1)
    assert.equal(online.commandResult,null)
    assert.equal(wall(game),0)
    assert.equal(stock(game),1)
    assert.equal(stock(actors[actor]),0)
    const credit=state=>state.grants.find(g=>g.actor===actor).capacity
    assert.equal(credit(before)-credit(room.state),Number(!retry&&actor===winner))
  }
  if(retry)assert.deepEqual(room.state,before)
  await delay(leg)
  now+=leg
  for(const actor of [loser,winner]){
    const {online,game,notices}=clients[actor]
    replies[actor]()
    const answer=online.commandResult
    assert.equal(answer.ui,'clear')
    assert.equal(answer.ok,actor===winner)
    assert.equal(online.monitor.pending.size,0)
    assert.equal(online.monitor.rejected,Number(actor===loser))
    assert.equal(online.monitor.lastAction.ok,answer.ok)
    assert.equal(wall(game),wall(actors[actor]))
    assert.equal(stock(game),stock(owner))
    assert.equal(notices.at(-1),'hostCommand')
    const count=notices.length
    replies[actor]()
    assert.equal(notices.length,count)
    if(actor===loser){
      assert.equal(clients[winner].online.monitor.pending.size,1)
      assert.equal(wall(clients[winner].game),0)
      assert.equal(answer.reason,'stale_revision')
      assert.deepEqual(answer.receipt.resync,{world:room.state.world,target:receipt.target,
        holder:winner,remaining:0,revision:1})
    }else assert.deepEqual(answer.receipt,receipt)
  }
  observe()
  return {inputs,pending,observations,answers:bySeat(actor=>clients[actor].online.commandResult),
    commit:room.state.committed[0]}
}

function revokedAtSend({room,actors,owner,clients,take}){
  const {online,game}=clients.guest
  for(const [object,key,value] of [[room,'tick',room.tick-1],[room,'gameMs',room.gameMs-1],
    [room,'binding',{...room.binding,siteId:'unmatched'}],[game,'serverReplica',false],
    [game,'roadSeat','guest2'],[room,'state',{...room.state,epoch:room.state.epoch+1}]]){
    const send=online.prepareCampTake(take)
    assert.equal(typeof send,'function')
    const old=object[key]
    object[key]=value
    try{
      const deliver=send()
      if(deliver)deliver()
      assert.equal(online.commandResult.ok,false,key)
      assert.equal(online.monitor.pending.size,0,key)
      assert.equal(room.state.committed.length,0,key)
      assert.equal(stock(owner),1,key)
      assert.equal(wall(actors.guest),0,key)
    }finally{object[key]=old}
  }
}

async function checkPickupControls(world){
  const rows=[]
  for(const route of ['pack','bar','all']){
    const {room,owner,actors,clients}=arena(world)
    const {game,online,sent}=clients.guest
    const state=room.state
    const view=g=>structuredClone([g.bag,g.cache[source],g.actionBar])
    const start=view(game),hostStart=view(actors.guest)
    const messages=sent.length
    assert.equal(online.ownsCampTake(packAction('all','clothing')),false)
    assert.equal(online.ownsCampTake(packAction('take','wood',{id:source})),false)
    assert.equal(online.ownsCampTake(packAction('take','wall',{id:'elsewhere'})),false)
    room.state={...state,epoch:state.epoch+1}
    assert.equal(pickup(game,route,online),'Pickup unavailable')
    assert.equal(online.awaitingCommand==null,true)
    assert.equal(online.monitor.pending.size,0)
    assert.deepEqual(view(game),start)
    assert.deepEqual(view(actors.guest),hostStart)
    room.state=state
    assert.equal(pickup(game,route,online),'Waiting for supplies')
    const {request}=online.awaitingCommand
    assert.equal(request.input.kind,'pack.take')
    assert.equal(request.input.payload.cargo,'wall')
    assert.equal(request.input.payload.count,1)
    assert.equal(pickup(game,route,online),'Pickup unavailable')
    assert.equal(online.awaitingCommand.request,request)
    assert.equal(online.monitor.pending.size,1)
    assert.deepEqual(view(game),start)
    assert.equal(stock(owner),0)
    assert.equal(wall(actors.guest),1)
    assert.equal(wall(actors.guest2),0)
    assert.equal(room.state.committed.length,1)
    await Promise.resolve()
    assert.equal(online.commandResult.ok,true,online.commandResult.reason)
    assert.equal(online.commandResult.receipt.id,request.input.id)
    assert.equal(online.monitor.pending.size,0)
    assert.equal(wall(game),1)
    assert.equal(game.cache[source]?.wall,undefined)
    assert.deepEqual(view(game),view(actors.guest))
    if(route==='bar')assert.equal(game.actionBar[2],'wall')
    if(route==='all'){
      // A fresh bag now fits every supply, including both planks.
      const legacy=arena(world).actors.guest
      assert.deepEqual(view(legacy),hostStart)
      assert.equal(action(legacy,packAction('all',null)),true)
      assert.deepEqual(view(game),view(legacy))
      assert.equal(game.cache[source],undefined)
      for(const [id,n] of Object.entries(start[1]))assert.equal(game.bag[id],(start[0][id]??0)+n)
    }
    const after=view(game),receipt=online.commandResult.receipt
    room.tick++
    room.gameMs+=100
    assert.equal(online.retryCampTake(),true)
    await Promise.resolve()
    assert.deepEqual(online.commandResult.receipt,receipt)
    assert.deepEqual(view(game),after)
    assert.deepEqual(view(actors.guest),after)
    assert.equal(room.state.worldRevision,1)
    assert.equal(room.state.committed.length,1)
    assert.equal(sent.length,messages)
    rows.push({route,seed:world.seed,stock:stock(owner),owned:wall(actors.guest),shown:wall(game),
      bound:game.actionBar.indexOf('wall'),fire:game.bag.fire,bedroll:game.bag.bedroll,remainingWood:game.cache[source]?.wood??0,revision:room.state.worldRevision})
  }
  return rows
}

async function checkSearch(world){
  const view=g=>structuredClone([g.bag,g.cache[source],g.actionBar])
  const rows=[]
  for(const route of ['take:wall','all']){
    const {room,actors,owner,clients}=arena(world)
    const {game,online,sent}=clients.guest
    const live=searchCamp(actors.guest)
    // A nearby dropped bandage is in Backpack range but not in this panel.
    assert.equal(owner.drop('bandage'),true)
    room.shared.sync()
    const other=vicinity(actors.guest).find(s=>s.f.id!==source&&s.bag.bandage).f.id
    const before=view(game),messages=sent.length,state=room.state
    const click=()=>pickup(game,route,online,live)
    room.state={...state,grants:state.grants.map(g=>({...g,eligible:false}))}
    assert.equal(click(),'Waiting for supplies')
    await Promise.resolve()
    assert.equal(online.commandResult.reason,'not_eligible')
    assert.equal(room.state.committed.length,0)
    assert.deepEqual(view(actors.guest),before)
    assert.deepEqual(view(game),before)
    room.state=state
    const actor=actors.guest,at=actor.p
    actor.p=[at[0]+100,at[1]]
    assert.equal(click(),'Waiting for supplies')
    await Promise.resolve()
    assert.equal(online.commandResult.reason,'pickup_unavailable')
    assert.equal(room.state,state)
    assert.deepEqual(view(actor),before)
    assert.deepEqual(view(game),before)
    actor.p=at
    assert.equal(click(),'Waiting for supplies')
    const {input}=online.awaitingCommand.request
    assert.equal(click(),'Pickup unavailable')
    assert.deepEqual(view(game),before)
    assert.equal(stock(owner),0)
    assert.equal(wall(actors.guest),1)
    assert.equal(wall(actors.guest2),0)
    await Promise.resolve()
    const receipt=online.commandResult.receipt
    assert.equal(receipt.id,input.id)
    assert.equal(room.state.target.stock,0)
    assert.equal(room.state.worldRevision,1)
    const legacy=arena(world).actors.guest
    const [cmd,k]=route.split(':')
    assert.ok(action(legacy,menuAction(cmd,k,searchCamp(legacy))))
    assert.deepEqual(view(game),view(legacy))
    assert.deepEqual(view(actors.guest),view(legacy))
    assert.equal(online.retryCampTake(),true)
    await Promise.resolve()
    assert.deepEqual(online.commandResult.receipt,receipt)
    assert.equal(room.state.committed.length,1)
    assert.equal(online.monitor.pending.size,0)
    assert.deepEqual(view(game),view(legacy))
    assert.deepEqual(view(actors.guest),view(legacy))
    assert.equal(sent.length,messages)
    assert.equal(owner.cache[other].bandage,1)
    assert.equal(actors.guest.cache[other].bandage,1)
    rows.push({route:'search:'+route,seed:world.seed,remaining:game.cache[source],owned:wall(actors.guest),
      shown:wall(game),revision:room.state.worldRevision})
  }
  return rows
}

async function checkLatePickup(world){
  for(const reason of ['not_connected','session_changed']){
    const {room,actors,clients,take}=arena(world)
    const {online,game}=clients.guest
    const before=structuredClone([game.bag,game.cache[source],game.actionBar])
    const unsent=online.prepareCampTake(take)
    const {id}=online.awaitingCommand.request.input
    if(reason==='not_connected'){
      // The client has consent and a record, but the click never reached
      // the room. Reopening the public save must not turn a read into a take.
      const record=await online.checkpointCampTake()
      const progress={...room.shared.checkpointGroup(),host:room.state}
      const restored=await restoreWorld(await saveWorld(world,{progress}),options)
      const cold=arena(restored.world,restored.progress)
      const client=cold.clients.guest.online
      try{
        const send=await client.restoreCampTake(record)
        assert.equal(typeof send,'function')
        const read=send()
        read()
        assert.equal(client.commandResult.reason,'pickup_unavailable')
        assert.equal(cold.room.state.committed.length,0)
        assert.equal(stock(cold.owner),1)
        assert.equal(wall(cold.actors.guest),0)
        const fresh=client.prepareCampTake(cold.take)
        const deliver=fresh()
        deliver()
        assert.equal(client.commandResult.ok,true)
        assert.notEqual(client.commandResult.receipt.id,id)
        assert.equal(cold.room.state.committed.length,1)
        assert.equal(wall(cold.actors.guest),1)
      }finally{for(const c of Object.values(cold.clients))c.online.finish()}
    }
    online.resolveCommand(null,true)
    assert.equal(unsent(),undefined)
    assert.equal(online.retryCampTake(packAction('all',null)),false)
    assert.equal(online.retryCampTake(packAction('bind','wall',{id:source},true,undefined,2)),false)
    assert.equal(room.state.committed.length,0)
    const lookup=online.prepareCampTake(take,online.lastCamp.input)()
    lookup()
    assert.equal(online.commandResult.reason,'pickup_unavailable')
    assert.equal(room.state.committed.length,0)
    assert.equal(wall(actors.guest),0)
    assert.equal(stock(actors.guest),1)
    const deliver=online.prepareCampTake(take)()
    assert.notEqual(room.state.committed[0].receipt.id,id)
    if(reason==='not_connected')online.ws.close()
    else room.state={...room.state,grants:room.state.grants.map(g=>g.actor==='guest'?{...g,roles:['other']}:g)}
    deliver()
    assert.equal(online.commandResult.reason,reason)
    assert.equal(online.monitor.pending.size,0)
    assert.deepEqual([game.bag,game.cache[source],game.actionBar],before)
    assert.equal(wall(actors.guest),1)
    assert.equal(actors.guest.bag.fire,before[0].fire)
    assert.equal(room.state.committed.length,1)
  }
}

async function run({seed,order,file,retry}){
  const bytes=retry?await readFile(file,'utf8'):null
  const {world,progress}=retry?await restoreWorld(bytes,options):{world:new World(seed,options)}
  assert.equal(world.seed,seed)
  if(retry){
    validateGroup({seed,nonce:0,mode:'explore'},progress.personal,progress.shared)
    assert.deepEqual(Object.keys(progress.personal).sort(),['guest','guest2','host'])
  }
  if(!retry)revokedAtSend(arena(world))
  const controls=retry?[]:await checkPickupControls(world)
  if(!retry){
    controls.push(...await checkSearch(world))
    await checkLatePickup(world)
  }
  const scene=arena(world,progress)
  const {room,actors,owner}=scene
  const before=room.shared.checkpointGroup()
  assert.equal(room.state.worldRevision,retry?1:0)
  assert.equal(stock(owner),retry?0:1)
  for(const actor of guests)assert.equal(wall(actors[actor]),Number(!!retry&&actor===order[0]))
  const observed=await race(scene,order,retry)
  const group=room.shared.checkpointGroup()
  if(retry){
    assert.deepEqual(group,before)
    assert.deepEqual(room.state,progress.host)
  }
  const body=bytes??await saveWorld(world,{progress:{...group,host:room.state}})
  assert.equal(body.includes(room.id),false)
  if(!retry)await writeFile(file,body,{flag:'wx'})
  return {...observed,controls,digest:createHash('sha256').update(body).digest('hex')}
}

function phase(data){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{campCheck:true,...data}})
    let result
    worker.once('message',msg=>{result=msg})
    worker.once('error',reject)
    // A second authority cannot start until the first one has exited.
    worker.once('exit',code=>code===0&&result?resolve(result):reject(Error('Camp worker exit '+code)))
  })
}

async function compare(seed,order,file){
  const first=await phase({seed,order,file})
  const second=await phase({seed,order,file,retry:{inputs:first.inputs,pending:first.pending}})
  assert.equal(first.digest,second.digest)
  assert.deepEqual(second.commit,first.commit)
  assert.deepEqual(second.answers,first.answers)
  return {seed,order,first,second}
}

const clientProcess=process.argv[2]==='--private-camp'
if(clientProcess){
  const [,,,seed,role,file,phase]=process.argv
  if(phase==='after')await afterBedroll(seed,role,file)
  else await privatePickup(seed,role,file,phase==='take')
}else if(workerData?.campCheck)parentPort.postMessage(await run(workerData))
else test('the generated camp wall survives a cold room restart in both world orders at 250 ms RTT',async t=>{
  const observations=new Map()
  const trips=[['0',guests],['00',guests.slice().reverse()]]
  for(const [seed,order] of [...trips,...trips.toReversed()]){
    const dir=await mkdtemp(join(tmpdir(),'elsewhere-camp-duel-')),file=join(dir,'room.json')
    try{
      const {first,second}=await compare(seed,order,file)
      // Compare the save and the actual owner results, excluding only the
      // duration of each network leg on this machine.
      const evidence={seed,order,digest:first.digest,answers:first.answers,controls:first.controls}
      if(observations.has(seed))assert.deepEqual(evidence,observations.get(seed))
      else observations.set(seed,evidence)
      t.diagnostic(JSON.stringify({...evidence,first:first.observations,second:second.observations}))
    }finally{
      await rm(file,{force:true})
      await rmdir(dir)
    }
  }
  assert.notEqual(observations.get('0').digest,observations.get('00').digest)
})

function checkDedicatedSession(world,order){
  const {clients,room,actors,take}=arena(world,null,true)
  const [winner,loser]=order
  const transport={guest:{},guest2:{}}
  const send=(actor,data=take)=>{
    const {online,game,sent}=clients[actor],held=wall(game)
    assert.equal(online.camp,undefined)
    assert.equal(online.ownsCampTake(take),true)
    assert.ok(online.command(data))
    const packet=sent.at(-1)
    assert.equal(packet.type,'action')
    assert.equal(packet.data.campTake,1)
    assert.ok(!Object.hasOwn(packet.data,'role'))
    assert.equal(online.command(take),false)
    assert.equal(online.monitor.pending.size,1)
    assert.equal(wall(game),held)
    assert.equal(online.commandResult,null)
    return packet
  }
  function frame(actor,request,decision,tick=20){
    const data=JSON.parse(encodeFrame(actors[actor],transport[actor]).raw)
    return {type:'frame',seq:0,held:0,tick,actionAck:request?.seq||0,net:{hz:30},data,
      ...request&&{campReply:roomCampReply(actor,request.seq,decision)}}
  }
  try{
    const other=clients[loser]
    other.read(frame(loser))
    assert.equal(stock(other.game),1)
    const sent=bySeat(send)
    const first=roomCampAction(room.shared,winner,sent[winner].data,20,2000)
    const late=roomCampAction(room.shared,loser,sent[loser].data,20,2000)
    assert.ok(first?.ok)
    assert.equal(late.decision.result.reason,'stale_revision')
    room.shared.sync()
    const saved=room.shared.checkpointGroup()
    const {sharedText,rows}=prepareCheckpoint(room.shared.settings,saved.personal,saved.shared)
    const persisted=JSON.parse(sharedText)
    assert.deepEqual(persisted.roomCamp.receipt,first.decision.result.receipt)
    assert.ok(!Object.hasOwn(JSON.parse(rows[winner].text),'roomCamp'))
    assert.equal(wall(clients[winner].game),0)
    const {online,game,read}=clients[winner]
    refreshAfterAction(transport[loser],sent[loser].data)
    const staleFrame=frame(loser,sent[loser],late.decision)
    const {world:plan,target:entity,revision:version,remaining:left}=late.decision.result.receipt.resync
    assert.deepEqual(staleFrame.campReply,{seq:sent[loser].seq,decision:null,reason:'stale_revision',
      resync:{world:plan,target:entity,revision:version,remaining:left}})
    // Lose the first stock update. A repeated notice and a late lower
    // sequence do not confirm that the emptied kit has reached this seat.
    const delta=frame(loser,sent[loser],late.decision)
    assert.equal(delta.data.stock,undefined)
    other.read(delta)
    other.read(staleFrame)
    assert.equal(other.online.commandResult,null)
    assert.equal(other.sent.at(-1),sent[loser])
    assert.deepEqual([wall(other.game),stock(other.game),other.online.monitor.pending.size],[0,1,1])
    let confirmed
    for(let n=0;n<16&&!other.online.commandResult;n++){
      confirmed=frame(loser,sent[loser],late.decision)
      other.read(confirmed)
    }
    const {world:key,target,revision,remaining}=late.decision.result.receipt.resync
    const refusal={ok:false,reason:'stale_revision',ui:'clear',receipt:{field:'input.revision',
      recovery:'resync_target',resync:{world:key,target,revision,remaining}}}
    assert.deepEqual(other.online.commandResult,refusal)
    const observed=other.online.commandResult
    assert.deepEqual([wall(other.game),stock(other.game),other.online.monitor.pending.size],[0,0,0])
    const answer=frame(winner,sent[winner],first.decision)
    read(answer)
    assert.deepEqual(online.commandResult.receipt,persisted.roomCamp.receipt)
    assert.deepEqual(clients[winner].sent.at(-1),{type:'campAck',seq:sent[winner].seq})
    assert.deepEqual(clients[loser].sent.at(-1),{type:'campAck',seq:sent[loser].seq})
    assert.equal(online.commandResult.ui,'clear')
    assert.equal(online.monitor.pending.size,0)
    assert.equal(online.monitor.lastAction.ok,true)
    assert.equal(wall(game),1)
    read(answer)
    assert.equal(wall(game),1)
    const retry=send(winner)
    const replay=roomCampAction(room.shared,winner,retry.data,26,2600)
    assert.deepEqual(replay.decision.result.events,[])
    read(frame(winner,retry,replay.decision,26))
    assert.deepEqual(online.commandResult.receipt,persisted.roomCamp.receipt)
    assert.equal(wall(game),1)

    const repeat=send(loser)
    const refused=roomCampAction(room.shared,loser,repeat.data,26,2600)
    refreshAfterAction(transport[loser],repeat.data)
    const repeated=frame(loser,repeat,refused.decision,26)
    other.read(repeated)
    assert.deepEqual(other.online.commandResult,refusal)
    assert.deepEqual(other.sent.at(-1),{type:'campAck',seq:repeat.seq})
    assert.deepEqual(refused.decision.result.events,[])
    assert.equal(wall(other.game),0)

    // The same actor cannot turn a lost acknowledgement into a larger take.
    const changed=send(winner,{...take,count:2})
    const conflict=roomCampAction(room.shared,winner,changed.data,26,2600)
    read(frame(winner,changed,conflict.decision,26))
    assert.equal(online.commandResult.reason,'id_conflict')
    assert.deepEqual(online.commandResult.receipt.prior,persisted.roomCamp.receipt)
    const {input,state,authority}=replay.decision
    const cargo=applyCommand(state,{...input,payload:{...input.payload,cargo:'bedroll'}},authority)
    assert.equal(cargo.reason,'id_conflict')
    assert.equal(cargo.next,state)
    assert.deepEqual(cargo.events,[])
    assert.deepEqual([wall(game),wall(actors[winner]),stock(actors[loser])],[1,1,0])

    const mixed=send(loser)
    const malformed=frame(loser,mixed,refused.decision,26)
    malformed.campReply.supplies=true
    other.read(malformed)
    assert.equal(other.online.commandResult.ui,'reset')
    assert.equal(other.online.commandResult.receipt,undefined)
    assert.equal(other.sent.at(-1),mixed)

    for(const patch of [null,{revision:0},{remaining:2},{target:'another kit'},{world:'another world'}]){
      const item=send(loser)
      const missing=frame(loser,item,refused.decision,26)
      if(!patch)delete missing.campReply.resync
      else Object.assign(missing.campReply.resync,patch)
      other.read(missing)
      assert.equal(other.online.commandResult.ui,'reset')
      assert.equal(other.online.commandResult.receipt,undefined)
      assert.equal(other.sent.at(-1),item)
    }
    // Even a full, internally consistent decision may not expose
    // another seat's commitment to this client.
    const leaked=send(loser)
    const privateFrame=frame(loser,leaked,refused.decision,26)
    privateFrame.campReply={seq:leaked.seq,decision:refused.decision}
    other.read(privateFrame)
    assert.equal(other.online.commandResult.ui,'reset')
    assert.equal(other.online.commandResult.receipt,undefined)
    assert.equal(other.sent.at(-1),leaked)

    // Taking the remaining ordinary supplies removes the whole drop.
    // Its absence in a refreshed drop channel replaces the stock row.
    for(const role of order){
      const sweep=packAction('all',null)
      assert.equal(roomCampAction(room.shared,role,sweep,26,2600),null)
      assert.equal(action(actors[role],sweep),role===winner)
      room.shared.sync()
    }
    const empty=send(loser)
    const consumed=roomCampAction(room.shared,loser,empty.data,26,2600)
    refreshAfterAction(transport[loser],empty.data)
    const removal=frame(loser,empty,consumed.decision,26)
    assert.equal(removal.data.drops.some(d=>d.id===source),false)
    assert.equal(removal.data.stock.some(row=>row[0]===source),false)
    other.read(removal)
    assert.deepEqual(other.online.commandResult,refusal)
    assert.deepEqual(other.sent.at(-1),{type:'campAck',seq:empty.seq})
    assert.equal(other.game.cache[source],undefined)
    assert.equal(wall(other.game),0)

    const oldInvite=send(loser)
    other.online.invites=['replacement']
    other.read(frame(loser,oldInvite,consumed.decision,26))
    assert.equal(other.online.commandResult.reason,'session_changed')
    assert.equal(other.online.commandResult.receipt,undefined)
    assert.equal(other.sent.at(-1),oldInvite)

    // A later attempt may not borrow a matching event from another
    // connection, quantity, target or world, even with the right sequence.
    for(const change of [
      d=>{d.input.payload.count=2},d=>{d.authority.connection=loser},
      d=>{d.state.target.siteId+='-moved'},d=>{d.state.owner+='-other'},
      d=>{d.result.receipt.owner+='-other'},d=>{d.input.tick=27},
      d=>{d.state.committed[0].receipt.epoch=3}
    ]){
      const attempt=send(winner)
      const decision=JSON.parse(JSON.stringify(replay.decision))
      change(decision)
      read(frame(winner,attempt,decision,26))
      assert.equal(online.commandResult.ui,'reset')
      assert.equal(online.commandResult.ok,false)
      assert.equal(online.monitor.pending.size,0)
      assert.equal(wall(game),1)
    }
    const stale=send(winner)
    online.invites=['replacement']
    read(frame(winner,stale,replay.decision,26))
    assert.equal(online.commandResult.reason,'session_changed')
    assert.equal(clients[winner].sent.at(-1).type,'action')
    send(winner)
    online.suspend()
    assert.equal(online.commandResult.reason,'not_connected')
    assert.equal(online.monitor.pending.size,0)
    assert.deepEqual(room.shared.body.roomCamp.receipt,persisted.roomCamp.receipt)
    return {seed:world.seed,request:first.decision.input,retry:replay.decision.input,
      revision:persisted.roomCamp.receipt.worldRevision,changed:conflict.decision.result.reason,
      receipt:first.decision.result.receipt,replay:replay.decision.result.receipt,cargo:cargo.reason,
      replayEvents:replay.decision.result.events,stale:staleFrame.campReply,observed,
      skipped:staleFrame.data.seq,delta:delta.data.seq,confirmed:confirmed.data.seq,
      stock:confirmed.data.stock.find(row=>row[0]===source),repeated:repeated.campReply,
      removed:removal.data.drops.every(d=>d.id!==source),held:bySeat(role=>wall(actors[role]))}
  }finally{for(const c of Object.values(clients))c.online.finish()}
}

if(!workerData?.campCheck&&!clientProcess)test('dedicated Explore sessions settle the actor-only receipt after the inventory frame',t=>{
  for(const [seed,order] of [['0',guests],['00',guests.toReversed()]])
    t.diagnostic(JSON.stringify(checkDedicatedSession(new World(seed,options),order)))
})

function checkDedicatedDelivery(world){
  const {clients,room,actors,take}=arena(world,null,true)
  const transport={guest:{},guest2:{}}
  function frame(role,request,result){
    const data=JSON.parse(encodeFrame(actors[role],transport[role]).raw)
    return {type:'frame',seq:0,held:0,tick:20,actionAck:request?.seq||0,net:{hz:30},data,
      ...request&&{campReply:roomCampReply(role,request.seq,result.decision,result.supplies)}}
  }
  function settle(role,request){
    assert.equal(request.data.campTake,1)
    const result=roomCampAction(room.shared,role,request.data,20,2000)
    assert.ok(result.ok)
    room.shared.sync()
    refreshAfterAction(transport[role],request.data)
    return result
  }
  try{
    // Welcome can arrive with a pack still open. A click during loading
    // must neither send a command nor predict a take on the old replica.
    const other=clients.guest2
    other.online.ws.onclose()
    clearTimeout(other.online.retry)
    other.online.connect()
    const socket=other.online.ws
    const deliver=m=>socket.onmessage({data:JSON.stringify(m)})
    socket.onopen()
    const config={...room.shared.settings,generator:GENERATOR_ID}
    deliver({type:'welcome',room:room.id,role:'guest2',game:config,dedicated:true,durable:true,
      generator:GENERATOR_ID,worldId:worldIdentity(config),online:3})
    assert.equal(other.online.simReady,false)
    assert.equal(pickup(other.game,'take',other.online),'Pickup unavailable')
    assert.deepEqual([wall(other.game),stock(other.game),other.sent.at(-1).type],[0,1,'load'])

    // This actor can still take lighter goods. No wall receipt is due.
    const g=actors.guest2,kit=g.drops.find(d=>d.id===source)
    assert.ok(g.give('wood',Math.floor((g.capacity-g.load-1)/items.wood.weight)))
    assert.equal(transferPlan(g,kit,g.cache[source],'wall').max,0)
    assert.ok(transferPlan(g,kit,g.cache[source],'bedroll').max)
    deliver({type:'ready',campVersion:1})
    deliver(frame('guest2'))
    assert.equal(pickup(other.game,'all',other.online),'Waiting for supplies')
    const sweep=other.sent.at(-1),partial=settle('guest2',sweep)
    assert.equal(partial.supplies,true)
    // A supplies-only action has no camp receipt. A delayed lookup may
    // not repeat the sweep or take the wall left behind.
    const afterSupplies=structuredClone({bag:g.bag,cache:g.cache})
    const lookup=roomCampAction(room.shared,'guest2',{...sweep.data,campReplay:true},21,2100)
    assert.deepEqual(lookup,{ok:false})
    assert.deepEqual({bag:g.bag,cache:g.cache},afterSupplies)
    deliver(frame('guest2',sweep,partial))
    assert.deepEqual([wall(other.game),stock(other.game),other.online.commandResult.ok],[0,1,true])
    assert.equal(other.online.commandResult.receipt,undefined)
    assert.deepEqual(other.sent.at(-1),{type:'campAck',seq:sweep.seq})

    // Skip the first inventory-bearing frame. The following delta repeats
    // the decision, but must not settle the pickup until a pack arrives.
    const {game,online,sent,read}=clients.guest
    read(frame('guest'))
    assert.equal(pickup(game,'take',online),'Waiting for supplies')
    const request=sent.at(-1),result=settle('guest',request)
    const skipped=frame('guest',request,result),delta=frame('guest',request,result)
    assert.equal(skipped.data.pack.bag.wall,1)
    assert.equal(delta.data.pack,undefined)
    read(delta)
    assert.deepEqual([wall(game),online.commandResult,online.monitor.pending.size],[0,null,1])
    assert.equal(sent.at(-1),request)
    for(let i=0;i<16&&!online.commandResult;i++)read(frame('guest',request,result))
    assert.equal(wall(game),1)
    assert.deepEqual(online.commandResult.receipt,result.decision.result.receipt)
    assert.deepEqual(sent.at(-1),{type:'campAck',seq:request.seq})

    // A view change cancels the old UI. Consume its repeated transport
    // reply on the same seat without sending another gameplay action.
    assert.ok(online.command(take))
    const retry=sent.at(-1),again=settle('guest',retry)
    assert.deepEqual(again.decision.result.events,[])
    online.suspend()
    const cancelled=online.commandResult
    assert.equal(cancelled.reason,'not_connected')
    online.attach(game,()=>{})
    read(frame('guest',retry,again))
    assert.deepEqual(sent.at(-1),{type:'campAck',seq:retry.seq})
    assert.equal(online.commandResult,cancelled)
    assert.equal(sent.filter(m=>m.type==='action').length,2)
    assert.equal(online.monitor.pending.size,0)
    assert.equal(wall(game),1)
  }finally{for(const c of Object.values(clients))c.online.finish()}
}

if(!workerData?.campCheck&&!clientProcess)test('dedicated kit delivery survives reconnect, missing pack and a view change',()=>{
  for(const seed of ['0','00'])checkDedicatedDelivery(new World(seed,options))
})

function loseBothReplies(world){
  const {room,clients,take,actors}=arena(world)
  const {online}=clients.guest
  try{
    online.invites=[room.id,'other']
    const deliver=online.prepareCampTake(take)()
    assert.equal(room.state.committed.length,1)
    online.resolveCommand(null,true)
    online.invites[1]='changed'
    assert.equal(online.retryCampTake(),false)
    online.invites[1]='other'
    online.ws={...online.ws}
    assert.equal(online.retryCampTake(),false)
    online.commandGeneration++
    online.active()
    assert.ok(online.awaitingCommand)
    const seq=online.seq
    online.resolveCommand(null,true)
    online.active()
    deliver()
    assert.equal(online.seq,seq)
    assert.equal(online.awaitingCommand,null)
    online.commandGeneration++
    assert.equal(online.retryCampTake(),false)
    assert.equal(wall(actors.guest),1)
    assert.equal(room.state.committed.length,1)
  }finally{for(const c of Object.values(clients))c.online.finish()}
}

function lostDedicatedPickup(world,change,retryLost=false,restart=false){
  let {clients,room,actors,take}=arena(world,null,true)
  const player=clients.guest
  const {online,game,sent}=player
  const sourceCount=()=>sent.filter(m=>m.type==='action').length
  function reconnect(override={}){
    online.ws.onclose()
    clearTimeout(online.retry)
    online.connect()
    if(restart&&online.commandGeneration===1){
      // The restarted room no longer recognises a live transport.
      online.ws.onopen()
      assert.equal(sent.at(-1).type,'resume')
      online.ws.onmessage({data:JSON.stringify({type:'error',code:'resumeExpired'})})
      clearTimeout(online.retry)
      online.connect()
    }
    const socket=online.ws
    const deliver=m=>socket.onmessage({data:JSON.stringify(m)})
    socket.onopen()
    if(restart&&online.commandGeneration===1)assert.equal(sent.at(-1).type,'join')
    const config={...room.shared.settings,generator:GENERATOR_ID}
    deliver({type:'welcome',room:room.id,role:'guest',game:config,dedicated:true,durable:true,
      generator:GENERATOR_ID,worldId:worldIdentity(config),online:3,...override})
    assert.equal(sent.at(-1).type,'load')
    deliver({type:'ready',campVersion:1})
    return deliver
  }
  try{
    const sentAtStart=sourceCount()
    assert.ok(online.command(take))
    const request=sent.at(-1)
    const first=roomCampAction(room.shared,'guest',request.data,20,2000)
    assert.equal(first.ok,true)
    assert.equal(first.decision.result.events.length,1)
    room.shared.sync()
    const receipt=first.decision.result.receipt
    const before=structuredClone(room.shared.body.roomCamp)
    assert.equal(wall(game),0)
    assert.equal(wall(actors.guest),1)

    if(restart){
      const saved=room.shared.checkpointGroup()
      const {sharedText,rows}=prepareCheckpoint(room.shared.settings,saved.personal,saved.shared)
      const personal=Object.fromEntries(Object.keys(saved.personal).map(k=>[k,JSON.parse(rows[k].text)]))
      const snapshot={shared:JSON.parse(sharedText),personal,host:structuredClone(room.state)}
      const fresh=arena(new World(world.seed,options),snapshot,true)
      for(const c of Object.values(fresh.clients))c.online.finish()
      room=fresh.room
      actors=fresh.actors
      assert.equal(wall(actors.guest),1)
      assert.deepEqual(room.shared.body.roomCamp,before)
    }
    // The original acknowledgement is deliberately never delivered.
    const deliver=reconnect(change)
    if(change){
      assert.equal(sourceCount(),sentAtStart+1)
      assert.equal(online.awaitingCommand,null)
      return
    }
    assert.equal(sourceCount(),sentAtStart+2)
    const request2=sent.at(-1)
    assert.ok(request2.seq>request.seq)
    assert.deepEqual(request2.data,{...request.data,campReplay:true})
    if(retryLost){
      reconnect()
      assert.equal(sourceCount(),sentAtStart+2)
      assert.equal(online.awaitingCommand,null)
      assert.deepEqual(room.shared.body.roomCamp,before)
      return
    }
    const retry=roomCampAction(room.shared,'guest',request2.data,26,2600)
    assert.equal(retry.ok,true)
    assert.deepEqual(retry.decision.result.events,[])
    assert.deepEqual(retry.decision.result.receipt,receipt)
    const data=JSON.parse(encodeFrame(actors.guest,{}).raw)
    const answer={type:'frame',tick:26,seq:0,held:0,net:{hz:30},data,actionAck:request2.seq,
      campReply:roomCampReply('guest',request2.seq,retry.decision)}
    player.read(answer)
    assert.equal(online.commandResult,null)
    assert.equal(wall(game),0)
    deliver(answer)
    assert.deepEqual(online.commandResult.receipt,receipt)
    assert.deepEqual(sent.at(-1),{type:'campAck',seq:request2.seq})
    assert.equal(wall(game),1)
    assert.equal(online.monitor.pending.size,0)
    assert.equal(stock(game),0)
    deliver(answer)
    assert.equal(sourceCount(),sentAtStart+2)
    assert.equal(wall(game),1)
    assert.deepEqual(room.shared.body.roomCamp,before)
    reconnect()
    assert.equal(sourceCount(),sentAtStart+2)
  }finally{for(const c of Object.values(clients))c.online.finish()}
}

if(!workerData?.campCheck&&!clientProcess)test('a dedicated survivor recovers a lost pickup once after a matching reconnect',()=>{
  for(const seed of ['0','00']){
    const world=new World(seed,options)
    loseBothReplies(world)
    lostDedicatedPickup(world)
    lostDedicatedPickup(world,null,false,true)
    lostDedicatedPickup(world,null,true,true)
    lostDedicatedPickup(world,{role:'guest2'},false,true)
    lostDedicatedPickup(world,null,true)
    lostDedicatedPickup(world,{role:'guest2'})
    lostDedicatedPickup(world,{invites:['other room']})
  }
})

// Open a fresh world from the seed in each process. The host owns a
// separate durable room, while the client carries only its private claim.
async function privatePickup(seed,actor,file,first){
  const world=new World(seed,options)
  const start=arena(world,null,true)
  for(const client of Object.values(start.clients))client.online.finish()
  const db=new DatabaseSync(file)
  // No checkpoint, SQL read or restore method is available to the joining
  // client. The normal co-located session must start the owner first.
  const observe=()=>campJournal(db,{seed,nonce:0,mode:'explore'},start.room.state).read()
  const invites=['a'.repeat(32),'b'.repeat(32)]
  const other=guests.find(candidate=>candidate!==actor)
  const open=async codes=>{
    const scene=arena(world,null,false,codes,db,!first)
    if(!first&&actor===guests[1])scene.room.tick='9007199254740994'
    const committed=first?0:1
    assert.equal(scene.room.state.committed.length,committed)
    assert.equal(scene.room.state.worldRevision,committed)
    assert.equal(scene.room.state.target.stock,1-committed)
    assert.equal(wall(scene.actors[actor]),committed)
    assert.equal(wall(scene.actors[other]),0)
    assert.equal(stock(scene.owner),1-committed)
    scene.before=scene.room.shared.checkpointGroup()
    await Promise.all(guests.map(role=>scene.clients[role].online.waitReady()))
    return scene
  }
  const close=scene=>guests.forEach(role=>scene.clients[role].online.finish())
  async function duringSave(scene,click,turn){
    const {room,owner,actors,clients}=scene,{online,game}=clients[actor]
    assert.equal(click(),'Waiting for supplies')
    // The durable path has yielded to fingerprint and write the claim.
    // Advance the actual room before it resumes, without delaying the UI.
    const {request}=online.awaitingCommand,retained=structuredClone(request)
    assert.equal(localStorage.length,0)
    assert.equal(online.monitor.pending.size,1)
    assert.equal(room.state.worldRevision,0)
    assert.equal(stock(owner),1)
    assert.equal(wall(game),0)
    if(turn!=='ms')room.tick=typeof room.tick==='string'?String(BigInt(room.tick)+1n):room.tick+1
    if(turn!=='tick')room.gameMs+=100
    for(let n=0;online.awaitingCommand&&n<200;n++)await delay(5)
    assert.equal(online.monitor.pending.size,0)
    assert.deepEqual(request,retained)
    assert.deepEqual(online.lastCamp.input,retained.input)
    assert.equal(room.state.worldRevision,1)
    assert.equal(room.state.committed.length,1)
    const {receipt,event}=room.state.committed[0]
    assert.equal(receipt.id,retained.input.id)
    assert.equal(receipt.revision,retained.input.revision)
    assert.deepEqual([receipt.tick,receipt.gameMs],[room.tick,room.gameMs])
    assert.deepEqual([event.tick,event.gameMs],[room.tick,room.gameMs])
    assert.equal(stock(owner),0)
    assert.equal(wall(actors[actor]),1)
    assert.equal(wall(actors[other]),0)
    return receipt
  }
  if(first){
    const live=arena(world,null,false,invites)
    try{
      await Promise.all(guests.map(role=>live.clients[role].online.waitReady()))
      const {online,game,notices}=live.clients[actor]
      const data=searchCamp(live.actors[actor])
      const click=()=>pickup(game,'take:wall',online,data)
      const receipt=await duringSave(live,click,actor===guests[0]?'tick':'ms')
      assert.equal(online.commandResult.ui,'clear')
      assert.equal(online.commandResult.ok,true)
      assert.deepEqual(online.commandResult.receipt,receipt)
      assert.equal(notices.at(-1),'hostCommand')
      assert.equal(wall(game),1)
      assert.equal(stock(game),0)
      assert.equal(localStorage.length,0)
      // A later clock must never legitimise a changed amount on this ID.
      const state=live.room.state
      const send=online.prepareCampTake(menuAction('take','wall',data,2),online.lastCamp.input)
      live.room.tick++
      live.room.gameMs+=100
      send()()
      assert.equal(online.commandResult.reason,'id_conflict')
      assert.deepEqual(online.commandResult.receipt.prior,receipt)
      assert.equal(live.room.state,state)
      assert.equal(wall(game),1)
    }finally{close(live);live.room.database.close()}

    const scene=await open(invites)
    const {clients,actors,room,owner}=scene,{game,online}=clients[actor]
    assert.equal(localStorage.length,0)
    const data=searchCamp(actors[actor])
    const click=()=>pickup(game,'take:wall',online,data)
    const view=()=>structuredClone([game.bag,game.cache[source],game.actionBar])
    const initial=view()
    const settle=async()=>{
      for(let n=0;online.awaitingCommand&&n<200;n++)await delay(5)
      assert.equal(online.monitor.pending.size,0)
    }
    // A failed private write cannot leave a committed wall or a stuck pack.
    const proto=Object.getPrototypeOf(localStorage),write=proto.setItem
    try{
      proto.setItem=()=>{throw Error('No storage')}
      assert.equal(click(),'Waiting for supplies')
      await settle()
      assert.equal(online.commandResult.reason,'pickup_unavailable')
      assert.equal(stock(owner),1)
      assert.equal(room.state.committed.length,0)
      assert.equal(localStorage.length,0)
    }finally{proto.setItem=write}

    // Refuse a host write after the pack action has staged. Neither a
    // receipt nor a bag change may escape, and the next click can retry.
    const pristine=structuredClone(room.shared.checkpointGroup())
    for(const [hold,release]of [['PRAGMA query_only=ON','PRAGMA query_only=OFF'],['BEGIN','ROLLBACK']]){
      db.exec(hold)
      try{
        assert.equal(click(),'Waiting for supplies')
        await settle()
        assert.equal(online.commandResult.reason,'pickup_unavailable')
        assert.equal(room.state.worldRevision,0)
        assert.equal(localStorage.length,0)
        assert.deepEqual(room.shared.checkpointGroup(),pristine)
        assert.deepEqual(view(),initial)
      }finally{db.exec(release)}
      assert.equal(observe(),undefined)
    }

    // Lose the socket as soon as the host commits, before the reply.
    let storedAtCommit=false
    const ws=online.ws
    Object.defineProperty(ws,'readyState',{configurable:true,get(){
      if(room.state.committed.length)return 3
      if(stock(owner)===1&&localStorage.length===1)storedAtCommit=true
      return 1
    }})
    if(actor===guests[1])room.tick='9007199254740992'
    const receipt=await duringSave(scene,click,'both')
    assert.ok(storedAtCommit)
    assert.equal(online.commandResult.ui,'reset')
    const retained=JSON.parse(localStorage.getItem(localStorage.key(0))).input
    assert.deepEqual(retained,online.lastCamp.input)
    assert.equal(retained.id,receipt.id)
    assert.ok(retained.tick<receipt.tick)
    assert.equal(online.commandResult.reason,'not_connected')
    assert.equal(room.state.committed.length,1)
    assert.equal(wall(actors[actor]),1)
    assert.equal(wall(game),0)
    assert.deepEqual(view(),initial)
    assert.equal(click(),'Pickup unavailable')
    assert.deepEqual(view(),initial)
    const saved=observe()
    assert.equal(saved.host.worldRevision,1)
    assert.deepEqual(saved.host.committed,room.state.committed)
    assert.equal(saved.personal[actor].bag.wall,1)
    assert.equal(saved.shared.cache[source]?.wall,undefined)
    const bytes=JSON.stringify(saved)
    // Another process that retained revision zero cannot replace this winner.
    const stale=new DatabaseSync(file)
    try{
      const prior=campJournal(stale,{seed,nonce:0,mode:'explore'},start.room.state)
      const {before,input,authority,progress,prior:count}=JSON.parse(
        stale.prepare('SELECT record FROM camp_postings').get().record)
      assert.deepEqual(input,{...retained,tick:receipt.tick})
      assert.deepEqual([authority.tick,authority.gameMs],[receipt.tick,receipt.gameMs])
      assert.equal(prior.commit(before,input,authority,progress,count),undefined)
      assert.equal(JSON.stringify(prior.read()),bytes)
    }finally{stale.close()}
    const key=localStorage.key(0)
    for(const value of [bytes,key,localStorage.getItem(key)])for(const code of invites)
      assert.ok(!value.includes(code))
    db.close()
    Object.defineProperty(ws,'readyState',{value:3,writable:true})
    close(scene)
    assert.equal(localStorage.length,1)
    return
  }

  const retained=JSON.parse(localStorage.getItem(localStorage.key(0))).input
  // A stale disk claim must never restore the previous actor's privileges.
  const admission=structuredClone(start.room.state)
  const grant=admission.grants.find(entry=>entry.actor===actor)
  grant.eligible=false
  const rejected={...start.room,database:db,state:admission}
  assert.throws(()=>new CoopSession({camp:{room:rejected,connection:grant.connection}}),
    /Different camp admission/)
  assert.equal(rejected.shared,start.room.shared)
  assert.equal(rejected.state,admission)
  assert.equal(stock(start.owner),1)
  assert.equal(wall(start.actors[actor]),0)
  assert.equal(localStorage.length,1)
  const wrong=await open([invites[0],'c'.repeat(32)])
  assert.equal(wrong.clients[actor].online.commandResult,null)
  assert.equal(wall(wrong.clients[actor].game),0)
  assert.equal(localStorage.length,1)
  close(wrong)
  const scene=await open(invites)
  const {room,clients}=scene
  const {game,online}=clients[actor]
  const result=online.commandResult
  assert.ok(result?.ok,result?.reason)
  assert.equal(result.ui,'clear')
  assert.equal(online.monitor.pending.size,0)
  assert.equal(result.receipt.id,retained.id)
  assert.equal(result.receipt.revision,retained.revision)
  assert.ok(retained.tick<result.receipt.tick&&result.receipt.tick<room.tick)
  assert.equal(room.state.committed.length,1)
  assert.deepEqual(result.receipt,room.state.committed[0].receipt)
  assert.equal(wall(game),1)
  assert.equal(wall(clients[other].game),0)
  assert.equal(clients[other].online.commandResult,null)
  assert.deepEqual(room.state,observe().host)
  assert.deepEqual(room.shared.checkpointGroup(),scene.before)
  assert.equal(localStorage.length,0)
  const next=searchCamp(scene.actors[actor])
  assert.equal(game.cache[source].wall,undefined)
  assert.equal(game.cache[source].bedroll,1)
  const sent=clients[actor].sent.length
  pickup(game,'take:bedroll',online,next)
  assert.equal(clients[actor].sent.length,sent+1)
  const command=clients[actor].sent.at(-1)
  assert.equal(command.type,'action')
  assert.equal(command.data.cmd,'take')
  assert.equal(command.data.k,'bedroll')
  // Execute the real next order on the owner. This ordinary transfer
  // changes the durable room without advancing the camp command history.
  const guest=scene.actors[actor],prior=guest.bag.bedroll??0
  assert.ok(action(guest,command.data))
  room.shared.sync()
  assert.equal(guest.bag.bedroll,prior+1)
  assert.equal(scene.owner.cache[source].bedroll,undefined)
  assert.deepEqual(observe().host,room.state)
  const progress={...room.shared.checkpointGroup(),host:room.state}
  const bytes=await saveWorld(world,{progress})
  for(const key of invites)assert.ok(!bytes.includes(key))
  await writeFile(file+'.room',bytes,{flag:'wx'})
  close(scene)
  db.close()
}

// Neither a new process nor an equal HOST revision permits replaying the
// old room image over a later checkpoint that includes the same pickup.
async function afterBedroll(seed,actor,file){
  const {world,progress}=await restoreWorld(await readFile(file+'.room','utf8'),options)
  assert.equal(world.seed,seed)
  const db=new DatabaseSync(file)
  let scene
  try{
    scene=arena(world,progress,false,['a'.repeat(32),'b'.repeat(32)],db)
    const {room,actors,owner,clients}=scene
    await Promise.all(guests.map(role=>clients[role].online.waitReady()))
    assert.deepEqual(room.state,progress.host)
    assert.equal(room.state.committed.length,1)
    assert.equal(room.state.committed[0].receipt.actor,actor)
    assert.equal(wall(actors[actor]),1)
    assert.equal(stock(owner),0)
    assert.equal(owner.cache[source].bedroll,undefined)
    assert.equal(actors[actor].bag.bedroll,progress.personal[actor].bag.bedroll)
    const group=room.shared.checkpointGroup()
    for(const role of Object.keys(progress.personal))
      assert.deepEqual(group.personal[role].bag,progress.personal[role].bag)
    assert.deepEqual(group.shared.cache[source],progress.shared.cache[source])
    assert.equal(clients[actor].online.commandResult,null)
    assert.equal(localStorage.length,0)
    // An untouched kit paired with a spent receipt is not a later save.
    const split=structuredClone(progress)
    split.shared.cache[source].wall=1
    assert.throws(()=>arena(world,split,false,undefined,db),/Conflicting camp checkpoint/)
  }finally{
    if(scene)for(const {online} of Object.values(scene.clients))online.finish()
    db.close()
  }
}

if(!workerData?.campCheck&&!clientProcess)test('a cold co-located client restores only its own pending camp receipt',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-private-camp-'))
  try{
    for(const [seed,actor] of [['0','guest'],['00','guest2']]){
      for(const phase of ['take','resume','after']){
        const result=spawnSync(process.execPath,[
          '--experimental-webstorage','--localstorage-file='+join(dir,seed+'.db'),
          fileURLToPath(import.meta.url),'--private-camp',seed,actor,join(dir,seed+'.sqlite'),phase
        ],{encoding:'utf8',windowsHide:true})
        assert.equal(result.status,0,result.error?.message||result.stderr)
      }
    }
  }finally{await rm(dir,{recursive:true,force:true})}
})
