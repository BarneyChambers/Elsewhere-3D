import test from 'node:test'
import assert from 'node:assert/strict'
import {checkpoint,restoreCheckpoint,applyShared,validateCheckpoint} from '../src/coop-save.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {infected} from '../src/horde.js'
import {CoopWorld} from '../src/coop-world.js'
import {useDoor} from '../src/interaction.js'
import {world,flat,advance} from './fixture.mjs'

const wire=value=>JSON.parse(JSON.stringify(value))
function start(mode='survival',outfit='hiker'){
  const g=world({mode,outfit,nonce:42})
  g.readyAtSpawn()
  advance(g,.2)
  return g
}

test('each seat keeps its position and pack while a new leader inherits the same world',()=>{
  for(const mode of ['survival','explore']){
    const a=start(mode),b=start(mode,'fisherman')
    a.p=[10.5,-8];a.health=84;a.bag.water=1
    a.slot=crypto.randomUUID()
    a.prints=[{p:[10.5,-8],image:'private photo'}]
    a.fieldNotes=[{p:[0,0],kind:'Camp',text:'private note'}]
    a.space.open.add('market~3/door')
    a.clock=2330
    if(mode==='explore')a.climateControl={sky:'Mist',rate:5}
    a.cache['market~3/shelf']={}
    a.finishedShelves['market~3/shelf']=2
    a.cache.supermarket={apple:2}
    a.storedExpiry.supermarket={apple:2850}
    a.cache.orchard={}
    a.harvest.regrowth.orchard=3750
    const sent=checkpoint(a,true),{personal,shared}=wire(sent)
    assert.equal(personal.slot,undefined)
    assert.equal(personal.prints,undefined)
    assert.equal(personal.cache.supermarket,undefined)
    assert.equal(shared.bag,undefined)
    assert.equal(shared.fieldNotes,undefined)
    assert.ok(!JSON.stringify(shared).includes('private'))
    applyShared(b,shared)
    assert.deepEqual(b.p,[0,0])
    assert.equal(b.health,100)
    assert.equal(b.bag.water,2)
    assert.ok(b.space.open.has('market~3/door'))
    assert.deepEqual(b.climateControl,a.climateControl)
    assert.deepEqual(b.weatherFlow,a.weatherFlow)
    assert.equal(b.clock,2330)
    assert.deepEqual(b.cache['market~3/shelf'],{})
    assert.equal(b.finishedShelves['market~3/shelf'],2)
    assert.equal(b.storedExpiry.supermarket.apple,2850)
    assert.equal(b.harvest.regrowth.orchard,3750)
    b.cache.supermarket.apple--
    b.space.open.clear()
    b.clock+=60
    const later=wire(checkpoint(b,true))
    const saved=restoreCheckpoint(a,personal,later.shared)
    const h=world({saved})
    h.readyAtSpawn(true)
    assert.deepEqual(h.p,[10.5,-8])
    assert.equal(h.health,84)
    assert.equal(h.outfit,'hiker')
    assert.equal(h.bag.water,1)
    assert.equal(h.fieldNotes[0].text,'private note')
    assert.equal(h.cache.supermarket.apple,1)
    assert.equal(h.clock,2390)
    assert.equal(h.space.open.size,0)
    validateSurvivor(h.snapshot())
    a.cache.supermarket.apple=0
    a.bag.water=2
    assert.deepEqual(sent.shared,shared)
    assert.deepEqual(sent.personal.bag,personal.bag)
  }
})

test('personal lockers, story supplies and drops never become common stock or persist as duplicate mirrors',()=>{
  const a=start()
  const keys=['drop/93','boot/car','tour/4','crew/2','camp/1','signal/box','stall/exchange','house/interior/6','fridge','mission']
  for(const key of keys)a.cache[key]={apple:1}
  a.fridges.fridge={checked:a.clock}
  a.mission={phase:1,timer:0,y:0,tower:[5,4],cache:'mission',cachePos:[7,9]}
  a.cache['drop/party/9']={apple:1}
  a.storedExpiry['drop/party/9']={apple:800}
  a.drops.push({id:'drop/party/9',p:[0,1],y:0})
  const {personal,shared}=checkpoint(a,true)
  assert.deepEqual(shared.cache,{})
  for(const key of keys)assert.deepEqual(personal.cache[key],{apple:1})
  assert.ok(!JSON.stringify(personal).includes('drop/party/9'))
  assert.ok(a.cache['drop/party/9'])
  assert.equal(a.drops.at(-1).id,'drop/party/9')
})

test('death resets only the character and older saves cannot resurrect a killed infected',()=>{
  const a=start(),b=start()
  const z=infected('road/1',[4,1],b.seedInt)
  b.enemies=[z]
  b.horde.hurt(z,12)
  const {personal}=checkpoint(b,false)
  assert.equal(personal.injuredInfected[z.id].hp,z.hp)
  a.dead=true;a.health=0
  a.killed[z.id]=a.clock
  a.cache.market={}
  const state=checkpoint(a,true)
  assert.equal(state.personal,null)
  assert.equal(restoreCheckpoint(a,null,state.shared),null)
  const saved=restoreCheckpoint(b,personal,state.shared)
  assert.deepEqual(saved.enemies,[])
  assert.equal(saved.killed[z.id],a.clock)
  assert(!Object.hasOwn(saved.injuredInfected,z.id))
  applyShared(b,state.shared)
  assert.equal(b.enemies.length,0)
  assert(!Object.hasOwn(b.injuredInfected,z.id))
  assert.deepEqual(b.cache.market,{})
  assert.deepEqual(checkpoint(a,false),{personal:null})
})

