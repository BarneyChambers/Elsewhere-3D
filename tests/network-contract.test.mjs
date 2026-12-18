import test from 'node:test'
import assert from 'node:assert/strict'
import {sectorIndex,sectorId,worldIdentity} from '../Elsewhere/src/world-contract.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {tile,tileKey} from '../src/geo.js'
import {infected} from '../src/horde.js'
import {encodeHorde,decodeHorde,advanceCrowd} from '../src/horde-wire.js'
import {pose,PeerMotion} from '../src/peer-motion.js'
import {packPeer,unpackPeer} from '../src/peer-wire.js'
import {makeFrame,encodeFrame} from '../src/server-frame.js'
import {Grid} from '../tools/population-grid.mjs'
import {world} from './fixture.mjs'

test('atlas and simulation use the same key at negative, fractional and distant boundaries',()=>{
  assert.equal(tile,sectorIndex)
  assert.equal(tileKey,sectorId)
  assert.ok(worldIdentity({mode:'explore',nonce:0,seed:'Unit'}).includes(GENERATOR_ID))
  const index=new Grid()
  for(const n of [0,2**32,-(2**32)]){
    const p=[n*32+.125,-64]
    index.add(p,n)
    const seen=[]
    index.near(p,4,v=>seen.push(v))
    assert.deepEqual(seen,[n])
  }
})

test('shared profiles and events survive compact multi-seat updates without leaking bearer credentials',()=>{
  const g=world({mode:'explore'})
  const cache={},motion=new PeerMotion()
  for(let i=1;i<=3;i++){
    const v={...pose(g,false,true),role:'guest42',epoch:'one',name:'N',outfit:'hiker',token:'private',
      events:[[1,100,'jump']],reach:['latch',[1,2,3],.7,1,true]}
    const row=JSON.parse(JSON.stringify(packPeer(v,cache,i===1)))
    assert.ok(!JSON.stringify(row).includes('private'))
    const decoded=unpackPeer(row,i,i*100,motion.frames.at(-1)?.data)
    assert.equal(decoded.role,v.role)
    assert.equal(decoded.name,'N')
    assert.deepEqual(decoded.reach,v.reach)
    motion.add(decoded,i*100)
  }
  assert.deepEqual(motion.sample(320).events,[[1,100,'jump']])
  assert.deepEqual(motion.sample(340).events,[])
})

test('wire frames match replacement channels across full baselines, receipts and escaped text',()=>{
  const g=world({mode:'explore'}),copy={},wire={}
  g.readyAtSpawn()
  const id='street/"灯☃😀\\\n'
  const car={id,p:[1,0],y:0,u:[1,0],yaw:0,v:2,runs:{secret:'old trials'}}
  g.vehicles[id]=car
  g.enemies=[infected(id,[3,0],42,true)]
  g.traffic.people.set(id,{id,walk:true,p:[4,0],y:1,yaw:1,v:1,travel:0,seed:1})
  for(let seq=1;seq<=34;seq++){
    const batch={dense:true,drivers:new Map([[id,'guest2']])}
    g.time+=.1
    car.p[0]+=.1
    g.traffic.people.get(id).travel+=.1
    if(seq===2)g.message(id)
    if(seq===5)g.effects.flying.push({p:[1,2],v:[3,4],y:1,rise:0,age:0,shot:97})
    if(seq===7){
      g.notes=[id.repeat(5000)]
      for(const context of [copy,wire])context.shots.results.push({remaining:2,event:{serial:7,reason:'actor'}})
    }
    if(seq===14)g.notes=[id]
    if(seq===21)g.enemies[0].hp=0
    const expected=JSON.parse(JSON.stringify(makeFrame(g,copy,{...batch})))
    const actual=encodeFrame(g,wire,batch)
    assert.equal(actual.seq,seq)
    assert.deepEqual(JSON.parse(actual.raw),expected)
    assert(!actual.raw.includes('old trials'))
    if(seq===5)assert.equal(expected.effects[0].shot,97)
    if(seq===7)assert.equal(expected.notes,undefined)
    if(seq===15)assert.deepEqual(expected.notes,[id])
  }
})

test('a thousand nearby identities stream incrementally, including last-row death and removal',()=>{
  const g=world({mode:'explore'}),client=world({mode:'explore'}),tx={},rx={}
  const x=2**38,z=-(2**38)
  g.p=[x,z]
  client.serverReplica=true
  g.enemies=Array.from({length:1000},(_,i)=>{
    const a=infected('street/'+i,[x+i%32+.123,z+Math.floor(i/32)],g.seedInt)
    a.targetSeat='guest199';a.floorY=64.135
    return a
  })
  function send(seq){
    const f={seq,p:g.p,y:64,time:seq/10}
    encodeHorde(g,f,tx)
    const d=f.hordeDelta
    assert.ok(d.rows.length<=8192&&d.enter.length<=96)
    decodeHorde(client,JSON.parse(JSON.stringify(f)),rx)
    advanceCrowd(client,rx,performance.now()+200)
  }
  for(let seq=1;seq<=12;seq++)send(seq)
  assert.equal(client.enemies.length,1000)
  const last=g.enemies.at(-1),a=client.enemies.find(v=>v.id===last.id)
  assert.equal(a.targetSeat,'guest199')
  assert.ok(Math.abs(a.p[0]-last.p[0])<.006)
  assert.ok(Math.abs(a.floorY-last.floorY)<.006)
  last.hp=0;last.deadTime=1.3
  send(13)
  assert.equal(a.hp,0)
  last.p=[x+106,z]
  send(14)
  assert.equal(client.enemies.includes(a),false)
  last.id='fresh'
  last.p=[x+10,z];last.hp=60;last.deadTime=undefined
  send(15)
  assert.equal(client.enemies.find(v=>v.id==='fresh').hp,60)
  assert.equal(client.enemies.length,1000)
})
