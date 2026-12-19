import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {Batch} from '../src/mesh.js'
import {hash,bounds,rect,dist} from '../src/geo.js'
import {UndergroundFlow} from '../src/underworld-navigation.js'
import {populateUnderground} from '../src/underworld-encounters.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {standardRules} from '../src/world-rules.js'
import {selectGun} from '../src/field-state.js'
import {infected,MAX_INFECTED} from '../src/horde.js'
import {listen} from '../src/infected-perception.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {WorldEngine} from '../tools/world-engine.mjs'
import {partition} from '../tools/population-grid.mjs'
import {takeNearby,withinReach} from '../src/vicinity.js'
import {items} from '../src/items.js'

function floor(y){
  const p=rect([0,0],[1,0],112,42)
  return {p,box:bounds(p),id:'landing/'+y,structure:{start:y},clearance:4}
}
function station(history='horde',capacity=4000,seed='Unit',extra=[]){
  const d=flat()
  d.base=new Batch()
  d.seed=hash(seed)
  d.underground=[floor(-16),floor(-24)]
  d.loot=(id,p,y,kind,name,room,info)=>d.containers.push({id,p,y,kind,name,room,...info})
  const spots=[],types=['platform','platform','hall','train','storage','clinic','shelter','checkpoint','staff','transfer']
  for(const y of [-16,-24])for(const z of [-4,4])for(const [i,kind] of types.entries())
    spots.push({p:[12+i*3,z],y,kind})
  d.metroSites=[{station:{id:'unit/metro/stop2',history,capacity,platforms:[{},{}]},spots:[...extra,...spots]}]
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

test('a full street crowd leaves room for a station garrison on descent',()=>{
  const d=station(),g=world({},d)
  const road=Array.from({length:MAX_INFECTED},(_,i)=>infected('road/'+i,[i%20,12],7))
  g.enemies=road.slice()
  g.y=-16
  g.horde.seedArea(d)
  const below=g.enemies.filter(z=>z.metro)
  assert.ok(below.length>=35&&below.length<=MAX_INFECTED)
  g.horde.seedArea(d)
  assert.equal(g.enemies.length,road.length+below.length)
  const resumed=world({saved:validateSurvivor(structuredClone(g.snapshot()))},station())
  assert.equal(resumed.enemies.filter(z=>z.metro).length,below.length)
  assert.equal(resumed.enemies.filter(z=>!z.metro).length,road.length)
})

function railRun(){
  // Legacy packs belong to the bay midpoint. These feet are on the far
  // side of the x=64 seam, so clearing just the tile under them is wrong.
  const p=rect([96,0],[1,0],520,12),deck={p,box:bounds(p),id:'run',
    structure:{start:-16},clearance:5,tunnel:true}
  const home=flat()
  home.underground=[deck]
  home.spawns=[{id:'run/pack1/z0',p:[65,1],y:-16,metro:'run/pack1'}]
  const g=world({},home)
  for(const i of [-1,1,2])g.integrate({...flat(i),underground:[deck]})
  g.y=-16;g.camYaw=Math.PI/2
  return g
}

test('legacy co-op snapshots restore the surveyed deck, including a guard in a later sector',()=>{
  const g=railRun()
  const make=(id,x,y,extra)=>Object.assign(infected(id,[x,1],g.seedInt),{floorY:y},extra)
  g.enemies=[make('guard',3,-16.01),make('road',3,0),make('off',5,-15.5),make('other',6,-16,{metro:false}),
    make('explicit',7,-16,{metro:'line/guard'}),make('run/pack1/z0',68,-16,{hp:35,missing:1})]
  const saved=validateSurvivor(structuredClone(g.snapshot()))
  const tile=i=>({...flat(i),underground:g.space.get([0,0]).underground})
  const back=world({saved},tile(0))
  back.readyAtSpawn(true)
  const byId=id=>back.enemies.find(z=>z.id===id)
  assert.equal(byId('guard').metro,true)
  assert.equal(byId('road').metro,undefined)
  assert.equal(byId('off').metro,undefined)
  assert.equal(byId('other').metro,false)
  assert.equal(byId('explicit').metro,'line/guard')
  const away=byId('run/pack1/z0')
  assert(!away.metro)
  back.integrate(tile(1))
  assert.equal(away.metro,true)
  assert.equal(away.hp,35)
  assert.equal(away.missing,1)
  assert.deepEqual(away.p,[68,1])
  validateSurvivor(structuredClone(back.snapshot()))
})

test('a wounded guard can return across a retained seam without appearing in sight',()=>{
  const g=railRun()
  g.horde.seedArea()
  const [first]=g.enemies
  g.horde.hurt(first,11)
  const hp=first.hp
  assert.ok(hp>0)
  const leave=()=>{
    g.p=[260,0]
    g.horde.prune()
    assert.equal(g.enemies.length,0)
  }
  leave()
  g.camYaw=-Math.PI/2
  g.p=[145,0]
  g.aim={p:g.p,y:-14.5,axis:[-1,0,0],fov:76,aspect:1.8}
  g.horde.seedArea()
  assert.equal(g.enemies.length,0,'the old position is watched')
  g.time+=1.25
  g.camYaw=Math.PI/2;g.aim.axis=[1,0,0]
  g.horde.seedArea()
  assert.equal(g.enemies.length,1)
  assert.equal(g.enemies[0].hp,hp)
  leave()
  g.p=[237,0];g.camYaw=-Math.PI/2;g.aim.p=g.p;g.aim.axis=[-1,0,0]
  g.horde.seedArea()
  g.horde.seedArea()
  assert.equal(g.enemies.length,1,'stage exactly once beyond draw distance')
  const [back]=g.enemies
  assert.equal(back.id,first.id)
  assert.equal(back.hp,hp)
  g.horde.hurt(back,500)
  leave()
  g.horde.releaseClears()
  g.p=[237,0]
  g.horde.seedArea()
  assert.equal(g.enemies.length,0,'a killed ID cannot return')
})

test('dedicated observers share a pursuer until it leaves every seat',()=>{
  const state=new SharedState({seed:'Unit',nonce:0,mode:'survival'})
  const a=railRun(),b=railRun()
  state.bind('host',a);state.bind('guest',b)
  b.p=[120,0]
  a.horde.seedArea()
  partition([a,b])
  const [first]=a.enemies
  assert.equal(b.enemies[0],first)
  first.p=[99,1]
  a.p=[-92,0]
  partition([a,b])
  assert.equal(a.enemies.length,0)
  a.horde.seedArea()
  assert.equal(a.enemies.length,0,'the other seat still owns this identity')
  b.p=a.p.slice()
  partition([a,b])
  assert.equal(b.enemies.length,0)
  a.horde.seedArea()
  b.horde.seedArea()
  assert.equal(a.enemies.length+b.enemies.length,1)
  partition([a,b])
  assert.equal(a.enemies[0].id,first.id)
  assert.equal(b.enemies[0],a.enemies[0])
})

test('clearing a platform blocks late arrivals through pruning, streaming and a saved game',()=>{
  function site(){
    const d=station()
    d.spawns=[
      {id:'down',metro:'m',p:[10,0],y:-16},
      {id:'late',metro:'m',p:[-26,0],y:-16},
      {id:'lower',metro:'m',p:[-26,0],y:-24}
    ]
    return d
  }
  const d=site(),g=world({},d)
  g.y=-16
  // Leave one place. The other residents have yet to enter the simulation.
  g.enemies=Array.from({length:MAX_INFECTED-1},(_,i)=>
    Object.assign(infected('far/'+i,[300,0],7),{metro:'m',floorY:-16}))
  g.horde.seedArea(d)
  const target=g.enemies.find(z=>z.id==='down')
  assert.ok(target)
  g.horde.hurt(target,500)
  g.time+=90
  g.horde.prune()
  g.horde.seedArea(d)
  assert.deepEqual(g.enemies.map(z=>z.id),['lower'])
  const save=validateSurvivor(structuredClone(g.snapshot()))
  const fresh=site(),loaded=world({saved:save},fresh)
  loaded.time+=7200
  loaded.horde.seedArea(fresh)
  assert.deepEqual(loaded.enemies.map(z=>z.id),['lower'])
  // Only an unencountered resident can appear after leaving the district.
  loaded.p=[250,0]
  loaded.horde.update(1/30)
  loaded.p=[0,0];loaded.y=-16
  loaded.horde.seedArea(site())
  assert.deepEqual(loaded.enemies.map(z=>z.id).sort(),['late','lower'])
  assert.equal(loaded.stats.kills,1)
})

test('a teammate keeps the cleared track safe after the shooter leaves and rejoins',()=>{
  const config={seed:'Unit',mode:'survival',nonce:0}
  const state=new SharedState(config)
  const a=world(config,station()),b=world(config,station())
  state.bind('host',a);state.bind('guest',b)
  a.y=b.y=-16
  const body={id:'track/1',p:[12,0],metro:'m',y:-16}
  const site=()=>({spawns:[body,{...body,id:'track/2',p:[22,0]}]})
  a.horde.seedArea({spawns:[body]})
  a.horde.hurt(a.enemies[0],500)
  a.p=[300,0]
  a.horde.update(1/30)
  b.horde.seedArea(site())
  assert.equal(b.enemies.length,0)
  const {personal,shared}=state.checkpoint('guest')
  const fresh=world({...config,saved:restoreState(config,personal,shared)},station())
  new SharedState(config,shared).bind('guest',fresh)
  fresh.horde.seedArea(site())
  assert.equal(fresh.enemies.length,0)
})

test('even a quiet stop has guards on each platform while busier stations draw crowds',()=>{
  for(const [history,min] of [['disused',16],['fire',28],['checkpoint',45],['camp',53]]){
    const d=station(history,600)
    assert.ok(d.spawns.length>=min,history+' has '+d.spawns.length)
    for(const y of [-16,-24])assert.ok(d.spawns.filter(s=>s.y===y).length>=min*.3)
  }
})

test('a nearby occupied platform wins the last places over a remote deck loaded first',()=>{
  const d=station()
  const other=flat(1,0)
  d.spawns=Array.from({length:260},(_,i)=>({
    id:'remote/'+i,p:[12+(i%20)*1.65,-12+Math.floor(i/20)*1.6],metro:'m',y:-24
  }))
  // A station is owned by its centre sector. Its platforms may cross into
  // the one next door, which can arrive last during a stream.
  other.spawns=[{id:'nearby',p:[8,0],metro:'m',y:-16}]
  const g=world({},d)
  g.integrate(other)
  g.y=-16
  g.horde.update(1/30)
  assert.ok(g.enemies.some(z=>z.id==='nearby'))
  assert.equal(g.enemies.length,MAX_INFECTED)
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

test('new guard, vault and throat sites leave prior IDs, stock and placement intact',()=>{
  const extra=[
    {kind:'vault',p:[-10,5],y:-16},{kind:'vault',p:[-10,2],y:-16},
    {kind:'guard',p:[-12,5],y:-16},{kind:'guard',p:[-12,2],y:-16},
    {kind:'throat',p:[-19,0],y:-16}
  ]
  for(const history of ['horde','disused','clinic']){
    const small=station(history,600),d=station(history,600,'Unit',extra)
    const original=f=>f.id.includes('/slot')
    assert.deepEqual(d.containers.filter(original),small.containers)
    assert.deepEqual(d.spawns.filter(original),small.spawns)
    const guards=d.spawns.filter(f=>f.id.includes('/guard'))
    assert.equal(guards.length,2)
    for(const point of extra.filter(s=>s.kind==='guard')){
      const local=d.spawns.filter(z=>z.y===point.y&&dist(z.p,point.p)<.3)
      assert.equal(local.length,1)
      assert.ok(local[0].dormant)
    }
    const g=world({},d)
    g.y=-16
    g.horde.seedArea(d)
    assert.ok(guards.every(f=>g.enemies.some(z=>z.id===f.id&&z.dormant)))
    const loot=d.containers.filter(f=>f.id.includes('/vault'))
    assert.equal(loot.length,2)
    for(const f of loot){
      assert.ok(!d.spawns.some(z=>dist(f.p,z.p)<1))
      const bag=g.peekLoot(f)
      assert.deepEqual(bag,g.peekLoot(f))
      assert.ok(Object.keys(bag).length<=32&&Object.keys(bag).every(id=>items[id]))
    }
    const arms=g.peekLoot(loot[0]),rescue=g.peekLoot(loot[1])
    const gun=Object.keys(arms).find(id=>id.startsWith('fw')&&items[id].slot==='gun')
    assert.ok(gun)
    assert.ok(arms.ammo>=76&&arms.grenade>=2&&arms.vest&&arms.kit)
    assert.ok(rescue.ruck&&rescue.sword&&rescue.serum>=2&&rescue.kit>=2&&rescue.cell>=2)
    g.p=loot[0].p.slice()
    assert.equal(takeNearby(g,loot[0].id,gun),1)
    assert.ok(selectGun(g,gun))
    assert.equal(g.equip.gun,gun)
    const loaded=world({saved:validateSurvivor(structuredClone(g.snapshot()))},station(history,600,'Unit',extra))
    assert.equal(loaded.peekLoot(loot[0])[gun]||0,arms[gun]-1)
    assert.deepEqual(loaded.peekLoot(loot[1]),rescue)
  }
})

test('a crowded interchange fills all decks and leaves space under the active actor cap',()=>{
  const d=station()
  const {station:s}=d.metroSites[0]
  d.spawns=[];d.containers=[]
  const spots=[]
  for(const y of [-16,-24,-32,-40]){
    for(const x of [-23,-18,-14,-8,8,14,18,23])for(const side of [-1,1])
      spots.push({p:[x,side*3.9],y,kind:Math.abs(x)===23?'throat':'platform'})
    for(const x of [-14,-10,-6,-2,2,6,10,14])spots.push({p:[x,7.7],y,kind:'train'})
  }
  d.underground.push(floor(-32),floor(-40))
  d.metroSites=[{station:{...s,platforms:[{},{},{},{}]},spots}]
  populateUnderground(d)
  const g=world({},d)
  assert.ok(d.spawns.length>=100&&d.spawns.length<MAX_INFECTED)
  assert.ok(d.containers.length>=14)
  for(const f of d.containers){
    const bag=g.peekLoot(f)
    assert.ok(Object.keys(bag).some(id=>['serum','kit','ruck','vest','book','lure'].includes(id)))
    assert.ok(Object.keys(bag).every(id=>items[id]))
  }
  for(const y of [-16,-24,-32,-40])assert.ok(d.spawns.filter(f=>f.y===y).length>=24)
  g.y=-16;g.horde.seedArea(d)
  assert.ok(g.enemies.length>=100&&g.enemies.length<=MAX_INFECTED)
})

test('tunnel bays carry separate packs and supply bags without crowding the active corridor',()=>{
  const d=station()
  d.spawns=[];d.containers=[]
  d.metroSites=Array.from({length:100},(_,i)=>({
    station:{id:'bore/bay'+i,history:'disused',capacity:12,platforms:[]},
    spots:[-1.3,1.5].map(z=>({kind:'tunnel',p:[i*95,z],y:-16}))
  }))
  populateUnderground(d)
  assert.ok(d.containers.length>30&&d.containers.length<65)
  assert.ok(d.spawns.length>185&&d.spawns.length<450)
  for(const f of d.containers)assert.ok(!d.spawns.some(z=>dist(f.p,z.p)<1))
})

test('an airborne impact belongs to the occupied underground volume, not the street overhead',()=>{
  const g=world({},station()),p=[1,0],listener={p:[3,0],metro:'station'}
  for(const floor of [-16,-24]){
    // Ground queries deliberately refuse to support a walking actor this high.
    assert.equal(g.space.metro(p,floor+2.8),undefined)
    g.horde.hear(p,64,2,false,floor+2.8)
    const event=g.horde.noise
    assert.equal(event.metro,true)
    assert.equal(event.y,floor)
    assert.equal(listen(g,listener,floor,[event]),event)
    assert.equal(listen(g,{p:listener.p},0,[event]),undefined)
  }
  g.horde.hear(p,64,2,false,0)
  assert.equal(g.horde.noise.metro,false)
  assert.equal(listen(g,listener,-16,[g.horde.noise]),undefined)
})

test('a crowded station shares one route budget across stacked decks and overlapping clues',()=>{
  const g=world({},station()),h=g.horde,goals=[[[0,0],-16],[[0,0],-24],[[10,0],-16]]
  const routed=new Set()
  for(let tick=0;tick<24;tick++){
    g.time=tick/30;h.tick++
    const before=new Map(h.stationFields?.map(f=>[f,f.front]))
    for(let i=0;i<120;i++){
      const index=i%goals.length,[p,y]=goals[index]
      if(h.stationRoute({p:[p[0]+4,p[1]]},y,p,y))routed.add(index)
    }
    // A fourth source cannot evict a route still in use this tick.
    assert.equal(h.stationRoute({p:[8,2]},-24,[13,0],-24),undefined)
    assert.equal(h.stationFields.length,3)
    const advanced=h.stationFields.reduce((n,f)=>n+f.front-(before.get(f)??0),0)
    assert.ok(advanced>0&&advanced<=192)
    assert.ok(h.stationFields.every(f=>f.front<=f.queue.length&&f.count<=16384))
  }
  assert.equal(routed.size,3)
})

test('a blocked waist ray does not reverse an actor on a surveyed link',()=>{
  const flow=new UndergroundFlow()
  const space={metro:()=>({id:'platform',y:-8,clearance:3}),solid:()=>false,cast:()=>0}
  flow.update({space,p:[0,0],y:-8})
  assert.equal(flow.toward([1.07,0],-8)[0],-1)
  assert(flow.toward([.95,.065],-8)[0]<0,'A small sideways slide on the way to the next cell still advances')
  const [x,z]=flow.toward([1.07,.13],-8)
  assert(x>0&&z<0,'A sideways approach still returns to the clear centre')
  assert.equal(flow.toward([0,.6*512],-8),undefined)
})

test('a remote tunnel waits for the other platform but keeps its place and budget',()=>{
  const flow=new UndergroundFlow()
  const space={metro:([x,z])=>Math.abs(z)<.1&&{
    id:x>1.5?'east':'platform',tunnel:x>1.5,y:-8,clearance:3
  },solid:()=>false,cast:()=>1}
  const g={space,p:[0,0],y:-8}
  flow.update(g,g.p,g.y,110)
  assert.equal(flow.front,110)
  assert.equal(flow.later.length,1)
  assert.equal(flow.toward([-36,0],-8)[0],1)
  assert.equal(flow.toward([36,0],-8),undefined)
  flow.update(g)
  assert.equal(flow.later.length,0)
  assert.equal(flow.toward([36,0],-8)[0],-1)
  // A target inside the bore gives the bore itself equal priority.
  flow.update(g,[40,0],-8,120)
  assert.equal(flow.later.length,0)
  assert.equal(flow.toward([72,0],-8)[0],-1)
  assert.equal(flow.toward([8,0],-8)[0],1)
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
