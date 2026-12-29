import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {createGameServer} from '../tools/serve.mjs'
import {humanContract,readHumanWear} from '../src/dna-format.mjs'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'

const identity={build:'a'.repeat(64),protocol:2}
const hostKey='e'.repeat(64)
const owner={...identity,type:'host',name:'Ash',outfit:'hiker',hostKey}
const create={...owner,seed:'Rye',nonce:2,mode:'explore'}
const invite=room=>({...identity,type:'join',name:'Oak',outfit:'fisherman',room})

async function server(t){
  const worldDir=await mkdtemp(join(tmpdir(),'elsewhere-dedicated-'))
  let service,origin
  const connections=new Set()
  async function restart(){
    await stop()
    service=createGameServer({hostKey,worldDir,dedicated:true,serverBuild:identity.build})
    service.server.listen(0,'127.0.0.1')
    await once(service.server,'listening')
    origin='http://127.0.0.1:'+service.server.address().port
  }
  async function stop(){
    if(!service)return
    const closed=once(service.server,'close')
    for(const ws of connections)ws.terminate()
    connections.clear()
    await service.stop()
    await closed
    service=null
  }
  t.after(async()=>{
    await stop()
    await rm(worldDir,{recursive:true,force:true,maxRetries:3})
  })
  await restart()
  const open=async hello=>{
    const socket=new WebSocket(origin.replace('http','ws')+'/ws',{origin})
    connections.add(socket)
    let seq=0
    const client={state:{},out:[],frames:0}
    socket.on('message',buffer=>{
      const m=JSON.parse(buffer)
      if(m.type==='frame'){
        Object.assign(client.state,m.data)
        client.peer=m.peer
        if(m.peer?.human)client.peerCode=m.peer.human
        else if(m.peer&&client.peerCode)client.sawDelta=true
        client.campReply=m.campReply
        client.applied=m.seq
        client.net=m.net
        client.frames++
      }else client.out.push(m)
    })
    const send=m=>socket.send(JSON.stringify(m))
    async function until(condition){
      const end=Date.now()+45000
      while(!condition()){
        if(Date.now()>end||socket.readyState===3)throw Error('Server update failed: '+condition+' '+client.out.at(-1)?.message)
        await pause(25)
      }
    }
    async function next(type){
      await until(()=>client.out.some(m=>m.type===type))
      return client.out.splice(client.out.findIndex(m=>m.type===type),1)[0]
    }
    async function play(){
      send({type:'load'})
      client.campVersion=(await next('ready')).campVersion
      send({type:'active'})
      await until(()=>client.frames)
    }
    const controls=(camYaw,input={})=>{
      send({type:'controls',seq:++seq,data:{camYaw,input,paused:false,pitch:.15}})
      return seq
    }
    const act=data=>send({type:'action',seq:++seq,data})
    await once(socket,'open')
    send(hello)
    return Object.assign(client,{until,next,play,send,controls,act})
  }
  return {open,restart}
}

test('a dedicated room accepts inputs only, and requires a matching game and protocol',async t=>{
  const {open}=await server(t)
  const model=generateAppearance(879),human=encodeAppearance(model)
  model.morphs.firmness=.2
  for(const code of [{human,humanContract:'unknown'},{human:human+'?',humanContract},
    {human:encodeAppearance(model),humanContract}]){
    const c=await open({...create,...code})
    assert.match((await c.next('error')).message,/appearance/)
  }
  for(const hello of [{...create,protocol:1},{...create,build:'b'.repeat(64)}]){
    const c=await open(hello)
    assert.match((await c.next('error')).message,/Reload/)
  }
  for(const type of ['pose','world','checkpoint']){
    const c=await open(create)
    const welcome=await c.next('welcome')
    assert.ok(welcome.dedicated&&!welcome.leader)
    c.send({type,p:[1,2],shared:{},personal:{}})
    await c.next('error')
  }
})

