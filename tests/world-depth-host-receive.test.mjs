import test from 'node:test'
import assert from 'node:assert/strict'
import {MessageChannel,receiveMessageOnPort} from 'node:worker_threads'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {applyCommand} from '../src/world-depth/host/contract.js'
import {receiveApplyCommand} from '../src/world-depth/host/client/receive.js'
import examples from '../src/world-depth/host/examples.json' with {type:'json'}
import identities from '../Elsewhere/src/world-depth/id/examples.json' with {type:'json'}
import {gameFormat} from '../src/saves.js'
import {Game} from '../src/game.js'
import {flat} from './fixture.mjs'
import {packAction,action} from '../src/server-actions.js'
import {makeFrame,applyFrame,encodeFrame,refreshAfterAction} from '../src/server-frame.js'

const copy=x=>JSON.parse(JSON.stringify(x))
const release={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID}

// Bind both K02 roles to real generated sites in this build. The pack still
// uses the game fixture's ordinary camp-kit drop and the real frame owner.
function freshRequest(world,archived,identity){
  const seed=world.seed
  const key=JSON.stringify([world.generatorId,seed,'world',1])
  assert.equal(world.generatorId,GENERATOR_ID)
  assert.equal(archived.seed,seed)
  assert.equal(identity.context.plan.seed,seed)
  assert.equal(archived.state.worldRevision,0)
  assert.equal(archived.state.committed.length,0)
  const {state,input,context,alternate}=copy(archived)
  state.world=key
  const fixture=identity.context.plan.bindings
  const [alias,primary,secondary]=fixture
  assert.equal(alias.aliasOf,primary.role)
  assert.equal(alias.role,state.target.role)
  assert.equal(secondary.role,state.otherTargets[0].role)
  const cells=seed==='0'?[[4,8],[2,8]]:[[-28,2],[-26,0]]
  const points=cells.map(([x,z],i)=>{
    const tile=world.chunk(x,z,19)
    const station='p0/0/0/metro/suspended/stop/'+i
    const site=tile.features.find(f=>f.id===station&&f.transit?.kind==='station')
    assert.ok(site)
    const at=[site.p[0][0],site.transit.platform,site.p[0][1]]
    assert.ok(at.every(Number.isFinite))
    return {siteId:site.id,at}
  })
  const bind=(row,site)=>({...row,...site,id:JSON.stringify([key,'entity',row.role,row.slot])})
  const bindings=[copy(alias),bind(primary,points[0]),bind(secondary,points[1])]
  const plan={version:1,key,seed,bindings}
  const pair={game:release.game,atlas:release.atlas,pin:release.pin,generator:world.generatorId}
  const idState={...copy(identity.state),planKey:key}
  for(const [command,target,physical] of [
    [{input,context},state.target,bindings[1]],
    [alternate,state.otherTargets[0],bindings[2]]
  ]){
    assert.equal(command.input.target,target.id)
    assert.equal(command.context.binding.role,target.role)
    const query={...identity.input,role:target.role,entity:physical.id,planKey:key,slot:physical.slot,level:physical.level}
    const resolved=resolveRole(idState,query,{plan,pair,lookup})
    assert.ok(resolved.ok)
    assert.equal(resolved.next,idState)
    assert.deepEqual(resolved.events,[])
    const {schema,role,entity,siteId,planKey,at}=resolved.receipt
    assert.deepEqual(at,physical.at)
    assert.equal(planKey,key)
    assert.equal(role,target.role)
    assert.equal(siteId,physical.siteId)
    assert.equal(entity,physical.id)
    command.context.binding={schema,planKey,role,entity,siteId}
    command.context.generator=world.generatorId
    command.input.world=key
    command.input.target=target.id=entity
    target.siteId=siteId
  }
  return {state,input,context,alternate,points}
}

function gameAtCamp(seed){
  const game=new Game({seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},{testKit:true,mode:'explore'})
  game.integrate(flat())
  game.readyAtSpawn()
  const source=game.drops.find(item=>item.id==='drop/camp-kit')
  assert(source)
  game.p=source.p.slice()
  game.reveal(source)
  return game
}

function reply(state,input,authority,session){
  return {version:1,id:input.id,session,result:applyCommand(state,input,authority)}
}

