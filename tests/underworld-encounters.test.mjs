import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {Batch} from '../src/mesh.js'
import {hash,bounds,rect,dist} from '../src/geo.js'
import {populateUnderground} from '../src/underworld-encounters.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {standardRules} from '../src/world-rules.js'
import {selectGun} from '../src/field-state.js'
import {infected} from '../src/horde.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {WorldEngine} from '../tools/world-engine.mjs'
import {takeNearby,withinReach} from '../src/vicinity.js'
import {items} from '../src/items.js'

function floor(y){
  const p=rect([0,0],[1,0],112,42)
  return {p,box:bounds(p),id:'landing/'+y,structure:{start:y},clearance:4}
}
function station(history='horde',capacity=4000,seed='Unit'){
  const d=flat()
  d.base=new Batch()
  d.seed=hash(seed)
  d.underground=[floor(-16),floor(-24)]
  d.loot=(id,p,y,kind,name,room,info)=>d.containers.push({id,p,y,kind,name,room,...info})
  const spots=[],types=['platform','platform','hall','train','storage','clinic','shelter','checkpoint','staff','transfer']
  for(const y of [-16,-24])for(const z of [-4,4])for(const [i,kind] of types.entries())
    spots.push({p:[12+i*3,z],y,kind})
  d.metroSites=[{station:{id:'unit/metro/stop2',history,capacity,platforms:[{},{}]},spots}]
  populateUnderground(d)
  return d
}
test('station slots reproduce the same bodies and luggage independently of surface spawns',()=>{
  const d=station(),copy=station(),small=station('disused',600)
  assert.deepEqual(d.spawns,copy.spawns)
  assert.deepEqual(d.containers,copy.containers)
  assert.notDeepEqual(station('horde',4000,'Cowbell').spawns,d.spawns)
  assert.ok(d.spawns.length>small.spawns.length*3)
  assert.ok(d.containers.length>=3&&d.base.n>0)
  assert.ok(d.spawns.some(f=>f.dormant))
  const objects=[...d.spawns,...d.containers]
  assert.equal(new Set(objects.map(f=>f.id)).size,objects.length)
  const g=world({},d)
  for(const f of objects){
    assert.ok(g.space.metro(f.p,f.y))
    assert.ok(!g.space.solid(f.p,f.y))
  }
})

test('the street does not activate buried groups, but a descent activates both decks once',()=>{
  const d=station(),g=world({},d)
  g.horde.seedArea(d)
  assert.equal(g.enemies.length,0)
  g.y=-16
  g.horde.seedArea(d)
  const count=g.enemies.length
  assert.ok(count>20)
  g.horde.seedArea(d)
  assert.equal(g.enemies.length,count)
  g.horde.hear(g.p,50)
  for(let i=0;i<20;i++){
    g.time+=1/30
    g.horde.update(1/30)
  }
  assert.deepEqual(new Set(g.enemies.map(z=>z.floorY)),new Set([-16,-24]))
  assert.ok(g.enemies.some(z=>z.speed>0))
  const z=g.enemies[0]
  g.horde.hurt(z,500)
  const fresh=station()
  const loaded=world({saved:validateSurvivor(structuredClone(g.snapshot()))},fresh)
  loaded.horde.seedArea(fresh)
  assert.ok(!loaded.enemies.some(a=>a.id===z.id&&a.hp>0))
  assert.ok(loaded.enemies.every(a=>a.metro&&a.floorY<0))
  const empty=station(),quiet=world({rules:{...standardRules,population:0}},empty)
  quiet.y=-16
  quiet.horde.seedArea(empty)
  assert.equal(quiet.enemies.length,0)
})

test('the surveyed deck admits direct shots and projectiles without striking occupants above',()=>{
  for(const id of ['courier','fw190']){
    const g=world({mode:'explore'},station())
    g.y=-16
    assert.ok(selectGun(g,id))
    g.aim={p:g.p,y:g.y+1.19,axis:[0,0,-1]}
    const front=Object.assign(infected('platform',[0,-8],7),{metro:'m',floorY:g.y,hp:1000,model:1,scale:1})
    const above=infected('street',[0,-6],7),health=above.hp
    g.enemies=[above,front]
    g.horde.shoot()
    g.effects.update(g,.35)
    assert.ok(front.hp<1000,id)
    assert.equal(above.hp,health)
    assert.equal(g.horde.noise.metro,true)
  }
})