test('two independent clients gather, build and spawn a shared car, then restore from disk guest first',{timeout:120000},async t=>{
  const {open,restart}=await server(t)
  const person=generateAppearance(879,'Office')
  person.style.stubble=.12
  const human=encodeAppearance(person)
  const a=await open({...create,humanContract}),{room}=await a.next('welcome')
  const b=await open({...invite(room),humanContract,human})
  await b.next('welcome')
  await Promise.all([a.play(),b.play()])
  await a.until(()=>a.peer&&b.peer)
  await a.until(()=>a.peerCode&&a.sawDelta)
  assert.equal(a.peerCode,human)
  assert.ok(readHumanWear(b.state.humanWear))
  const camp=a.state.drops.find(f=>f.id==='drop/camp-kit')
  assert.ok(camp)
  // A loaded worker can receive the entire walk and stop in one tick.
  // Advance from acknowledged positions, never the client's wall clock.
  const distance=()=>Math.hypot(a.state.p[0]-camp.p[0],a.state.p[1]-camp.p[1])
  const bearing=()=>Math.atan2(camp.p[0]-a.state.p[0],a.state.p[1]-camp.p[1])
  for(let i=0;i<40&&distance()>2.1;i++){
    const step=a.controls(bearing(),{w:true})
    await a.until(()=>a.applied>=step)
  }
  const stop=a.controls(bearing())
  await a.until(()=>a.applied>=stop&&a.state.speed<.2)
  assert.ok(distance()<2.75,'Camping supplies still out of reach at '+distance()+' m')
  a.act({cmd:'pack',kind:'take',source:camp.id,k:'wall'})
  await a.until(()=>a.state.pack.bag.wall===1)
  for(let i=0;i<8&&!a.state.structures.length;i++){
    a.act({cmd:'use',k:'wall',camYaw:i*.76,pitch:.15})
    await pause(180)
  }
  await b.until(()=>b.state.structures.some(s=>s.type==='wall'))
  assert.equal(a.state.pack.bag.wall,undefined)
  assert.equal(b.state.structures.length,1)
  const car=c=>c.state.transport.cars.find(v=>v.id.startsWith('explore/car/'))
  for(let i=0;i<8&&!car(a);i++){
    a.act({cmd:'spawnCar',model:5,scheme:0,camYaw:3-i*.78,pitch:.15})
    await pause(200)
  }
  await b.until(()=>car(b))
  assert.equal(car(b).id,car(a).id)
  assert.deepEqual(car(b).p,car(a).p)
  // A retransmitted prediction, even in a fresh transport envelope, must
  // neither spend a second round nor create a second observer event.
  const ammo=a.state.pack.bag.ammo
  a.act({cmd:'pack',kind:'selectGun',k:'courier'})
  // The barricade construction gesture occupies both hands for 1.07 s.
  const built=a.state.time
  await a.until(()=>a.state.pack.equip.gun==='courier'&&a.state.time>built+1.1)
  const shot={cmd:'shot',serial:1,id:'courier',view:a.state.seq,
    ray:[0,1.37,0,0,0,-1],focus:false,eye:false,camYaw:0,pitch:0}
  a.act(shot);a.act(shot)
  await a.until(()=>a.state.shots?.some(r=>r.serial===1))
  assert(!a.state.shots[0].rejected,a.state.shots[0].reason)
  assert.equal(a.state.pack.bag.ammo,ammo-1)
  const fired=()=>b.peer?.events?.filter(e=>e[2]==='shot'&&e[3]==='courier'&&e[4]===1)
  await b.until(()=>fired()?.length)
  assert.equal(fired().length,1)
  a.act({cmd:'key',k:'KeyR'})
  await b.until(()=>b.peer?.events?.some(e=>e[2]==='reload'&&e[3]==='courier'))
  await a.until(()=>a.state.pack.loaded.courier===10)
  assert.equal(a.state.pack.bag.ammo,ammo-1)
  a.send({type:'save',seq:1})
  b.send({type:'save',seq:1})
  const saves=await Promise.all([a.next('saved'),b.next('saved')])
  for(const save of saves){
    assert.equal(save.seq,1)
    assert.ok(save.revision>=1)
  }
  await b.until(()=>b.net.checkpointId&&b.net.checkpointOk)
  assert.ok(b.net.prepareMs>=0&&b.net.writeMs>=0&&b.net.checkpointMs>=0)
  assert.ok(b.net.commitMs>=b.net.checkpointMs)
  a.send({type:'save',seq:2})
  a.send({type:'leave'})
  await b.until(()=>!b.peer)
  const clock=b.state.clock
  await b.until(()=>b.state.clock>clock)
  await restart()
  const rejoined=await open({...invite(room),humanContract}),welcome=await rejoined.next('welcome')
  assert.equal(welcome.profile.human,human)
  assert.equal(welcome.personal.human,human)
  assert.ok(welcome.personal.humanState.beardGrowth>0)
  assert.ok(!('human' in welcome.shared))
  assert.ok(welcome.revision>Math.max(...saves.map(s=>s.revision)))
  assert.equal(welcome.shared.version,2)
  assert.ok(welcome.shared.vehicles[car(b).id])
  assert.equal(welcome.shared.structures[0].id,b.state.structures[0].id)
  assert.equal(welcome.personal.outfit,'fisherman')
  assert.equal(welcome.peer,null)
  await rejoined.play()
  await rejoined.until(()=>car(rejoined))
  assert.equal(car(rejoined).id,car(b).id)
  assert.equal(rejoined.state.structures.length,1)
})

