import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {guns,rack,quickCode,switchGun} from '../src/field-kit.js'
import {reserve} from '../src/field-state.js'
import {stockFor} from '../src/local-stock.js'
import {packMass} from '../src/packing.js'
import {Effects} from '../src/effects.js'

const fresh=()=>world({mode:'horde'})
const restore=g=>world({mode:g.mode,saved:JSON.parse(JSON.stringify(g.snapshot()))})
const wall={a:[-6,-3],b:[6,-3],r:.052,y:-.3,h:4}

test('the playtest rack upgrades once, retains selections and never changes total ammo',()=>{
  const old=fresh().snapshot()
  delete old.kitRevision
  for(const id in rack){delete old.bag[id];delete old.loaded[id]}
  old.bag.ammo=29;old.loaded.warden=2
  const g=world({saved:old})
  assert.equal(g.loaded.warden,2)
  assert.equal(g.loaded.burst,13)
  assert.equal(reserve(g),0)
  assert.equal(g.bag.ammo,29)
  for(const id in rack)assert.equal(g.bag[id],rack[id])
  const normal=Object.fromEntries(Object.entries(g.bag).filter(([id])=>!rack[id]))
  assert(Math.abs(packMass(g.bag,true)-packMass(normal,false))<1e-7)
  assert(g.give('sword',-1))
  assert(g.give('grenade',-5))
  const again=restore(g)
  assert(!again.bag.sword&&!again.bag.grenade)
  assert.deepEqual(again.loaded,g.loaded)
  assert.equal(again.bag.ammo,29)
})

test('survivors without the playtest kit can recover the full kit in marked response and deep reserve cases',()=>{
  const g=restore(world({testKit:false}))
  const found={}
  for(let i=0;i<720;i++)for(const stock of ['response','vaultRescue','arsenal']){
    const f={id:'store/'+i,kind:'crate',metro:true,stock,...stock==='arsenal'&&{reserve:'military',depth:40}}
    Object.assign(found,stockFor(f,g.seedInt))
  }
  for(const id of Object.keys(rack)){
    assert(!g.bag[id],id)
    assert(found[id],id)
  }
})

test('holding the attack input spends the correct quick slot and retains a single inventory total',()=>{
  for(const id of ['burst','falcon']){
    const g=fresh(),n=g.bag.ammo
    switchGun(g,quickCode[id])
    advance(g,.78,{hit:true})
    const spent=guns[id].size-g.loaded[id]
    assert(spent>=4&&spent<=8)
    assert.equal(g.bag.ammo,n-spent)
    const a=restore(g)
    assert.equal(a.equip.gun,id)
    assert.deepEqual(a.loaded,g.loaded)
  }
})

test('sword swings have delayed contact, clear on drop and share the hands toggle',()=>{
  const g=fresh(),z=infected('front',[0,-1.58],7,true)
  const start=z.hp
  g.enemies.push(z)
  switchGun(g,'Equal')
  assert.equal(g.equip.blade,'sword')
  assert(!g.equip.gun)
  switchGun(g,'KeyX')
  assert(!g.equip.blade)
  switchGun(g,'KeyX')
  assert.equal(restore(g).equip.blade,'sword')
  advance(g,.12,{hit:true})
  assert.equal(z.hp,start)
  advance(g,.25,{hit:true})
  assert(z.hp<start)
  assert(g.attack>0&&g.give('sword',-1))
  assert(!g.attack&&!g.equip.blade&&!g.melee.active)
  switchGun(g,'Digit7')
  assert.equal(g.equip.gun,'warden')
})

test('the throw consumes nothing before release and resumes exactly once after release',()=>{
  const g=fresh()
  assert(g.effects.throw(g))
  assert(!g.effects.throw(g))
  advance(g,.17)
  assert.equal(restore(g).bag.grenade,5)
  assert.equal(g.snapshot().flying,undefined)
  advance(g,.19)
  assert.equal(g.bag.grenade,4)
  const a=restore(g)
  assert.equal(a.effects.flying.length,1)
  assert(!a.effects.toss)
  advance(g,1.8);advance(a,1.8)
  assert.equal(a.effects.blasts.length,1)
  assert.deepEqual(a.effects.blasts[0].p,g.effects.blasts[0].p)
  assert.equal(a.bag.grenade,4)
  assert.equal(a.snapshot().flying,undefined)
  assert.deepEqual(restore(a).effects.blasts,[])
  advance(a,4)
  assert(!a.effects.blasts.length)
})