test('exceptional reserves occur sparingly at crowded hubs and use only inventory items',()=>{
  const g=world()
  let reserves=0
  for(let i=0;i<180;i++){
    const d=station('horde',4500,'Hub'+i)
    const rare=d.containers.filter(f=>f.stock==='civilDefence')
    assert.ok(rare.length<=1)
    for(const f of rare){
      reserves++
      const bag=g.peekLoot(f)
      assert.ok(Object.keys(bag).every(id=>items[id]))
      assert.ok(bag.ammo>=16)
      assert.ok(Object.keys(bag).some(id=>items[id].slot==='gun'))
    }
    assert.ok(!station('disused',600,'Hub'+i).containers.some(f=>f.stock==='civilDefence'))
  }
  assert.ok(reserves>0&&reserves<18)
})
test('a call draws a platform pursuer around a partition, without crossing the wall or changing decks',()=>{
  const d=station()
  d.spawns=[{id:'m/1',metro:'m',p:[9,0],y:-16,dormant:true}]
  d.solids.push({a:[5,-8],b:[5,2.2],r:.08,y:-16,h:3,metro:true})
  const g=world({},d)
  g.y=-16
  g.horde.seedArea(d)
  const z=g.enemies[0]
  assert.ok(z)
  g.horde.hear(g.p,23,8)
  for(let i=0;i<195;i++){
    g.time+=1/30
    g.horde.update(1/30)
    assert.equal(z.floorY,-16)
    assert.ok(!g.space.solid(z.p,z.floorY,.28))
    if(dist(z.p,g.p)<1.7)return
  }
  assert.fail('Pursuer stuck at '+z.p)
})

test('a lower-level pursuit follows both stair flights to a survivor directly overhead',()=>{
  const d=flat()
  function deck(x,z,w,depth,start,end=start){
    const p=rect([x,z],[1,0],w,depth)
    return {id:[x,z,start].join('/'),box:bounds(p),p,clearance:3.2,
      structure:{a:[x-w/2,z],b:[x+w/2,z],start,end}}
  }
  d.underground=[
    deck(-5,0,10,5,-8),deck(3,-1,6,2,-8,-11),deck(7,0,2,4,-11),
    deck(3,1,6,2,-14,-11),deck(-5,0,10,5,-14)
  ]
  d.solids.push({a:[0,0],b:[6,0],r:.08,y:-14,h:8,metro:true})
  d.spawns.push({id:'lower',metro:'m',p:[-3,1],y:-14,dormant:true})
  const g=world({},d)
  g.p=[-3,-1];g.y=-8
  g.horde.seedArea(d)
  const z=g.enemies[0]
  g.horde.hear(g.p,40,15)
  let turned=false
  for(let i=0;i<420;i++){
    g.time+=1/30
    g.horde.update(1/30)
    if(z.p[0]>6.29)turned=true
    assert.ok(g.space.metro(z.p,z.floorY))
    if(z.floorY===g.y&&dist(z.p,g.p)<1.8)break
  }
  assert.ok(turned&&z.floorY===g.y&&dist(z.p,g.p)<1.8,'Stopped at '+z.p+' on '+z.floorY)
})

test('two dedicated seats separate street from platform, share loot and restore a buried checkpoint',async t=>{
  const config={mode:'survival',nonce:2,seed:'Unit'}
  const terrain={async ask(op,{point,i,j}){
    if(op==='start')return {p:point||[0,0],yaw:0,centre:[0,0],town:'Field',seed:config.seed}
    return !i&&!j?station():flat(i,j)
  }}
  function open(shared){
    const state=new SharedState(config,shared)
    const engine=new WorldEngine(config,{terrain,bind:(role,g)=>state.bind(role,g)})
    t.after(()=>engine.close())
    return {state,engine}
  }
  const {state,engine}=open()
  const a=await engine.add('host',{outfit:'hiker'}),b=await engine.add('guest',{outfit:'fisherman'})
  const f=a.space.get(a.p).containers[0]
  a.p=[0,0];a.y=f.y-.14
  b.p=f.p.slice()
  assert.equal(withinReach(b,f),false)
  const seats=new Map([['host',{input:{}}],['guest',{input:{}}]])
  for(let i=0;i<3;i++)engine.step(1/30,seats)
  const active=a.enemies.filter(z=>z.metro)
  assert.ok(active.length>10)
  assert.ok(active.every(z=>z.targetSeat==='host'))
  a.p=f.p.slice()
  b.y=a.y
  assert.ok(withinReach(b,f))
  const bag=a.peekLoot(f)
  assert.ok(Object.keys(bag).every(id=>items[id]))
  const id=Object.keys(bag).find(id=>bag[id]===1)
  assert.ok(id)
  assert.equal(takeNearby(a,f.id,id),1)
  assert.equal(takeNearby(b,f.id,id),0)
  const {personal,shared}=JSON.parse(JSON.stringify(state.checkpoint('host')))
  const saved=restoreState(config,personal,shared)
  const restored=await open(shared).engine.add('host',{outfit:'hiker'},saved)
  assert.equal(restored.y,a.y)
  assert.deepEqual(restored.p,a.p)
  assert.equal(takeNearby(restored,f.id,id),0)
  assert.ok(restored.enemies.some(z=>z.metro&&z.floorY===a.y))
})