// A local port actually clones the payload and can lose an unconsumed reply
// at disconnect. No external host or WebSocket is used by this regression.
function transfer(packet,drop=false){
  const {port1,port2}=new MessageChannel()
  try{
    port1.postMessage(packet)
    if(drop)return
    const delivered=receiveMessageOnPort(port2).message
    assert.notEqual(delivered,packet)
    assert.equal(receiveMessageOnPort(port2),undefined)
    return delivered
  }finally{
    port1.close()
    port2.close()
  }
}

function refusal(before,wire,client,reason,field,ui){
  const snapshot=copy(before)
  const denied=receiveApplyCommand(before,wire,client)
  assert.equal(denied.ok,false)
  assert.equal(denied.reason,reason)
  assert.equal(denied.receipt.field,field)
  assert.equal(denied.next,before)
  assert.deepEqual(denied.events,[])
  assert.equal(denied.ui,ui)
  assert.deepEqual(before,snapshot)
  return denied.receipt
}

// A different guest raced a submitted take while this client still showed
// the unclaimed pack. The trusted save arrives separately from the refusal.
async function staleConsumer(world,state,input,authority,session,winning,checkpoint) {
  const rival=state.grants.find(grant=>grant.actor!==input.actor)
  const pending={generation:session.generation,connection:rival.connection,invite:session.invite}
  const command={...input,id:'competing-1',actor:rival.actor,payload:{...input.payload,payer:rival.payer}}
  const delayed={...authority,actor:rival.actor,payer:rival.payer,connection:rival.connection,tick:35,gameMs:3500}
  const retained=await saveWorld(world,{progress:{host:state,pending,command}})
  const early=await restoreWorld(retained)
  const stale=early.progress.host
  const host=(await restoreWorld(checkpoint)).progress.host
  const trusted=(await restoreWorld(checkpoint)).progress.host
  assert.equal(stale.worldRevision,0)
  assert.equal(stale.target.holder,null)
  assert.equal(stale.target.stock,1)
  assert.deepEqual(stale.committed,[])
  assert.notEqual(host,trusted)
  assert.equal(host.worldRevision,1)
  assert.equal(host.committed.length,1)
  const denied=reply(host,command,delayed,pending)
  assert.equal(denied.result.next,host)
  assert.equal(denied.result.reason,'stale_revision')
  assert.deepEqual(denied.result.events,[])
  const packet=transfer(denied)
  const request={input:early.progress.command,session:pending,pending:early.progress.pending,authority:delayed}
  // Without authenticated catch-up data the new owner must stay invisible.
  const missing=refusal(stale,packet,request,'result_conflict','packet.result','keep')
  assert.equal(missing.recovery,'resync_host')
  const reader={...request,checkpoint:trusted}
  const saved=JSON.stringify([stale,packet,reader])
  for(const damage of [
    row=>row.receipt.resync.holder=rival.actor,
    row=>row.next.grants[0].capacity++,
    row=>row.next.committed[0].event.detail.count++,
    row=>row.next.target.stock++,
    row=>row.next.target.role='other'
  ]){
    const wrong=copy(packet)
    damage(wrong.result)
    refusal(stale,wrong,reader,'result_conflict','packet.result','keep')
  }
  for(const damage of [
    data=>data.epoch++,
    data=>data.world='foreign',
    data=>data.committed[0].receipt.tick++,
    data=>data.grants[0].capacity++,
    data=>{delete data.committed[0]},
    data=>Object.defineProperty(data.committed[0],'extra',{value:1}),
    data=>Object.defineProperty(data.committed[0].receipt,'cargo',{get(){return assert.fail('checkpoint getter read')}})
  ]){
    const broken=copy(trusted)
    damage(broken)
    refusal(stale,packet,{...reader,checkpoint:broken},'checkpoint_conflict','context.checkpoint','keep')
  }
  refusal(stale,{...packet,version:2},reader,'unsupported_version','packet.version','keep')
  const nextSession={...pending,generation:pending.generation+1}
  refusal(stale,packet,{...reader,session:nextSession},'session_changed','context.pending','reset')
  refusal(stale,packet,{...reader,session:nextSession,pending:nextSession},'session_conflict','packet.session','keep')
  assert.deepEqual(reader.pending,pending)
  assert.deepEqual(reader.input,command)
  assert.equal(JSON.stringify([stale,packet,reader]),saved)
  const result=receiveApplyCommand(stale,packet,reader)
  assert.deepEqual(result,{...denied.result,ui:'clear'})
  assert.equal(result.next,trusted)
  assert.notEqual(result.next,packet.result.next)
  assert.deepEqual(result.next,winning.next)
  assert.deepEqual(result.receipt,{field:'input.revision',recovery:'resync_target',
    resync:{world:host.world,target:input.target,revision:1,remaining:0,holder:input.actor}})
  assert.deepEqual(result.next.committed,[{receipt:winning.receipt,event:winning.events[0]}])
  assert.deepEqual(result.next.grants,host.grants)
  assert.deepEqual(result.events,[])
  assert.equal(JSON.stringify([stale,packet,reader]),saved)
  assert.equal(await saveWorld(early.world,early),retained)
  assert.equal(await saveWorld(world,{progress:{host:result.next}}),checkpoint)
  const repeat=receiveApplyCommand(result.next,transfer(denied),request)
  assert.equal(repeat.next,result.next)
  assert.deepEqual(repeat,result)
  const same=receiveApplyCommand(result.next,transfer(denied),{...request,checkpoint:copy(host)})
  assert.equal(same.next,result.next)
  assert.deepEqual(same,result)
  const read={...command,id:'read-after-sync',kind:'pack.inspect',revision:result.receipt.resync.revision,tick:delayed.tick}
  const checked=receiveApplyCommand(result.next,transfer(reply(host,read,delayed,pending)),{...request,input:read})
  assert.equal(checked.next,result.next)
  assert.equal(checked.ok,true)
  assert.equal(checked.receipt.remaining,0)
  assert.deepEqual(checked.events,[])

  // The winning client can also have lost its acknowledgement. It opens
  // the same independent save and recovers tick 20, without a second take.
  const retry={...input,tick:26}
  const now={...authority,tick:26,gameMs:2600}
  const delayedWin=transfer(reply(host,retry,now,session))
  const recovered=receiveApplyCommand(stale,delayedWin,{input:retry,authority:now,session,pending:session,checkpoint:trusted})
  assert.equal(recovered.ok,true)
  assert.equal(recovered.next,trusted)
  assert.equal(recovered.ui,'clear')
  assert.deepEqual(recovered.receipt,winning.receipt)
  assert.equal(recovered.receipt.tick,20)
  assert.deepEqual(recovered.events,[])
  assert.deepEqual(recovered.next,winning.next)
  assert.equal(await saveWorld(world,{progress:{host}}),checkpoint)
  assert.deepEqual(command,early.progress.command)
  return result
}

