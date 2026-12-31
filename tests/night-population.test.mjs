import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {nightWatch,NIGHT_POPULATION} from '../src/night-watch.js'
import {partition} from '../tools/population-grid.mjs'
import {SharedState} from '../src/shared-state.js'
import {nightVisitor,dayCapacity,visitorSite} from '../src/night-population.js'
import {MAX_INFECTED} from '../src/horde.js'
import {spawnExposed} from '../src/population.js'
import {coveringLight} from '../src/camp-light.js'
import {dist2,tile} from '../src/geo.js'
import {validateSurvivor} from '../src/survivor-save.js'

function neighbourhood(count=40,options={}){
  const d=flat()
  d.spawns=Array.from({length:count},(_,i)=>({id:'house/'+i+'/front',p:[(i%15)*3-21,25+Math.floor(i/15)*3]}))
  const g=world(options,d)
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)if(x||y)g.integrate(flat(x,y))
  return g
}
const ids=g=>g.enemies.map(z=>z.id).sort()
const night=g=>g.enemies.filter(nightVisitor)
const aim=g=>({p:g.p.slice(),axis:[0,0,-1],y:g.y+1.6,fov:75,aspect:2.37})

test('local sunset adds nine travellers per resident, once, without spending either relay wave',()=>{
  const g=neighbourhood()
  g.clock=720
  g.horde.seedArea()
  const before=g.enemies.slice()
  assert.equal(before.length,20)
  const dusk=nightWatch(g).end
  g.clock=dusk-1
  advance(g,.5)
  assert.equal(g.enemies.length,before.length)
  g.aim=aim(g)
  advance(g,.5)
  assert.equal(NIGHT_POPULATION,10)
  assert.equal(g.enemies.length,10*before.length)
  assert(before.every(z=>g.enemies.includes(z)))
  assert(night(g).every(z=>dist2(z.home,g.p)>=26**2&&!spawnExposed(g,z.home)))
  assert.equal(new Set(ids(g)).size,200)
  for(let i=0;i<4;i++)g.horde.seedArea()
  assert.equal(g.enemies.length,200)
  g.relayWave();g.relayWave()
  assert.equal(g.enemies.length,244)
  assert(g.enemies.length<MAX_INFECTED)
})

test('a quiet address draws a couple of visitors, with larger crowds only in real settlements',()=>{
  for(const [size,total] of [[1,3],[3,12],[15,120]])for(const mode of ['survival','explore','horde']){
    const g=neighbourhood(size,{mode})
    g.clock=720
    g.horde.seedArea()
    const day=g.enemies.length
    assert.equal(day,mode==='survival'?size:0)
    g.clock=1300
    g.horde.seedArea()
    assert.equal(g.enemies.length,mode==='survival'?total:0)
  }
})

test('a busy neighbourhood still scales both rosters with the chosen presence',()=>{
  for(const population of [0,.25,.5,.75,1]){
    const g=neighbourhood(160)
    g.rules.population=population
    g.horde.seedArea()
    const day=dayCapacity(g)
    assert.equal(g.enemies.length,day)
    assert.equal(day,20*population)
    g.clock=1370
    g.horde.seedArea()
    assert.equal(g.enemies.length,day*10)
  }
})

function wood(population=1,reverse=false){
  const g=world()
  g.clock=1300;g.aim=aim(g);g.rules.population=population
  const grid=[-2,-1,0,1,2]
  if(reverse)grid.reverse()
  for(const x of grid)for(const y of grid)if(x||y)g.integrate(flat(x,y))
  for(const d of g.space.sectors.values())d.env={biome:'forest'}
  return g
}

test('remote terrain has a small deterministic night roster, stable under camera, save and sector changes',()=>{
  const g=wood()
  g.horde.seedArea()
  const before=ids(g)
  assert(before.length>0&&before.length<=3)
  for(const z of g.enemies){
    assert(nightVisitor(z))
    assert(visitorSite(g,z.id)?.trail)
    assert(!visitorSite(g,z.id.replace('/1/trail/','/2/trail/')))
    assert(!spawnExposed(g,z.p)&&dist2(z.p,g.p)>=59**2)
  }
  const reversed=wood(1,true)
  reversed.horde.seedArea()
  assert.deepEqual(ids(reversed),before)
  const [dead,injured]=g.enemies
  g.horde.hurt(dead,400)
  g.horde.hurt(injured,17)
  g.horde.prune(true)
  const snapshot=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  assert.equal(snapshot.injuredInfected[injured.id].hp,injured.hp)
  const again=wood()
  again.killed=snapshot.killed
  again.injuredInfected=snapshot.injuredInfected
  again.aim.axis=[0,0,1]
  for(const d of again.space.sectors.values())again.horde.seedArea(d)
  assert.deepEqual(ids(again),before.filter(id=>id!==dead.id))
  assert.equal(again.enemies.find(z=>z.id===injured.id).hp,injured.hp)
  again.clock=1800;again.aim=null;again.horde.prune()
  assert.equal(again.enemies.length,0)
  for(const population of [0,.25,.5,.75,1]){
    const quiet=wood(population)
    quiet.horde.seedArea()
    assert(quiet.enemies.length<=Math.ceil(2.4*population))
  }
})