test('throw collisions remain on the same side of walls and below the next floor',()=>{
  const g=world({mode:'horde'},flat(0,0,[wall]))
  g.pitch=-.72
  const s={p:[7,0],u:[0,1],v:[1,0],y:0,rise:3.18,levels:3,half:1,length:3}
  g.space.get([0,0]).rooms.push({id:'test',box:[-12,-12,12,12],p:[[-12,-12],[12,-12],[12,12],[-12,12]],y:0,stairs:s})
  assert(g.effects.throw(g))
  let peak=0,closest=0
  for(let i=0;i<128;i++){
    g.time+=1/60;g.effects.update(g,1/60)
    for(const e of g.effects.flying){
      closest=Math.min(closest,e.p[1]);peak=Math.max(peak,e.y)
      assert(e.p[1]>-3&&e.y>=0&&e.y<s.rise-.1)
    }
  }
  assert(closest<-2.7&&peak>2.7)
  assert.equal(g.effects.blasts.length,1)
})

test('an area event respects intervening walls, player vulnerability and exploration rules',()=>{
  for(const mode of ['explore','survival']){
    const g=world({mode},flat(0,0,[wall]))
    const open=infected('open',[1,-1.9],7,true),hidden=infected('inside',[0,-3.52],7,true)
    const hp=hidden.hp
    g.enemies=[open,hidden]
    g.effects.detonate(g,{p:[0,-2],y:.97,fast:true})
    assert.equal(hidden.hp,hp)
    assert(open.hp<=0)
    assert.equal(g.health===100,mode==='explore')
  }
})

test('a dense hit creates one burst and caps the active ragdolls',()=>{
  const g=fresh()
  g.enemies=Array.from({length:250},(_,i)=>infected('z'+i,[(i%9-4)*.87,-13-Math.floor(i/9)*.91],7,true))
  switchGun(g,'Minus')
  g.horde.shoot()
  assert.equal(g.effects.flying.length,1)
  assert(!g.stats.kills)
  advance(g,.44)
  assert.equal(g.effects.blasts.length,1)
  assert(g.stats.kills>20)
  const fallen=g.enemies.filter(z=>z.ragdoll)
  assert.equal(fallen.length,12)
  assert(fallen.every(z=>z.ragdoll.velocity.every(v=>v.toArray().every(Number.isFinite))))
  assert.equal(g.effects.flying.length,0)
  assert.equal(g.loaded.comet,0)
})

test('invalid or excessive flying objects cannot bypass the fixed visual budget or spend paid inventory',()=>{
  const sample={p:[0,-12],y:2.04,v:[1,0],rise:0,fast:false,age:.35}
  const g=fresh()
  assert(!new Effects([null,{}, {...sample,age:-1},{...sample,v:[Infinity,4]}]).flying.length)
  g.effects=new Effects(Array(28).fill(sample))
  assert.equal(g.effects.flying.length,6)
  switchGun(g,'Minus')
  const ammo=g.bag.ammo
  g.horde.shoot()
  assert(!g.effects.throw(g))
  assert.equal(g.bag.ammo,ammo)
  assert.equal(g.effects.flying.length,6)
})

test('bounce position is consistent from 24 to 144 frames per second',()=>{
  const landings=[24,30,60,100,144].map(rate=>{
    const g=fresh()
    assert(g.effects.throw(g))
    advance(g,2,{},rate)
    return g.effects.blasts[0].p[1]
  })
  assert(Math.max(...landings)-Math.min(...landings)<.06)
})

test('a moving object crosses a clear pane, breaks it once and keeps the wall solid to actors',()=>{
  const glazing={room:'shop',a:wall.a,u:[1,0],out:[0,-1],wall:0,y:0,rise:3.2,
    levels:[[{x:6,w:1.65,b:.8,h:1.81,slot:0}]]}
  const g=world({mode:'horde'},flat(0,0,[{...wall,glazing}]))
  switchGun(g,'Minus')
  g.horde.shoot()
  advance(g,.23)
  assert.equal(g.glassVersion,1)
  assert(g.effects.flying[0].p[1]<-7)
  assert(g.space.cast([0,0],1.5,[0,-4],1.5)<1)
  const loaded=restore(g)
  assert.equal(loaded.glassVersion,1)
  assert.equal(loaded.effects.flying.length,1)
})