for(const archived of examples.cases){
  const {seed}=archived
  test('A-HOST.B01 pending session survives lost acknowledgement and fresh invite on '+seed,async t=>{
    const world=new World(seed,{cacheScale:.05})
    const identity=identities.records.find(row=>row.context.plan.seed===seed)
    const {state,input,context:authority,alternate}=freshRequest(world,archived,identity)
    assert.notEqual(state.world,archived.state.world)
    const initial=copy(state)
    const session={generation:1,invite:'room-a',connection:authority.connection}
    const client={session,pending:copy(session),input,authority}
    const proposal=reply(state,input,authority,session)
    assert.equal(proposal.result.ok,true)
    const packet=transfer(proposal)
    const consumer=receiveApplyCommand(state,packet,client)
    assert.deepEqual(consumer,{...proposal.result,ui:'clear'})
    assert.notEqual(consumer.next,packet.result.next)
    assert.deepEqual(state,initial)
    assert.equal(consumer.next.worldRevision,1)
    assert.equal(consumer.events.length,1)
    assert.equal(consumer.receipt.tick,20)

    refusal(state,{...packet,version:2},client,'unsupported_version','packet.version','keep')
    const wrong=copy(packet)
    wrong.result.next.schema=2
    refusal(state,wrong,client,'unsupported_version','packet.result.next.schema','keep')
    for(const corrupt of [
      p=>p.result.receipt.role='a-different-role',
      p=>p.result.next.world=archived.state.world,
      p=>p.result.events[0].detail.count++,
      p=>p.result.next.committed[0].receipt.gameMs++,
      p=>{ delete p.result.events[0] },
      p=>Object.defineProperty(p.result.receipt,'extra',{value:1}),
      p=>Object.defineProperty(p.result.events,0,{get(){return assert.fail('wire getter read')}})
    ]){
      const changed=copy(packet)
      corrupt(changed)
      refusal(state,changed,client,'result_conflict','packet.result','keep')
    }
    const kit=gameAtCamp(seed)
    const peers=[gameAtCamp(seed),gameAtCamp(seed)]
    const tx={},cursors=[{},{}]
    const first=copy(makeFrame(kit,tx))
    const view=g=>({stock:g.cache['drop/camp-kit']?.wall??0,wall:g.bag.wall??0})
    for(const [n,game]of peers.entries()){
      assert(applyFrame(game,copy(first),cursors[n]))
      assert.deepEqual(view(game),{stock:1,wall:0})
    }

    // Persist the accepted command before exposing its event. Lose the
    // acknowledgement, then reopen using the genuine world decoder.
    const checkpoint=await saveWorld(world,{progress:{host:consumer.next}})
    assert.equal(transfer(proposal,true),undefined)
    const {source,cargo,count}=consumer.events[0].detail
    const take=packAction('take',cargo,{id:source},false,count)
    assert.equal(action(kit,take),true)
    refreshAfterAction(tx,take)
    const published=JSON.parse(encodeFrame(kit,tx).raw)
    assert.equal(applyFrame(peers[0],copy(published),cursors[0]),true)
    assert.deepEqual(view(peers[0]),{stock:0,wall:1})
    assert.deepEqual(view(peers[1]),{stock:1,wall:0})

    await t.test('a lost acknowledgement followed by changed cargo preserves the first receipt on '+seed,async()=>{
      const local=await saveWorld(world,{progress:{host:state}})
      const before=(await restoreWorld(local)).progress.host
      const trusted=(await restoreWorld(checkpoint)).progress.host
      const remote=(await restoreWorld(checkpoint)).progress.host
      assert.equal(before.worldRevision,0)
      assert.equal(trusted.worldRevision,1)
      assert.notEqual(trusted,remote)
      const command={...input,tick:26,payload:{...input.payload,cargo:'rag'}}
      const current={...authority,tick:26,gameMs:2600}
      const changed=transfer(reply(remote,command,current,session))
      const request={...client,input:command,authority:current,checkpoint:trusted}
      assert.equal(changed.result.reason,'id_conflict')
      assert.deepEqual(changed.result.receipt.prior,consumer.receipt)
      assert.deepEqual(changed.result.events,[])
      const retained=copy({before,request,changed})
      const result=receiveApplyCommand(before,changed,request)
      assert.equal(result.reason,'id_conflict')
      assert.equal(result.ok,false)
      assert.equal(result.ui,'clear')
      assert.equal(result.next,trusted)
      assert.notEqual(result.next,changed.result.next)
      assert.deepEqual(result.receipt.prior,consumer.receipt)
      assert.notEqual(result.receipt.prior,changed.result.receipt.prior)
      assert.equal(result.next.committed.length,1)
      assert.equal(result.next.target.stock,0)
      assert.deepEqual(result.events,[])
      const duplicate=receiveApplyCommand(result.next,changed,request)
      assert.equal(duplicate.reason,'id_conflict')
      assert.deepEqual(duplicate.events,[])
      assert.equal(duplicate.next,trusted)
      for(const corrupt of [
        r=>r.receipt.prior.cargo='rag',
        r=>r.next.target.stock++,
        r=>r.next.committed[0].receipt.tick++,
        r=>r.events.push(consumer.events[0]),
        r=>{delete r.receipt.prior}
      ]){
        const tampered=copy(changed)
        corrupt(tampered.result)
        refusal(before,tampered,request,'result_conflict','packet.result','keep')
      }
      const bad=copy(trusted)
      bad.committed[0].receipt.cargo='rag'
      refusal(before,changed,{...request,checkpoint:bad},'checkpoint_conflict','context.checkpoint','keep')
      assert.deepEqual({before,request,changed},retained)
      assert.deepEqual(view(kit),{stock:0,wall:1})
      assert.deepEqual(view(peers[1]),{stock:1,wall:0})
    })

    await t.test('losing guest at revision zero reopens the independently saved host on '+seed,async()=>{
      const corrected=await staleConsumer(world,state,input,authority,session,consumer,checkpoint)
      assert.deepEqual(corrected.events,[])
      assert.equal(corrected.ui,'clear')
      assert.equal(corrected.next.target.stock,view(peers[0]).stock)
      assert.deepEqual(view(peers[1]),{stock:1,wall:0})
      assert.deepEqual(view(kit),{stock:0,wall:1})
    })

    const disconnected={...client,session:null,authority:null}
    const dropped=refusal(state,packet,disconnected,'not_connected','context.session','reset')
    assert.equal(dropped.recovery,'rejoin')
    const invited={...session,invite:'room-b'}
    refusal(state,packet,{...client,session:invited},'session_changed','context.pending','reset')
    refusal(state,packet,{...client,session:invited,pending:invited},'session_conflict','packet.session','keep')
    const returned={...session,generation:3}
    refusal(state,packet,{...client,session:returned,pending:returned},'session_conflict','packet.session','keep')
    const opened=await restoreWorld(checkpoint)
    assert.equal(opened.world.generatorId,GENERATOR_ID)
    assert.equal(opened.world.seed,seed)
    const saved=opened.progress.host
    assert.deepEqual(saved,consumer.next)
    const active={generation:4,invite:'room-b',connection:'rejoined'}
    saved.epoch++
    saved.grants[0].connection=active.connection
    const context={...authority,connection:active.connection,epoch:saved.epoch,tick:26,gameMs:2600}
    const retry={...input,tick:26}
    const again={session:active,pending:copy(active),input:retry,authority:context}
    refusal(saved,packet,again,'session_conflict','packet.session','keep')
    const ack=transfer(reply(saved,retry,context,active))
    const reopened=receiveApplyCommand(saved,ack,again)
    assert.deepEqual(reopened.receipt,consumer.receipt)
    assert.equal(reopened.next,saved)
    assert.equal(reopened.ui,'clear')
    assert.deepEqual(reopened.events,[])
    assert.equal(saved.worldRevision,1)
    assert.equal(saved.committed.length,1)
    assert.equal(applyFrame(peers[1],copy(published),cursors[1]),true)
    for(const [n,game]of peers.entries()){
      assert.deepEqual(view(game),{stock:0,wall:1})
      assert.equal(applyFrame(game,copy(first),cursors[n]),false)
      assert.equal(applyFrame(game,copy(published),cursors[n]),false)
      assert.deepEqual(view(game),view(kit))
    }

    const collision={...retry,payload:{...input.payload,cargo:'rag'}}
    const changed=transfer(reply(saved,collision,context,active))
    const conflict=refusal(saved,changed,{...again,input:collision},'id_conflict','input.id','clear')
    assert.deepEqual(conflict.prior,consumer.receipt)
    const stale={...retry,id:'new-request'}
    const other=transfer(reply(saved,stale,context,active))
    const denied=refusal(saved,other,{...again,input:stale},'stale_revision','input.revision','clear')
    assert.deepEqual(denied.resync,{world:saved.world,target:input.target,revision:1,remaining:0,holder:input.actor})
    const cross={...context,binding:alternate.context.binding}
    const switched=transfer(reply(saved,alternate.input,cross,active))
    refusal(saved,switched,{...again,input:alternate.input,authority:cross},'id_conflict','input.id','clear')

    const local={...state,mode:'solo',grants:[copy(state.grants[0])]}
    const offline={...session,invite:null}
    const auth={...authority,mode:'solo'}
    const solo=receiveApplyCommand(local,reply(local,input,auth,offline),
      {session:offline,pending:copy(offline),input,authority:auth})
    assert.deepEqual(solo.events,consumer.events)
    assert.deepEqual(solo.receipt,consumer.receipt)
    assert.equal(solo.next.worldRevision,1)
    assert.equal(solo.ui,'clear')
    assert.deepEqual(state,initial)
  })
}

