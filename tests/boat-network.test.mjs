import test from 'node:test'
import assert from 'node:assert/strict'
import {makeFrame,encodeFrame,applyFrame} from '../src/server-frame.js'
import {action} from '../src/server-actions.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {packPeer,unpackPeer} from '../src/peer-wire.js'
import {pose,PeerMotion} from '../src/peer-motion.js'
import {CoopSession} from '../src/coop-session.js'
import {generateDNA} from '../src/wardrobe/dna.js'
import {exportRun} from '../src/saves.js'
import {readWorldSave} from '../Elsewhere/src/saves.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {makeBoat} from '../src/boats/motion.js'
import {boatChannel,readBoatChannel} from '../src/boats/channel.js'
import {add,dist,middle,normal,tileAt} from '../src/geo.js'
import {advance,aimAt,input} from './fixture.mjs'
import {crew,id,player,board,key,tile} from './crew-fixture.mjs'

const dt=1/60
const clone=x=>JSON.parse(JSON.stringify(x))
const peer=(g,role,seq)=>({...pose(g,false,true),seq,role,epoch:4,name:'Test',outfit:'hiker',passenger:null})

function connection(server){
  const client=player(),rx={ack:0},tx={}
  client.serverReplica=true
  const frame=()=>JSON.parse(encodeFrame(server,tx).raw)
  const receive=(f=frame())=>assert.equal(applyFrame(client,f,rx),true)
  receive()
  return {client,rx,tx,frame,receive}
}

function predict({client:g,rx},ticks,keys,seq){
  for(let i=0;i<ticks;i++){
    const k={...input,...keys}
    rx.prediction.record(g,k,dt,seq)
    g.update(dt,k)
    rx.prediction.finish()
  }
}

test('a delayed guest frame keeps the old helm offer until the pilot claim arrives',()=>{
  const {room,pilot,rider}=crew(),host=connection(pilot),guest=connection(rider)
  const g=guest.client
  function offer(){
    const b=g.boats.get(id)
    aimAt(g,b.p,b.waterY+.44)
    assert.equal(g.prompt?.item.id,id)
    return {cmd:'interact',choice:choiceIntent(g),camYaw:g.camYaw,pitch:g.pitch}
  }
  board(pilot);room.sync()
  host.receive()
  assert.equal(host.client.helmSeat,0)
  assert.ok(!g.boatOccupied(id))
  const stale=offer()
  assert.equal(action(rider,stale),false)
  assert.equal(rider.helm,null)

  guest.receive()
  assert.equal(g.driverOf(id),'host')
  const passenger=offer()
  assert.notEqual(passenger.choice,stale.choice)
  assert.equal(action(rider,passenger),true)
  assert.equal(rider.helm,pilot.helm)
  assert.equal(rider.helmSeat,1)
})

test('authoritative fleet replacements keep the camera personal and play horn acknowledgements once',()=>{
  const {room,pilot,rider,b}=crew(),host=connection(pilot),guest=connection(rider)
  const {client:g,frame,receive}=host
  const sounds=[]
  g.sound=name=>sounds.push(name)
  board(pilot);board(rider);room.sync()
  key(pilot,'KeyF');key(rider,'KeyV')
  const f=frame()
  assert.deepEqual(f.fleet[0],[id,0,false,0])
  assert.equal(f.fleet[1].length,1)
  assert.ok(!JSON.stringify(f.fleet).includes('plan'))
  receive(f);guest.receive()
  assert.equal(g.helm,g.boats.get(id))
  assert.equal(g.helmSeat,0)
  assert.equal(g.helmView,false)
  assert.equal(g.helm.plan.key,b.plan.key)
  assert.deepEqual(g.p,b.p)
  assert.equal(g.helm.lights,true)
  assert.equal(guest.client.helmSeat,1)
  assert.equal(guest.client.helmView,true)
  assert.equal(guest.client.helm.first,false)
  key(pilot,'KeyQ')
  receive()
  receive()
  assert.deepEqual(sounds,['splash','horn'])
  key(rider,'KeyE');room.sync();guest.receive()
  assert.equal(guest.client.helm,null)
  assert.equal(guest.client.helmView,undefined)
  assert.equal(guest.client.driverOf(id),'host')
  assert.ok(guest.client.space.hulls.has(id))
  key(pilot,'KeyE');room.sync()
  receive();guest.receive()
  assert.equal(g.helm,null)
  assert.ok(!guest.client.boatOccupied(id))
  assert.equal(g.space.dynamic.filter(w=>w.entity===id).length,4)
  assert.equal(frame().fleet,undefined,'unchanged parked fleet is a delta omission')
  const tx={},wire={}
  for(let i=0;i<18;i++)assert.deepEqual(clone(makeFrame(pilot,tx)),JSON.parse(encodeFrame(pilot,wire).raw))
})

