import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {campJournal} from '../src/world-depth/host/owner/camp-journal.js'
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
import {action,packAction} from '../src/server-actions.js'
import {worldIdentity} from '../Elsewhere/src/world-contract.js'
import {CoopSession} from '../src/coop-session.js'
import {SharedState} from '../src/shared-state.js'
import {requestCampTake} from '../src/inventory.js'
import {refreshAfterAction,encodeFrame} from '../src/server-frame.js'
import {applyCommand} from '../src/world-depth/host/contract.js'
import {bindApplyCommand} from '../src/world-depth/host/client/bind.js'
import examples from '../src/world-depth/host/examples.json' with {type:'json'}
const options={cacheScale:.06}
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}

// Keep the approved host grants and command shape, but resolve this world's
// actual camp drop. Its role and stock come from the game at spawn.
function request(game,pack,fixture){
  const {state,input,context}=structuredClone(fixture)
  const seed=game.seed,key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const role=pack.id,entity=JSON.stringify([key,'entity',role,0])
  const at=[pack.p[0],pack.y,pack.p[1]]
  const plan={key,seed,version:1,bindings:[{role,id:entity,siteId:pack.id,slot:0,level:0,at}]}
  const selection={schema:1,planKey:key,role,entity,level:0,slot:0}
  const resolved=resolveRole({planKey:key},selection,{plan,pair,lookup})
  assert.ok(resolved.ok)
  const r=resolved.receipt
  assert.deepEqual(r.at,at)
  state.world=key
  // This game has one command-backed camp pack. Its seat comes from the
  // session's ordinary role, replacing the archived transport actor name.
  state.otherTargets=[]
  state.grants.find(g=>g.connection===context.connection).actor=input.actor=context.actor='guest'
  for(const grant of state.grants)grant.roles=[r.role]
  assert.equal(state.target.source,pack.id)
  Object.assign(state.target,{id:r.entity,siteId:r.siteId,role:r.role,stock:game.cache[pack.id][input.payload.cargo]})
  Object.assign(input,{world:key,target:r.entity})
  context.generator=GENERATOR_ID
  context.binding={planKey:r.planKey,schema:r.schema,role:r.role,entity:r.entity,siteId:r.siteId}
  return {state,input,context}
}

// The socket only serialises frames in memory. The actual connection,
// disconnect, resume, receipt, pack and replica handlers all run unchanged.
function connection(game){
  const {seed,mode,nonce}=game
  const settings={seed,mode,nonce,generator:GENERATOR_ID}
  const notices=[],sent=[]
  const room='a'.repeat(32)
  const session=new CoopSession({origin:'https://example.invalid',change(){},
    hello:{type:'join',room,seed,name:'Guest',outfit:'hiker'},
    socket:()=>({readyState:1,bufferedAmount:0,send:s=>sent.push(JSON.parse(s)),close(){this.readyState=3}})})
  function open(returning=false){
    session.connect()
    const ws=session.ws
    ws.onopen()
    assert.equal(sent.at(-1).type,returning?'resume':'join')
    const read=raw=>ws.onmessage({data:JSON.stringify(raw)})
    read({type:'welcome',room,role:'guest',game:settings,durable:true,dedicated:true,
      worldId:worldIdentity(settings),generator:GENERATOR_ID,online:1})
    assert.equal(session.state,'online')
    if(!returning){
      session.prepare(game)
      session.attach(game,kind=>notices.push(kind))
      session.load()
    }
    assert.equal(sent.at(-1).type,'load')
    read({type:'ready'})
    assert.equal(sent.at(-1).type,'active')
    assert.equal(game.roadSeat,'guest')
    assert.equal(game.serverReplica,true)
    return read
  }
  return {session,open,sent,notices}
}

function packet(state,command){
  const {input,authority,pending}=command
  return {id:input.id,session:pending,version:1,result:applyCommand(state,input,authority)}
}