test('a remote station cannot turn a forest clearing into a city at dusk',()=>{
  const g=wood(),d=g.space.get([135,0])
  d.cluster={id:'station',spots:Array.from({length:68},(_,n)=>({
    p:[123+n%9,Math.floor(n/9)*2],id:'station/'+n,angle:n
  }))}
  g.aim.axis=[-1,0,0]
  for(const sector of g.space.sectors.values())g.horde.seedArea(sector)
  assert.equal(night(g).length,2)
  assert(g.enemies.every(z=>dist2(z.p,g.p)>64**2))
  g.p=[124,30];g.aim=null
  g.horde.seedArea()
  assert.equal(g.enemies.length,200)
})

test('wanderers cannot enter a flood, a watched camp, or a different simulation layer',()=>{
  const wet=wood()
  wet.space.water=()=>true
  wet.horde.seedArea()
  assert.equal(wet.enemies.length,0)
  wet.space.water=()=>false
  wet.space.room=()=>({id:'camp'})
  wet.horde.seedArea()
  assert.equal(wet.enemies.length,0)
  const cave=wood()
  cave.space.metro=()=>({id:'shelter',y:-8})
  cave.horde.seedArea()
  assert.equal(cave.enemies.length,0)
})

test('a lamp, water, solid walls, buildings and another camera rule out actual night arrival points',()=>{
  const g=neighbourhood(9)
  g.clock=1220
  g.aim=aim(g)
  const peer=neighbourhood()
  peer.p=[0,75];peer.aim=aim(peer);peer.aim.axis=[0,0,1]
  g.metroParty=new Map([['host',g],['guest',peer]])
  g.structures.push({type:'lantern',p:[10,46],y:0})
  g.space.water=p=>p[0]>68
  g.space.solid=p=>p[0]<-67
  g.space.room=p=>p[0]>-8&&p[0]<6&&p[1]<47?{id:'barricaded'}:null
  g.horde.seedArea()
  assert(night(g).length>30)
  for(const z of night(g)){
    const p=z.p
    assert(!coveringLight(g,p,0))
    assert(!g.space.water(p)&&!g.space.solid(p)&&!g.space.room(p))
    assert(!spawnExposed(g,p)&&!spawnExposed(peer,p))
    assert(dist2(g.p,p)>=26**2&&dist2(peer.p,p)>=20**2)
  }
  const shared=new Set(ids(g))
  peer.metroParty=g.metroParty;peer.clock=g.clock
  peer.horde.seedArea()
  assert(!night(peer).some(z=>shared.has(z.id)))
})

test('nearby survivors share one street budget across joining and the first night before the next grid refresh',()=>{
  const a=neighbourhood(120),b=neighbourhood(120)
  a.p=[-16,0];b.p=[16,0]
  const state=new SharedState({seed:a.seed,nonce:a.nonce,mode:'survival'})
  for(const [seat,g] of [['host',a],['guest',b]]){
    g.seatId=seat
    state.bind(seat,g)
    g.clock=720
    g.horde.seedArea()
  }
  partition([a,b])
  assert.equal(a.enemies.length,20)
  assert.equal(b.enemies.length,20)
  a.structures.push({type:'lantern',p:[-36,46],y:0})
  for(const g of [a,b]){
    g.clock=1300
    g.horde.seedArea()
  }
  partition([a,b])
  const bodies=new Set(a.enemies)
  assert.equal(bodies.size,200)
  assert.equal(b.enemies.length,200)
  assert(b.enemies.every(z=>bodies.has(z)))
  assert(night(b).every(z=>!coveringLight(b,z.p,0)))
})

test('a killed visitor stays dead across midnight, eviction and save reload, then a fresh roster comes the next evening',()=>{
  const g=neighbourhood(4)
  g.clock=1439
  g.horde.seedArea()
  const all=ids(g),[dead,injured]=night(g)
  assert.equal(all.length,16)
  g.horde.hurt(dead,400)
  g.horde.hurt(injured,12)
  g.horde.prune(true)
  g.clock=1442
  g.horde.seedArea()
  assert.deepEqual(ids(g),all.filter(id=>id!==dead.id))
  const state=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const copy=neighbourhood(4,{saved:state})
  copy.horde.seedArea()
  assert.deepEqual(ids(copy),ids(g))
  assert.equal(copy.enemies.find(z=>z.id===injured.id).hp,injured.hp)
  copy.enemies=[]
  copy.space.get(copy.p).spawned.clear()
  copy.horde.seedArea()
  assert.deepEqual(ids(copy),ids(g))
  assert.equal(copy.enemies.find(z=>z.id===injured.id).hp,injured.hp)
  const loot=copy.drops.length
  copy.clock=1800
  copy.horde.prune()
  assert.equal(night(copy).length,0)
  assert.equal(copy.enemies.length,4)
  assert.equal(copy.drops.length,loot)
  assert.equal(copy.stats.kills,1)
  copy.clock=1440+1250
  copy.horde.seedArea()
  assert.equal(copy.enemies.length,all.length)
  assert(night(copy).every(z=>!all.includes(z.id)))
  assert(!ids(copy).includes(dead.id))
})