// Stress only the recovery limit. Each row is an independently accepted
// take on the same host and grant. Never fabricate a history or receipt.
test('A-HOST.B01 accepts a 32-commit checkpoint, refuses 33, and restarts from an intervening save',async()=>{
  const row=examples.cases[0]
  const world=new World(row.seed,{cacheScale:.05})
  const identity=identities.records.find(c=>c.context.plan.seed===row.seed)
  const {state,input,context}=freshRequest(world,row,identity)
  const worker=state.grants.find(g=>g.actor===input.actor)
  const rival=state.grants.find(g=>g.actor!==input.actor)
  state.target.stock=33
  worker.capacity=33
  const session={connection:rival.connection,invite:'room-b',generation:2}
  const command={...input,id:'delayed-take',actor:rival.actor,payload:{...input.payload,payer:rival.payer}}
  const authority={...context,actor:rival.actor,payer:rival.payer,connection:rival.connection,tick:100,gameMs:10000}
  const request={input:command,authority,session,pending:copy(session)}
  let host=copy(state)
  const checkpoints=[]
  for(let i=0;i<33;i++){
    const tick=input.tick+i
    const take=applyCommand(host,{...input,tick,id:'take-'+i,revision:i},{...context,tick,gameMs:tick*100})
    assert.equal(take.ok,true)
    assert.equal(take.events.length,1)
    assert.equal(take.receipt.worldRevision,i+1)
    assert.equal(take.receipt.remaining,32-i)
    host=take.next
    if(i===0||i>=31)checkpoints.push(await saveWorld(world,{progress:{host}}))
  }
  const [one,thirtyTwo,thirtyThree]=await Promise.all(checkpoints.map(async text=>(await restoreWorld(text)).progress.host))
  const lost=transfer(reply(host,command,authority,session))
  const refused=refusal(state,lost,{...request,checkpoint:thirtyThree},'checkpoint_conflict','context.checkpoint','keep')
  assert.equal(refused.recovery,'resync_host')
  for(const [early,next] of [[state,thirtyTwo],[one,thirtyThree],[thirtyTwo,thirtyThree]]) {
    const untouched=JSON.stringify([early,next,request])
    const packet=transfer(reply(copy(next),command,authority,session))
    const result=receiveApplyCommand(early,packet,{...request,checkpoint:next})
    assert.equal(result.next,next)
    assert.deepEqual(result,{...packet.result,ui:'clear'})
    assert.equal(result.reason,'stale_revision')
    assert.equal(result.receipt.resync.holder,input.actor)
    assert.equal(result.receipt.resync.remaining,33-next.worldRevision)
    assert.equal(result.receipt.resync.revision,next.worldRevision)
    assert.deepEqual(result.events,[])
    assert.equal(JSON.stringify([early,next,request]),untouched)
    const replay=receiveApplyCommand(result.next,packet,request)
    assert.equal(replay.next,result.next)
    assert.deepEqual(replay,result)
  }
  const rolledBack=transfer(reply(copy(thirtyTwo),command,authority,session))
  refusal(thirtyThree,rolledBack,{...request,checkpoint:thirtyTwo},'checkpoint_conflict','context.checkpoint','keep')
  assert.equal(await saveWorld(world,{progress:{host:thirtyThree}}),checkpoints[2])
})