async function verify(fixture){
  const {seed}=fixture,world=new World(seed,options),home=world.home
  const archived=applyCommand(fixture.state,fixture.input,fixture.context)
  assert.equal(archived.ok,true)
  assert.deepEqual(archived.receipt,fixture.expected.receipt)
  assert.deepEqual(archived.events,fixture.expected.events)
  assert.notEqual(fixture.context.generator,world.generatorId)
  const land=new Land(world).generate(...home.p.map(tile),0)
  function spawn(){
    const g=new Game({seed,p:home.p,centre:home.p,town:home.name,yaw:0},{mode:'explore',testKit:false})
    g.integrate(structuredClone(land))
    g.readyAtSpawn()
    const pack=g.drops.find(d=>d.id==='drop/camp-kit')
    assert.ok(pack)
    g.p=pack.p.slice()
    g.reveal(pack)
    return g
  }
  const owner=spawn(),viewer=spawn()
  const pack=owner.drops.find(d=>d.id==='drop/camp-kit')
  const {state,input,context:authority}=request(owner,pack,fixture)
  const {session,open,notices,sent}=connection(viewer)
  try{
    const firstRead=open()
    const tx={}
    const frame=(data,seq,answer,decision=false)=>({
      type:'frame',seq:0,held:0,tick:data.seq,actionAck:seq,decisions:[[seq,decision]],
      net:{hz:30},data,...answer&&{commandReply:{seq,packet:answer}}
    })
    const data=()=>JSON.parse(encodeFrame(owner,tx).raw)
    const pending={generation:session.commandGeneration,connection:authority.connection,invite:'initial'}
    const command={input,authority,pending}
    const result=packet(state,command)
    assert.equal(result.result.ok,true)
    assert.equal(result.result.receipt.tick,20)
    const nonce=viewer.nonce
    viewer.nonce++
    assert.equal(session.retainCommand(state,command),false)
    viewer.nonce=nonce
    const seq=session.retainCommand(state,command)
    assert.equal(seq,1)
    assert.equal(session.retainCommand(state,command),false)
    const visible=session.monitor.pending.get(seq)
    assert.equal(visible.owner,true)
    assert.equal(visible.kind,'pack.take')
    assert.equal(JSON.stringify(visible).includes(pending.invite),false)
    assert.equal(JSON.stringify(visible).includes(authority.connection),false)
    visible.at-=5000
    firstRead(frame(data(),seq,null,true))
    assert.ok(session.monitor.pending.has(seq))
    assert.equal(session.monitor.rejected,0)
    assert.equal(session.monitor.lastAction,undefined)
    assert.equal(viewer.bag.wall,undefined)
    const forged=structuredClone(result)
    forged.result.receipt.count++
    firstRead(frame(data(),seq,forged))
    assert.equal(session.commandResult.reason,'result_conflict')
    assert.equal(session.commandResult.ui,'keep')
    assert.ok(session.monitor.pending.has(seq))
    assert.equal(session.monitor.rejected,0)
    assert.equal(viewer.bag.wall,undefined)

    // Persist the owner decision before moving stock. The first client
    // disconnects before seeing any frame containing the resulting transfer.
    const accepted=result.result
    assert.equal(accepted.events.length,1)
    assert.equal(accepted.next.worldRevision,1)
    const checkpoint=await saveWorld(world,{progress:{host:accepted.next}})
    const {source,cargo,count}=accepted.events[0].detail
    assert.equal(source,pack.id)
    const take=packAction('take',cargo,pack,false,count)
    assert.equal(action(owner,take),true)
    refreshAfterAction(tx,take)
    const lost=frame(data(),seq,result,true)
    session.ws.onclose()
    clearTimeout(session.retry)
    assert.equal(session.state,'retry')
    assert.equal(session.commandResult.reason,'not_connected')
    assert.equal(session.commandResult.ui,'reset')
    assert.equal(session.monitor.pending.size,0)

    const read=open(true)
    const restored=(await restoreWorld(checkpoint,options)).progress.host
    const trusted=(await restoreWorld(checkpoint,options)).progress.host
    assert.notEqual(restored,trusted)
    assert.deepEqual(restored,accepted.next)
    const retry={input:{...input,tick:26},authority:{...authority,tick:26,gameMs:2600},
      pending:{...pending,generation:session.commandGeneration,invite:'replacement'},checkpoint:trusted}
    const again=session.retainCommand(state,retry)
    assert.ok(again>seq)
    assert.equal(retry.pending.generation,pending.generation+1)
    firstRead(lost)
    assert.equal(viewer.bag.wall,undefined)
    assert.ok(session.monitor.pending.has(again))
    const replay=packet(restored,retry)
    assert.deepEqual(replay.result.events,[])
    assert.deepEqual(replay.result.receipt,accepted.receipt)
    assert.equal(replay.result.next,restored)
    const full=JSON.parse(encodeFrame(owner,{}).raw)
    read(frame(full,again,result,true))
    assert.equal(session.commandResult.reason,'session_conflict')
    assert.ok(session.monitor.pending.has(again))
    // The full game frame is authoritative for the bag, but not for this
    // pending command. The new owner reply must settle the request itself.
    assert.equal(viewer.bag.wall,1)
    read(frame(data(),again,replay))
    assert.equal(session.commandResult.ok,true)
    assert.deepEqual(session.commandResult.receipt,accepted.receipt)
    assert.equal(session.commandResult.ui,'clear')
    assert.equal(session.monitor.pending.size,0)
    assert.equal(session.monitor.lastAction.ok,true)
    assert.equal(session.monitor.rejected,0)
    assert.equal(notices.at(-1),'hostCommand')

    const stable=JSON.stringify(restored)
    function deny(command,reason,field){
      const id=session.retainCommand(restored,command)
      assert.ok(id)
      const answer=packet(restored,command)
      assert.equal(answer.result.reason,reason)
      assert.equal(answer.result.receipt.field,field)
      assert.equal(answer.result.next,restored)
      assert.deepEqual(answer.result.events,[])
      const before=session.monitor.rejected
      read(frame(data(),id,answer,true))
      assert.equal(session.monitor.rejected,before+1)
      assert.equal(session.monitor.lastAction.ok,false)
      assert.equal(session.monitor.pending.size,0)
      assert.equal(session.commandResult.reason,reason)
      assert.equal(session.commandResult.ui,'clear')
      assert.deepEqual(session.commandResult.receipt,answer.result.receipt)
      read(frame(data(),id,answer,true))
      assert.equal(session.monitor.rejected,before+1)
      return answer.result.receipt
    }
    const changed={...retry,input:{...retry.input,payload:{...input.payload,cargo:'rag'}}}
    const conflict=deny(changed,'id_conflict','input.id')
    assert.deepEqual(conflict.prior,accepted.receipt)
    const stale={...retry,input:{...retry.input,id:'after-reconnect'}}
    const refusal=deny(stale,'stale_revision','input.revision')
    assert.deepEqual(refusal.resync,{world:state.world,target:input.target,holder:input.actor,remaining:0,revision:1})

    const old=session.retainCommand(restored,retry)
    assert.ok(old)
    session.invites=['b'.repeat(32)]
    read(frame(data(),old,replay,true))
    assert.equal(session.commandResult.reason,'session_changed')
    assert.equal(session.commandResult.ui,'reset')
    assert.equal(session.monitor.pending.size,0)
    assert.equal(session.retainCommand(restored,retry),false)
    const active={...retry,pending:{...retry.pending,generation:session.commandGeneration}}
    assert.equal(session.retainCommand(restored,{...active,authority:{...active.authority,actor:'host'}}),false)
    assert.equal(session.retainCommand(restored,{...active,pending:{...active.pending,invite:''}}),false)
    const last=session.retainCommand(restored,active)
    assert.ok(last)
    viewer.roadSeat='host'
    read(frame(data(),last,packet(restored,active),true))
    assert.equal(session.commandResult.reason,'wrong_actor')
    assert.equal(session.commandResult.ui,'reset')
    assert.equal(session.monitor.pending.size,0)
    viewer.roadSeat=session.role
    assert.equal(sent.some(m=>m.type==='action'),false)

    // A retained, untyped action still uses the ordinary legacy decision.
    assert.ok(session.command(packAction('take','wall',pack,false,1)))
    assert.equal(sent.at(-1).type,'action')
    assert.equal(Object.hasOwn(sent.at(-1),'commandReply'),false)
    read(frame(data(),session.seq,null,false))
    assert.equal(session.monitor.rejected,3)
    assert.equal(session.monitor.pending.size,0)
    assert.equal(JSON.stringify(restored),stable)
    assert.equal(owner.bag.wall,1)
    assert.equal(viewer.bag.wall,1)
    assert.equal(owner.cache[pack.id].wall,undefined)
    assert.equal(restored.committed.length,1)

    const solo=spawn()
    const local={...state,mode:'solo',grants:state.grants.filter(g=>g.actor===input.actor)}
    const seat={...pending,invite:null}
    const offline={input,authority:{...authority,mode:'solo'},pending:seat,session:seat}
    const answer=packet(local,offline)
    const decision=bindApplyCommand(solo,local,answer,offline)
    assert.deepEqual(decision,{...answer.result,ui:'clear',pending:false})
    assert.equal(decision.events.length,1)
    assert.equal(bindApplyCommand(viewer,local,answer,offline).reason,'wrong_mode')
    assert.equal(solo.bag.wall,undefined)
    assert.equal(solo.cache[pack.id].wall,1)
    return {seed,at:[pack.p[0],pack.y,pack.p[1]],home:home.name,state,command,accepted,
      checked:{replay:replay.result.receipt,conflict,refusal,committed:restored.committed.length,
        inventory:viewer.bag.wall,replayEvents:replay.result.events.length,actor:viewer.roadSeat,
        generation:session.commandGeneration,solo:decision.receipt.version}}
  }finally{
    session.finish()
  }
}