test('handoff preserves streamed updates newer than disk and unrelated changes from the leader',()=>{
  const a=start('explore'),b=start('explore')
  a.cache.shop={water:1}
  a.cache.distant={wood:1}
  a.space.open.add('near')
  a.space.open.add('far')
  const {shared}=checkpoint(a,true)
  b.coopLive={doors:new Set(['near']),stock:new Set(['shop'])}
  b.cache.shop={}
  applyShared(b,shared)
  assert.deepEqual(b.cache.shop,{})
  assert.deepEqual(b.cache.distant,{wood:1})
  assert.deepEqual([...b.space.open],['far'])
  assert.equal(b.coopLive.stock.size,0)
  assert.equal(b.coopLive.doors.size,0)
  const next=checkpoint(b,true)
  assert.deepEqual(next.shared.cache.shop,{})
  assert.deepEqual(next.shared.open,['far'])
})

test('distant changes survive follower reload and reconcile conflicting takes on promotion',()=>{
  const t=flat()
  t.doors.push({id:'hall/door',p:[0,-2],y:0,u:[1,0],out:[0,1],w:1.4,name:'Hall'})
  t.containers.push({id:'hall/shelf',p:[1,0],y:1,kind:'crate'})
  const a=start('explore'),b=world({mode:'explore',nonce:42},t)
  b.readyAtSpawn()
  const guest=new CoopWorld(b,{host:false,send(){}})
  guest.update(.13,{p:[800,800],y:0})
  a.space.open.add('hall/door')
  b.space.open.add('hall/door')
  a.cache['hall/shelf']={water:2,soap:1}
  b.cache['hall/shelf']={water:2}
  assert.ok(useDoor(b,t.doors[0]))
  assert.equal(b.transfer(t.containers[0],'water',1),1)
  const {personal,shared:forbidden}=wire(checkpoint(b,false))
  assert.equal(forbidden,undefined)
  assert.deepEqual(personal.closed,['hall/door'])
  const {shared}=checkpoint(a,true)
  const saved=restoreCheckpoint(b,personal,shared)
  const h=world({saved})
  applyShared(h,shared,personal)
  assert.deepEqual(h.cache['hall/shelf'],{water:1})
  assert.ok(!h.space.open.has('hall/door'))
  const next=checkpoint(h,true)
  assert.deepEqual(next.shared.cache['hall/shelf'],{water:1})
  assert.deepEqual(next.shared.open,[])
  assert.deepEqual(next.personal.closed,[])
})

test('malformed saves and cross-world data fail before touching the receiving game',()=>{
  const a=start(),b=start()
  a.cache.shop={apple:1}
  const {personal,shared}=checkpoint(a,true)
  validateCheckpoint(a,null)
  validateCheckpoint(a,null,null)
  validateCheckpoint(a,personal)
  const initial=b.snapshot()
  for(const edit of [
    {version:4},{nonce:3},{mode:'explore'},{seed:'different'},{clock:-10},{weatherFlow:[0,Infinity]},
    {climateControl:{sky:'Clear',rate:1}},{open:['__proto__']},{open:['a','a']},{open:['<img>']},
    {cache:{shop:{apple:-1}}},{cache:{shop:{apple:99999999}}},{cache:{shop:{invalid:1}}},
    {cache:{'drop/party/9':{apple:1}}},{cache:{'boot/car':{apple:1}}},
    {cache:JSON.parse('{"__proto__":{}}')},{storedExpiry:{unknown:{apple:800}}},
    {regrowth:{shop:300}},{killed:{road:'yes'}},{finishedShelves:{shop:1}},{bag:{apple:2}}
  ]){
    const bad={...shared,...edit}
    assert.throws(()=>validateCheckpoint(a,null,bad))
    assert.throws(()=>applyShared(b,bad))
  }
  assert.deepEqual(b.snapshot(),initial)
  for(const edit of [{slot:crypto.randomUUID()},{bag:{apple:-1}},{nonce:0},{p:[5]},{prints:[]},
    {cache:{'drop/party/9':{}}},{closed:['prototype']},{storedExpiry:{'drop/party/9':{}}}]){
    assert.throws(()=>validateCheckpoint(a,{...personal,...edit},shared))
    assert.throws(()=>restoreCheckpoint(a,{...personal,...edit},shared))
  }
})

test('the paper left in a private book exchange stays with its owner through host migration',()=>{
  const a=start(),id='corner/0/exchange'
  const f={id,kind:'crate',storage:true,stall:'books',p:[0,1],capacity:6}
  a.bag={}
  a.reveal(f)
  assert.equal(a.transfer(f,'libraryCard',1),1)
  const {personal,shared}=wire(checkpoint(a,true))
  assert.deepEqual(personal.exchangePapers[id],['letter'])
  assert.ok(!Object.hasOwn(shared.cache,id)&&!Object.hasOwn(shared,'exchangePapers'))
  const g=world({saved:restoreCheckpoint(a,personal,shared)})
  assert.equal(g.transfer(f,'letter',1),1)
  assert.deepEqual(g.exchangePapers,{})
  assert.deepEqual(g.finds.map(n=>n.item),['libraryCard','letter'])
  for(const [key,papers] of [[id,['letter','letter']],[id,['diary']],[id,['comet']],['other/shelf',['letter']]]){
    const invalid=wire(personal)
    invalid.exchangePapers={[key]:papers}
    assert.throws(()=>validateSurvivor(invalid),/exchange papers/)
  }
})