import {orderApplyCommand} from '../src/world-depth/host/owner/order.js'
import {presentApplyCommand} from '../src/world-depth/host/client/present.js'

test('two guests see one committed pickup across reversed arrival, a lost reply and a room restart',async()=>{
  for(const row of examples.cases){
    const world=new World(row.seed,{cacheScale:.05})
    const identity=identities.records.find(c=>c.context.plan.seed===row.seed)
    const {state,input,context}=freshRequest(world,row,identity)
    const initial=copy(state)
    const seats=state.grants.slice(0,2).map(({actor,connection,payer},i)=>{
      const session={connection,invite:'shared-camp',generation:1}
      const command={...input,id:'take-'+i,actor,payload:{...input.payload,payer}}
      return {input:command,authority:{...context,actor,connection,payer},session,pending:copy(session)}
    })
    const resolve=(order,priorities)=>orderApplyCommand(state,order.map(i=>seats[i].input),
      order.map(i=>({priority:priorities[i],context:seats[i].authority})))
    for(const [priorities,index] of [[[3,7],1],[[3,3],0]]){
      const winner=seats[index],other=seats[1-index]
      const first=resolve([0,1],priorities)
      assert.equal(first.ok,true,first.reason)
      assert.deepEqual(resolve([1,0],priorities),first)
      assert.deepEqual(resolve([1,0,index],priorities),first)
      assert.equal(first.receipt.actor,winner.input.actor)
      assert.equal(first.events.length,1)
      assert.equal(first.next.committed.length,1)
      assert.deepEqual(state,initial)
      transfer(reply(state,winner.input,winner.authority,winner.session),true)
      const saved=await saveWorld(world,{progress:{host:first.next}})
      const checkpoint=(await restoreWorld(saved)).progress.host
      const snapshot=copy(checkpoint)
      const respond=guest=>transfer(reply(checkpoint,guest.input,guest.authority,guest.session))
      const replay=respond(winner)
      assert.deepEqual(replay.result.events,[])
      assert.deepEqual(replay.result.receipt,first.receipt)
      const paid=presentApplyCommand(state,replay,{...winner,checkpoint})
      assert.equal(paid.status,'committed',paid.reason)
      assert.equal(paid.pack.remaining,0)
      assert.equal(paid.pack.available,false)
      assert.deepEqual(paid.events,[])
      assert.deepEqual(paid.receipt,first.receipt)
      const denied=presentApplyCommand(state,respond(other),{...other,checkpoint})
      assert.equal(denied.status,'refused',denied.reason)
      assert.equal(denied.reason,'stale_revision')
      assert.equal(denied.pack.available,false)
      assert.equal(denied.pack.remaining,0)
      assert.deepEqual(denied.events,[])
      const late=presentApplyCommand(state,replay,{...other,checkpoint})
      assert.equal(late.pending,true)
      assert.equal(late.pack,null)
      const offline=presentApplyCommand(state,replay,{...winner,session:null})
      assert.equal(offline.status,'disconnected')
      assert.equal(offline.pack,null)
      assert.deepEqual(checkpoint,snapshot)
      assert.deepEqual(state,initial)
    }
  }
})