test('only the collecting seat can recover its wall receipt after the SQLite room reopens',{timeout:120000},async t=>{
  const {open,restart}=await server(t)
  const host=await open({...create,seed:'00',nonce:1})
  const {room}=await host.next('welcome')
  const guest=await open(invite(room))
  await guest.next('welcome')
  await Promise.all([host.play(),guest.play()])
  assert.equal(host.campVersion,1)
  const kit=host.state.drops.find(d=>d.id==='drop/camp-kit')
  const take={cmd:'pack',kind:'take',k:'wall',source:kit.id,campTake:1}
  const distance=()=>Math.hypot(kit.p[0]-host.state.p[0],kit.p[1]-host.state.p[1])
  const bearing=()=>Math.atan2(kit.p[0]-host.state.p[0],host.state.p[1]-kit.p[1])
  for(let i=0;i<55&&distance()>2;i++){
    const seq=host.controls(bearing(),{w:true,slow:true})
    await host.until(()=>host.applied>=seq)
  }
  const stop=host.controls(bearing())
  await host.until(()=>host.applied>=stop&&host.state.speed<.2)
  assert.ok(distance()<2.75)
  host.act(take)
  await host.until(()=>host.campReply)
  const {receipt,events,ok}=host.campReply.decision.result
  assert.equal(ok,true)
  assert.equal(events.length,1)
  assert.equal(receipt.actor,'host')
  assert.equal(host.state.pack.bag.wall,1)
  assert.equal(host.net.checkpointOk,true)
  host.send({type:'campAck',seq:host.campReply.seq})
  await host.until(()=>!host.campReply)
  assert.equal(guest.campReply,undefined)
  const refuse=async c=>{
    c.act(take)
    await c.until(()=>c.campReply)
    assert.deepEqual(c.campReply,{seq:1,decision:null,reason:'stale_revision',
      resync:{world:receipt.world,target:receipt.target,revision:receipt.version,remaining:receipt.remaining}})
    assert.ok(!c.state.pack.bag.wall)
  }
  await refuse(guest)
  // No explicit save request. The pickup's own acknowledged commit must
  // include the inventory and original receipt in the same room revision.
  await restart()
  const other=await open(invite(room))
  const welcome=await other.next('welcome')
  assert.ok(!Object.hasOwn(welcome.shared,'roomCamp'))
  assert.ok(!Object.hasOwn(welcome.personal,'roomCamp'))
  await other.play()
  await refuse(other)
  const back=await open({...owner,room})
  const again=await back.next('welcome')
  assert.ok(!Object.hasOwn(again.shared,'roomCamp'))
  assert.ok(!Object.hasOwn(again.personal,'roomCamp'))
  await back.play()
  assert.equal(back.state.pack.bag.wall,1)
  assert.equal(back.campReply,undefined)
  back.act(take)
  await back.until(()=>back.campReply)
  const retried=back.campReply.decision.result
  assert.deepEqual(retried.receipt,receipt)
  assert.deepEqual(retried.events,[])
  assert.equal(back.state.pack.bag.wall,1)
})