test('bad motion, seat, order and berth data cannot partially apply a replacement',()=>{
  const {pilot}=crew(),{client:g,frame,rx,receive}=connection(pilot)
  board(pilot)
  const good=frame(),before=g.p.slice(),last=rx.last,old=g.boats.get(id)
  const invalid=[
    f=>f.fleet[1][0].pop(), f=>f.fleet[1].push(f.fleet[1][0]),
    f=>f.fleet[1][0][1]='missing', f=>f.fleet[1][0][2]=-1,
    f=>f.fleet[1][0][6]=Infinity, f=>f.fleet[1][0][10]=-2,
    f=>f.fleet[1][0][11]=1000, f=>f.fleet[1][0][16]=-2,
    f=>f.fleet[1][0][18]='invalid', f=>f.fleet[1][0][19]=NaN,
    f=>f.fleet[1][0][21]=1e6, f=>f.fleet[1][0][23]=null,
    f=>f.fleet[0][1]=2, f=>f.fleet[0][2]=1, f=>f.fleet[0][3]=Infinity,
    f=>f.fleet[0].push([0,0]),f=>{f.fleet[0][1]=1;f.fleet[0].push([Infinity,0])},
    f=>{f.fleet[0][1]=1;f.fleet[1][0][17]|=2},
    f=>f.fleet[2].push(id), f=>f.fleet[2].push('car'),
    f=>f.actor.helm=id, f=>f.pack={boats:[]}, f=>f.p[0]++, f=>f.actor.helmOrigin=[0,0],
    f=>f.transport={driving:'other'}, f=>f.actor.swimming=true
  ]
  for(const mutate of invalid){
    const bad=structuredClone(good)
    mutate(bad)
    assert.equal(applyFrame(g,bad,rx),false,String(mutate))
    assert.equal(rx.last,last)
    assert.deepEqual(g.p,before)
    assert.equal(g.helm,null)
    assert.equal(g.boats.get(id),old)
    assert.equal(old.modified,false)
  }
  receive(good)
  assert.equal(rx.last,good.seq)
  assert.equal(g.helm,old)
  const missing=frame()
  delete missing.fleet
  assert.equal(applyFrame(g,missing,rx),false)
})

test('a vessel abroad vacates its pier without revealing its destination and still takes priority in a crowd',()=>{
  const {room,pilot,rider,b}=crew(),observer=connection(rider)
  board(pilot);room.sync();observer.receive()
  assert.ok(observer.client.boats.has(id))
  const home=b.p.slice()
  b.p=add(home,b.u,8000)
  const away=observer.frame()
  assert.deepEqual(away.fleet,[null,[],[id]])
  observer.receive(away)
  assert.ok(observer.client.boatMoved(id))
  assert.equal(observer.client.boats.has(id),false)
  assert.ok(!observer.client.space.dynamic.some(w=>w.entity===id))
  const owner=tileAt(home)
  observer.client.unload(owner)
  observer.client.integrate(tile(...owner.split(':').map(Number)))
  assert.equal(observer.client.boats.has(id),false,'streaming cannot launch a second copy at the original berth')
  b.p=home
  for(let i=0;i<96;i++){
    const other=makeBoat({...b,id:'boat/extra/'+i,p:add(home,b.u,i+1),y:b.waterY,water:b.kind})
    other.modified=true
    pilot.boats.set(other.id,other)
  }
  const fleet=boatChannel(pilot)
  assert.equal(fleet[0][0],id)
  assert.equal(fleet[1][0][0],id)
  assert.equal(fleet[1].length,48)
  assert.ok(JSON.stringify(fleet).length<60000)
  assert.ok(readBoatChannel(pilot,{...makeFrame(pilot),fleet}))
  observer.receive()
  assert.ok(observer.client.boatOccupied(id))
  assert.equal(observer.client.boatMoved(id),false)
})