import {focusApplyCommand} from '../src/world-depth/host/client/focus.js'
import {intentApplyCommand} from '../src/world-depth/host/client/intent.js'
import {SharedState,restoreState} from '../src/shared-state.js'

async function lostAcknowledgements(row){
  const {seed}=row
  const world=new World(seed,{cacheScale:.05})
  const identity=identities.records.find(c=>c.context.plan.seed===seed)
  const {state,input,context}=freshRequest(world,row,identity)
  const original=copy(state)
  const settings={seed,mode:'explore',nonce:0}
  const room=new SharedState(settings)
  const roles=['guest','guest2']
  const players=roles.map(role=>{
    const game=gameAtCamp(seed)
    room.bind(role,game)
    return game
  })
  room.sync()
  const view=games=>games.map(g=>[g.bag.wall??0,g.cache[state.target.source]?.wall??0])
  assert.deepEqual(view(players),[[0,1],[0,1]])
  const ask={type:'interact',target:input.target,revision:input.revision,cargo:input.payload.cargo,count:input.payload.count}
  const guests=roles.map((role,index)=>{
    const {actor,connection,payer}=state.grants[index]
    const authority={...context,actor,connection,payer}
    const session={generation:1,connection,invite:'shared-camp'}
    const request=intentApplyCommand(state,{...ask,id:'take-'+role},{session,authority,pending:null})
    assert.equal(request.ui,'pending',request.reason)
    assert.equal(request.next,state)
    assert.deepEqual(request.events,[])
    assert.deepEqual(request.send,request.pending.input)
    return {authority,session,request}
  })
  const [winner,other]=guests
  const send=(host,g,command)=>reply(host,transfer(command),g.authority,g.session)
  const first=send(state,winner,winner.request.send)
  const won=first.result
  assert.ok(won.ok,won.reason)
  assert.equal(won.events.length,1)
  const {source,cargo,count}=won.events[0].detail
  assert.equal(action(players[0],packAction('take',cargo,{id:source},false,count)),true)
  room.sync()
  assert.deepEqual(view(players),[[1,0],[0,0]])
  // Keep the client outbox separate from the host and both personal bags.
  const snapshot=await saveWorld(world,{progress:{host:won.next,group:room.checkpointGroup()}})
  const client=await saveWorld(world,{progress:{state,pending:guests.map(g=>g.request.pending)}})
  assert.equal(transfer(first,true),undefined)
  const denied=send(won.next,other,other.request.send)
  assert.equal(denied.result.reason,'stale_revision')
  assert.equal(transfer(denied,true),undefined)
  const {progress:{host,group}}=await restoreWorld(snapshot)
  assert.notEqual(host,won.next)
  assert.deepEqual(host,won.next)
  const resumed=new SharedState(settings,group.shared)
  const games=roles.map(role=>{
    const saved=restoreState(settings,group.personal[role],group.shared)
    const g=new Game({seed,town:'Field',p:saved.p,centre:[0,0],yaw:0},{...settings,saved})
    resumed.bind(role,g)
    g.integrate(flat())
    g.readyAtSpawn(true)
    return g
  })
  resumed.sync()
  assert.deepEqual(view(games),[[1,0],[0,0]])
  const {progress:old}=await restoreWorld(client)
  const at=(guest,tick,pending)=>({session:guest.session,authority:{...guest.authority,tick,gameMs:100*tick},pending})
  const retry={type:'retry'}
  const outbox=guests.map((guest,index)=>{
    const ctx=at(guest,26,old.pending[index])
    const {world,target,otherTargets}=old.state
    const items=[otherTargets[0].id,target.id]
    const list={world,parent:'camp',selected:target.id,items}
    const missing=focusApplyCommand(old.state,retry,ctx,{...list,items:items.slice(0,1)})
    assert.equal(missing.reason,'selection_removed')
    assert.deepEqual(missing.focus,{id:'camp',index:-1,explanation:'selection_removed',pendingId:null})
    assert.ok(missing.next===old.state&&!missing.events.length&&!missing.send&&!missing.pending)
    const again=focusApplyCommand(old.state,retry,ctx,list)
    assert.deepEqual(again.focus,{id:target.id,index:1,explanation:null,pendingId:ctx.pending.input.id})
    assert.equal(again.ui,'pending',again.reason)
    assert.equal(again.next,old.state)
    assert.deepEqual(again.events,[])
    assert.deepEqual(again.send,{...guest.request.send,tick:26})
    const replay=send(host,ctx,again.send)
    assert.equal(replay.result.next,host)
    assert.deepEqual(replay.result.events,[])
    assert.deepEqual(replay.result.receipt,index?denied.result.receipt:won.receipt)
    assert.equal(transfer(replay,true),undefined)
    return again.pending
  })
  // After the one permitted resend, reloading the old view cannot send a
  // third pickup. Only an independently restored host can resolve the wait.
  const lost=await saveWorld(world,{progress:{state:old.state,pending:outbox}})
  const {progress:local}=await restoreWorld(lost)
  const {progress:{host:trusted}}=await restoreWorld(snapshot)
  assert.notEqual(trusted,host)
  for(const [index,guest] of guests.entries()){
    const ctx=at(guest,30,local.pending[index])
    const wait=intentApplyCommand(local.state,retry,ctx)
    assert.equal(wait.ui,'keep')
    assert.equal(wait.pending,ctx.pending)
    assert.equal(wait.send,null)
    assert.equal(wait.next,local.state)
    assert.deepEqual(wait.events,[])
    const done=intentApplyCommand(trusted,retry,ctx)
    assert.equal(done.ui,'clear',done.reason)
    assert.equal(done.pending,null)
    assert.equal(done.send,null)
    assert.equal(done.next,trusted)
    assert.deepEqual(done.events,[])
    assert.equal(done.ok,index===0)
    if(index===0){
      assert.deepEqual(done.receipt,won.receipt)
      assert.equal(done.receipt.tick,context.tick)
    }else{
      assert.equal(done.reason,'stale_revision')
      assert.deepEqual(done.receipt.resync,{world:state.world,target:input.target,revision:1,
        holder:winner.authority.actor,remaining:0})
    }
    const current=at(guest,35,done.pending)
    const inspect={...ask,type:'refresh',id:'read-'+roles[index],revision:done.next.target.revision}
    const poll=intentApplyCommand(done.next,inspect,current)
    assert.equal(poll.ui,'pending',poll.reason)
    assert.equal(poll.send.kind,'pack.inspect')
    assert.equal(poll.send.id,inspect.id)
    const packet=transfer(send(host,current,poll.send))
    const read=intentApplyCommand(done.next,{type:'response',packet},{...current,pending:poll.pending})
    assert.ok(read.ok,read.reason)
    assert.equal(read.ui,'clear')
    assert.equal(read.pending,null)
    assert.equal(read.send,null)
    assert.equal(read.next,trusted)
    assert.deepEqual(read.events,[])
    assert.equal(read.receipt.remaining,0)
    assert.equal(read.receipt.version,1)
    assert.equal(read.receipt.id,inspect.id)
  }
  assert.deepEqual(view(games),[[1,0],[0,0]])
  assert.deepEqual(state,original)
  assert.deepEqual(local.state,original)
  assert.equal(host.worldRevision,1)
  assert.deepEqual(host.committed,[{receipt:won.receipt,event:won.events[0]}])
  assert.deepEqual(host.grants.map(g=>g.capacity),state.grants.map((g,i)=>g.capacity-(i===0?count:0)))
  assert.deepEqual(trusted,host)
  assert.equal(await saveWorld(world,{progress:{host,group}}),snapshot)
}

test('a restored host settles two lost pickup replies for both guests without awarding the camp wall twice',async()=>{
  for(const row of examples.cases)await lostAcknowledgements(row)
})