test('daybreak preserves a visible walker, an active attacker, a close body and real drops',()=>{
  const g=neighbourhood(2)
  g.clock=1200
  g.horde.seedArea()
  const [watched,chasing,close,corpse,...others]=night(g)
  for(const z of others)z.p=[0,50]
  watched.p=[0,-52];chasing.p=[0,39];close.p=[3,2]
  chasing.alert=3
  g.horde.hurt(corpse,420)
  g.aim=aim(g)
  g.clock=1800
  g.horde.prune()
  assert.deepEqual(night(g),[watched,chasing,close,corpse])
  g.aim.axis=[1,0,0]
  watched.p=[-40,0];close.p=[-50,0];chasing.p=[-54,0];chasing.alert=0
  g.time+=46
  g.horde.prune()
  assert.equal(night(g).length,0)
  assert.equal(g.stats.kills,1)
  assert.equal(g.drops.filter(d=>d.kind==='dropped'&&d.id==='drop/'+corpse.id).length,1)
})

test('sleep stops exactly at dusk near an outbreak, and a closed, patched house lets the survivor rest',()=>{
  const g=neighbourhood(20)
  g.clock=1071.25
  g.horde.seedArea()
  assert.equal(g.enemies.length,20)
  assert.equal(g.sleep(180),8.75)
  assert.equal(g.clock,1080)
  assert.match(g.messages.at(-1).text,/indoors/)
  assert.equal(g.enemies.length,200)
  assert.equal(g.sleep(30),0)
  g.room={id:'home/floor/1',stairs:{id:'home'}}
  g.space.open.add('home')
  assert.equal(g.sleep(30),0)
  assert.match(g.messages.at(-1).text,/front door/)
  g.space.open.clear()
  const key='home@2/0/428'
  g.brokenPanes[key]=true
  assert.equal(g.sleep(30),0)
  assert.match(g.messages.at(-1).text,/window/)
  g.space.patches.set(key,{})
  assert.equal(g.sleep(30),30)
  const quiet=neighbourhood(1)
  quiet.rules.population=0
  quiet.clock=1078
  assert.equal(quiet.sleep(180),180)
  assert.equal(quiet.enemies.length,0)
})

test('a normal new high-latitude start gives time for a supply run even in winter',()=>{
  for(let i=0;i<100;i++)for(const south of [-8500000,8500000]){
    const g=new Game({seed:'Winter '+i,p:[19,south],centre:[19,south],town:'Port',yaw:0})
    const phase=nightWatch(g)
    assert(!phase.night&&phase.end-g.clock>=400)
  }
})

test('Prince Road has two hundred outdoor infected before and after dusk, then round-trips in an atlas file',async()=>{
  const start=JSON.parse(readFileSync(new URL('../assets/postcards/broadcast.json',import.meta.url)))
  const w=new World(start.seed),land=new Land(w)
  const g=new Game(start,{nonce:start.nonce,testKit:false})
  const [i,j]=start.p.map(tile)
  for(let x=i-1;x<=i+1;x++)for(let y=j-1;y<=j+1;y++)g.integrate(land.generate(x,y,0,'survival'))
  g.readyAtSpawn()
  const outside=()=>g.enemies.filter(z=>z.hp>0&&!z.metro&&!g.space.room(z.p))
  const day=outside()
  assert.ok(day.length>=200,'living street infected at noon: '+day.length)
  assert.ok(day.filter(z=>dist2(g.p,z.p)<100**2).length>=70,'populate the streets the player can see')
  assert.ok(g.enemies.length<=MAX_INFECTED-44,'reserve both relay waves')
  assert.equal(new Set(ids(g)).size,g.enemies.length)
  for(const z of day){
    assert(!g.space.water(z.p)&&!g.space.solid(z.p,g.space.height(z.p),.34,1.8))
    assert(dist2(g.p,z.p)>=16**2)
  }
  g.aim=aim(g)
  g.clock=nightWatch(g).end
  g.horde.seedArea()
  assert.ok(outside().length>=200)
  assert.ok(day.every(z=>g.enemies.includes(z)))
  assert.ok(g.enemies.length<=MAX_INFECTED-44)
  for(const z of night(g)){
    assert(!g.space.room(z.p)&&!g.space.water(z.p))
    assert(!spawnExposed(g,z.p))
  }
  const file=await saveWorld(w,{progress:structuredClone(g.snapshot())})
  const restored=validateSurvivor((await readWorldSave(file)).progress)
  const other=new Game(start,{saved:restored})
  assert.equal(other.clock,g.clock)
  assert.deepEqual(ids(other),ids(g))
  assert.equal(nightWatch(other).evening,nightWatch(g).evening)
})