test('peer poses identify helm and passenger seats and reset interpolation across every change',()=>{
  const {room,pilot,rider}=crew(),motion=new PeerMotion(),cache={}
  const walking=peer(pilot,'host',1)
  const first=unpackPeer(packPeer(walking,cache,true),1,0)
  motion.add(first,100)
  board(pilot);board(rider);room.sync()
  key(pilot,'KeyQ')
  const aboard=peer(pilot,'host',2),row=clone(packPeer(aboard,cache,false))
  assert.ok(!aboard.kit)
  assert.equal(row.at(-1).helm,id)
  assert.deepEqual(row.at(-1),{helm:id,helmSeat:0})
  const seated=unpackPeer(row,2,100,first)
  assert.equal(seated.helmSeat,0)
  motion.add(seated,200)
  assert.equal(motion.frames.length,1)
  const sample=motion.sample(305)
  assert.equal(sample.helm,id)
  assert.equal(sample.events.filter(e=>e[2]==='horn').length,1)
  assert.equal(motion.sample(306).events.length,0)
  const passenger=peer(rider,'guest',3)
  assert.equal(passenger.helmSeat,1)
  const bad=structuredClone(row)
  bad.at(-1).helmSeat=8
  assert.equal(unpackPeer(bad,3,200,first),null)
  bad.at(-1).helmSeat=1
  bad.at(-1).seat={}
  assert.equal(unpackPeer(bad,3,200,first),null)
  motion.add({...seated,seq:3,helmSeat:1,stamp:200},300)
  assert.equal(motion.frames.length,1)
  assert.equal(motion.sample(405).helmSeat,1)
  key(rider,'KeyE');key(pilot,'KeyE')
  motion.add({...peer(pilot,'host',4),stamp:300},400)
  assert.equal(motion.frames.length,1)
  assert.equal(motion.sample(505).helm,undefined)
})

test('crew avatars follow their seat through sparse poses, room resizing and reconnects',()=>{
  const {room,pilot,rider}=crew(),link=connection(player(room,'guest2')),observer=link.client
  const session=new CoopSession({})
  const codes=[generateDNA(19),generateDNA(31)]
  const local=generateDNA(11)
  session.profile={dna:local}
  session.prepare(observer)
  assert.equal(observer.dna,local)
  session.profile={}
  session.prepare(observer)
  assert.equal(observer.dna,local)
  session.game=observer
  const latest=role=>session.remotes.get(role)?.frames.at(-1)?.data
  session.peers({peer:{...peer(pilot,'host',1),dna:codes[0]}},100)
  assert.equal(latest('host').dna,codes[0])
  board(pilot);board(rider);room.sync();link.receive()
  session.peers({peer:peer(pilot,'host',2)},200)
  assert.equal(latest('host').dna,codes[0])
  assert.equal(latest('host').helmSeat,0)
  const actors=[[pilot,'host'],[rider,'guest']],cache=[{},{}]
  function rows(tick){
    return actors.map(([g,role],i)=>clone(packPeer({...peer(g,role,tick),dna:codes[i]},cache[i],false)))
  }
  session.peers({peers:rows(3),tick:3,data:{time:.3}},300)
  const sparse=rows(4)
  assert.ok(!JSON.stringify(sparse).includes(codes[1]))
  session.peers({peers:sparse,tick:4,data:{time:.4}},400)
  for(const [index,[,role]] of actors.entries()){
    const sample=latest(role)
    assert.equal(sample.dna,codes[index])
    assert.equal(sample.helmSeat,index)
    assert.equal(sample.helm,id)
  }
  assert.equal(unpackPeer(sparse[1],5,500,latest('host')),null)
  assert.equal(unpackPeer(sparse[1],5,500,{...latest('guest'),epoch:2}),null)
  const malformed=packPeer({...peer(rider,'guest',5),dna:'truncated'},cache[1],true)
  assert.equal(unpackPeer(malformed,5,500,latest('guest')),null)
  session.peers({peer:peer(rider,'guest',5)},500)
  assert.equal(latest('guest').dna,codes[1])
  key(rider,'KeyE');room.sync();link.receive()
  session.peers({peer:peer(rider,'guest',6)},600)
  assert.equal(latest('guest').dna,codes[1])
  assert.equal(latest('guest').helm,undefined)
  session.peers({peer:{...peer(rider,'guest',7),epoch:5}},700)
  assert.equal(latest('guest').dna,undefined)
  for(const dna of ['short',null,[],codes[1]+'!']){
    session.peers({peer:{...peer(rider,'guest',8),epoch:6,dna}},800)
    assert.equal(latest('guest'),undefined)
  }
  assert.equal(observer.dna,local)
})