for(const fixture of examples.cases){
  test('host command binding across a lost pack receipt and a changed invite on '+fixture.seed,
    ()=>verify(fixture))
}

// No hand-built reply or direct calls to the command receiver. Exercise the
// same take that the pack click and exact-quantity drag submit in game.
async function campDispatch(fixture,t){
  const {seed}=fixture,world=new World(seed,options),home=world.home
  const settings={seed,mode:'explore',nonce:0},shared=new SharedState(settings)
  const land=new Land(world).generate(...home.p.map(tile),0)
  function player(role){
    const g=new Game({seed,p:home.p,centre:home.p,town:home.name,yaw:0},{...settings,testKit:false})
    if(role)shared.bind(role,g)
    g.integrate(structuredClone(land))
    g.readyAtSpawn()
    const kit=g.drops.find(d=>d.id==='drop/camp-kit')
    assert.ok(kit)
    g.p=kit.p.slice()
    g.reveal(kit)
    return g
  }
  const host=player('host'),owner=player('guest'),viewer=player()
  const kit=owner.drops.find(d=>d.id==='drop/camp-kit')
  const {state,context}=request(owner,kit,fixture)
  const database=new DatabaseSync(':memory:')
  t.after(()=>database.close())
  const room={id:'camp',state,shared,binding:context.binding,tick:20,gameMs:2000,database}
  const camp={room,connection:context.connection}
  const changes=[]
  function join(g){
    const online=new CoopSession({camp})
    Object.assign(online,{role:'guest',state:'online',settings,dedicated:true,
      simReady:true,room:room.id,ws:{readyState:1}})
    online.prepare(g)
    online.attach(g,event=>changes.push(event))
    return online
  }
  const online=join(viewer),app={online},take=packAction('take','wall',kit)
  const clicks=[],notify=value=>clicks.push(value)
  const solo=player()
  assert.equal(requestCampTake({},take,notify),false)
  assert.equal(requestCampTake({online:new CoopSession({})},take,notify),false)
  assert.equal(requestCampTake(app,packAction('take','rag',kit),notify),false)
  assert.equal(requestCampTake(app,packAction('deposit','wall',kit),notify),false)
  assert.equal(action(solo,take),true)
  assert.equal(action(solo,take),false)
  assert.equal(solo.bag.wall,1)
  room.state={...state,grants:state.grants.map(g=>({...g,eligible:false}))}
  assert.equal(online.command(take),true)
  await Promise.resolve()
  assert.equal(online.commandResult.reason,'not_eligible')
  assert.equal(online.monitor.pending.size,0)
  assert.equal(owner.cache[kit.id].wall,1)
  assert.equal(owner.bag.wall,undefined)
  assert.equal(room.state.worldRevision,0)
  room.state=state
  const atKit=owner.p.slice()
  owner.p=[owner.p[0]+100,owner.p[1]]
  assert.equal(online.command(take),true)
  await Promise.resolve()
  assert.equal(online.commandResult.reason,'pickup_unavailable')
  assert.equal(online.monitor.pending.size,0)
  assert.equal(room.state,state)
  assert.equal(owner.bag.wall,undefined)
  assert.equal(viewer.bag.wall,undefined)
  owner.p=atKit
  const stale=join(player())
  assert.equal(requestCampTake(app,take,notify),true)
  const first=structuredClone(online.awaitingCommand.request)
  assert.equal(first.input.tick,20)
  assert.equal(first.input.actor,'guest')
  assert.equal(first.input.target,state.target.id)
  assert.deepEqual(first.input.payload,{payer:context.payer,cargo:'wall',count:1})
  assert.equal(online.command(take),false)
  assert.equal(online.monitor.pending.size,1)
  const accepted=room.state.committed[0]
  assert.equal(accepted.receipt.id,first.input.id)
  assert.equal(accepted.receipt.tick,20)
  assert.equal(room.state.worldRevision,1)
  assert.equal(owner.bag.wall,1)
  assert.equal(host.bag.wall,undefined)
  assert.equal(owner.cache[kit.id].wall,undefined)
  assert.equal(viewer.bag.wall,undefined)
  // A disconnect clears readiness before pending presentation is reset.
  online.ws=null
  online.suspend()
  assert.equal(online.monitor.pending.size,0)
  assert.equal(online.commandResult.reason,'not_connected')
  const saved=campJournal(database,settings,state).read()
  assert.equal(saved.personal.guest.bag.wall,1)
  assert.equal(saved.shared.cache[kit.id].wall,undefined)
  room.state=saved.host
  assert.deepEqual(room.state.committed[0],accepted)
  assert.equal(viewer.bag.wall,undefined)
  room.tick=26
  room.gameMs=2600
  online.commandGeneration++
  online.ws={readyState:1}
  online.attach(viewer)
  const retry=structuredClone(online.awaitingCommand.request)
  assert.deepEqual(retry.input,{...first.input,tick:26})
  await Promise.resolve()
  assert.equal(online.commandResult.ok,true)
  assert.deepEqual(online.commandResult.receipt,accepted.receipt)
  assert.equal(online.monitor.pending.size,0)
  assert.equal(viewer.bag.wall,1)
  assert.equal(viewer.cache[kit.id].wall,undefined)
  const stable=JSON.stringify(room.state)
  assert.equal(online.retryCampTake(),true)
  await Promise.resolve()
  assert.equal(online.commandResult.ok,true)
  assert.deepEqual(online.commandResult.receipt,accepted.receipt)
  assert.equal(online.retryCampTake({...take,k:'rag'}),true)
  await Promise.resolve()
  const conflict=online.commandResult
  assert.equal(conflict.reason,'id_conflict')
  assert.deepEqual(conflict.receipt.prior,accepted.receipt)
  assert.equal(online.retryCampTake(),true)
  await Promise.resolve()
  assert.deepEqual(online.commandResult.receipt,accepted.receipt)
  assert.equal(requestCampTake({online:stale},packAction('take','wall',kit,false,1),notify),true)
  await Promise.resolve()
  const refusal=stale.commandResult
  assert.equal(refusal.reason,'stale_revision')
  assert.equal(refusal.receipt.resync.revision,1)
  assert.equal(refusal.receipt.resync.remaining,0)
  assert.equal(stale.monitor.pending.size,0)
  assert.equal(JSON.stringify(room.state),stable)
  assert.equal(owner.bag.wall,1)
  assert.equal(host.bag.wall,undefined)
  assert.equal(online.retryCampTake(take),true)
  owner.roadSeat='host'
  await Promise.resolve()
  assert.equal(online.commandResult.reason,'session_changed')
  assert.equal(online.commandResult.ui,'reset')
  assert.equal(online.monitor.pending.size,0)
  assert.equal(online.command(take),false)
  owner.roadSeat='guest'
  assert.equal(online.retryCampTake(),false)
  assert.equal(online.command(take),true)
  viewer.roadSeat='host'
  await Promise.resolve()
  assert.equal(online.commandResult.reason,'wrong_actor')
  assert.equal(online.monitor.pending.size,0)
  assert.equal(online.command(take),false)
  viewer.roadSeat='guest'
  assert.equal(online.retryCampTake(),false)
  assert.equal(online.command(take),true)
  room.state={...room.state,epoch:room.state.epoch+1}
  await Promise.resolve()
  assert.equal(online.commandResult.reason,'session_changed')
  assert.equal(online.commandResult.ui,'reset')
  assert.equal(online.monitor.pending.size,0)
  assert.equal(online.retryCampTake(),false)
  assert.equal(online.command(take),false)
  assert.equal(requestCampTake(app,take,notify),true)
  assert.equal(clicks.at(-1),'Pickup unavailable')
  assert.equal(owner.bag.wall,1)
  assert.equal(room.state.worldRevision,1)
  assert.equal(changes.at(-1),'hostCommand')
  return {seed,first,retry,accepted,conflict,refusal,revision:room.state.worldRevision,
    bag:owner.bag.wall,replica:viewer.bag.wall,peer:host.bag.wall??0,pending:online.monitor.pending.size}
}

for(const fixture of examples.cases){
  test('camp inventory dispatch, rejoin and seat changes on '+fixture.seed,t=>campDispatch(fixture,t))
}