test('the passenger camera, peers and bystander walls share the checked hull playhead',()=>{
  const {room,pilot,rider,b}=crew(),other=player(room,'guest2')
  board(pilot);board(rider)
  advance(pilot,2,{w:true});advance(rider,2);advance(other,2);room.sync()
  const riderView=connection(rider),observer=connection(other),from=b.p.slice()
  const motion=new PeerMotion()
  motion.add(peer(pilot,'host',1),2000)
  advance(pilot,.1,{w:true,d:true});advance(rider,.1);advance(other,.1);room.sync()
  motion.add(peer(pilot,'host',2),2100)
  const sample=motion.sample(2050+motion.offset+motion.delay)
  assert.equal(motion.playhead,2050)
  for(const view of [riderView,observer]){
    view.receive()
    const {client:g,rx}=view,hull=g.boats.get(id)
    rx.fleet.follow(g,sample,motion)
    rx.fleet.align(g,[sample])
    assert.ok(dist(hull.p,middle(from,b.p))<1e-7)
    assert.deepEqual(sample.p,hull.p)
    assert.equal(sample.yaw,hull.yaw)
    if(g.helm){
      assert.equal(g.p,hull.p)
      assert.equal(g.helmSeat,1)
      predict(view,5,{w:true,a:true},4)
      assert.equal(rx.prediction.steps.length,0)
      assert.ok(dist(hull.p,middle(from,b.p))<1e-7)
    }else{
      const edge=add(hull.p,normal(hull.u),hull.plan.beam*.46)
      assert.ok(g.space.solid(edge,hull.waterY,.12,1))
    }
    rx.fleet.follow(g,sample,{playhead:2800})
    assert.ok(dist(hull.p,b.p)<1e-7)
  }
  const session=new CoopSession({})
  session.game=observer.client
  session.peers({peer:peer(pilot,'host',3)},2200)
  assert.equal(session.remotes.size,1)
  session.peers({peer:{...peer(pilot,'guest2',4),helmSeat:0}},2300)
  assert.equal(session.remotes.size,0)
  session.peers({peer:{...peer(rider,'guest',5),helmSeat:2}},2400)
  assert.equal(session.remotes.size,0)
})

test('a delayed helm correction replays only unresolved pad samples and clears them on exit',()=>{
  const {pilot,b}=crew()
  board(pilot)
  advance(pilot,2,{w:true})
  const link=connection(pilot),{client:g,receive,rx}=link
  const keys={pad:{gas:.7,steer:-.3}}
  predict(link,9,keys,3)
  const predicted=g.p.slice(),yaw=g.helm.yaw,v=g.helm.v
  advance(pilot,4*dt,keys)
  keys.pad.steer=1
  rx.ack=3;rx.held=4*dt
  g.camYaw=2.32
  receive()
  assert.ok(dist(predicted,g.p)<1e-7)
  assert.ok(Math.abs(g.helm.yaw-yaw)<1e-7)
  assert.ok(Math.abs(g.helm.v-v)<1e-7)
  assert.equal(g.camYaw,2.32)
  assert.equal(g.helm.fuel,b.fuel)
  receive()
  assert.ok(dist(predicted,g.p)<1e-7)
  assert.deepEqual(rx.prediction.authority,b.p)
  advance(pilot,2,{jump:true})
  key(pilot,'KeyE')
  receive()
  assert.equal(g.helm,null)
  assert.equal(rx.prediction.steps.length,0)
  assert.ok(dist(g.p,pilot.p)<.001)
})

test('an authoritative hull newly ahead stops replay without another impact or repair bill',()=>{
  const {pilot,b}=crew()
  board(pilot)
  advance(pilot,5,{w:true})
  const link=connection(pilot),{client:g,receive}=link,base=b.p.slice()
  predict(link,22,{w:true},5)
  assert.ok(dist(g.p,base)>1.5)
  const block=makeBoat({...b,id:'boat/blocked',p:add(base,b.u,b.plan.length+.6),y:b.waterY,water:b.kind})
  block.modified=true
  pilot.boats.set(block.id,block)
  const cues=[]
  g.sound=name=>cues.push(name)
  receive()
  assert.ok(dist(g.p,base)<.9)
  assert.equal(g.helm.hp,b.hp)
  assert.equal(g.helm.fuel,b.fuel)
  assert.ok(!cues.includes('crash'))
  assert.ok(g.boats.has(block.id))
})

test('reconciliation respects a newly visible swimmer without treating a remote passenger as an obstacle',()=>{
  const {pilot,b}=crew()
  board(pilot)
  advance(pilot,5,{w:true})
  const link=connection(pilot),{client:g,receive}=link
  const swimmer={p:add(b.p,b.u,b.plan.length*.46+1),y:b.waterY-.89}
  predict(link,24,{w:true},6)
  assert.ok(dist(g.p,b.p)>1.7)
  g.peers=[swimmer]
  receive()
  assert.ok(dist(g.p,swimmer.p)>=b.plan.length*.46+.389)
  swimmer.helm=id;swimmer.helmSeat=1
  receive()
  assert.ok(dist(g.p,b.p)>1.7)
})

test('solo exports keep only the local helm and release passengers at a bank or ladder',async()=>{
  const {room,pilot,rider,b}=crew(),observer=player(room,'guest2')
  board(pilot);board(rider)
  key(pilot,'KeyV')
  advance(pilot,7,{w:true})
  room.sync()
  assert.ok(b.v>4)
  for(const [role,server] of [['host',pilot],['guest',rider],['guest2',observer]]){
    const {client:g}=connection(server)
    const before=g.boats.get(id).v
    const state=(await readWorldSave(await exportRun(g.snapshot()))).progress
    validateSurvivor(state)
    assert.ok(!('helmSeat'in state)&&!('helmOrigin'in state)&&!('helmView'in state))
    const solo=player(null,role,state)
    if(role==='host'){
      assert.equal(solo.helm.id,id)
      assert.ok(solo.helm.v>4&&solo.helm.first)
      assert.ok(!b.first)
    }else{
      assert.equal(solo.helm,null)
      assert.equal(solo.boats.get(id).v,0)
      assert.ok(!solo.space.solid(solo.p,solo.y))
      if(role==='guest'){
        assert.ok(solo.swimming&&dist(solo.p,b.p)>1&&dist(solo.p,b.p)<3)
        for(const key of [...g.space.sectors.keys()])g.unload(key)
        const fallback=g.snapshot()
        assert.deepEqual(fallback.p,rider.helmOrigin.p)
        validateSurvivor(fallback)
      }
    }
    assert.equal(g.boats.get(id).v,before)
    assert.equal(b.v,before)
    for(const k of ['helmSeat','helmOrigin','helmView'])assert.throws(()=>validateSurvivor({...state,[k]:0}))
    const transient=structuredClone(state)
    transient.boats[0].plan={seats:[]}
    assert.throws(()=>validateSurvivor(transient))
  }
})
