import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {dist,dist2,tileAt} from '../src/geo.js'
import {infected,MAX_INFECTED} from '../src/horde.js'
import {lastVisible,populateAt,spawnExposed} from '../src/population.js'
import {roadView,roadSites,roadsideSites} from '../src/road-population.js'
import {nightVisitor} from '../src/night-population.js'
import {validateSurvivor} from '../src/survivor-save.js'

function drive(direction=1,population=1){
  const g=world()
  for(let x=-1;x<=1;x++)for(let y=-2;y<=2;y++)if(x||y)g.integrate(flat(x,y))
  g.clock=720;g.rules.population=population
  g.driving='car';g.speed=42;g.velocity=[0,-42*direction]
  g.aim={p:[0,4],y:2,axis:[0,0,-1],fov:78,aspect:2.7}
  // Every normal place is in use by a resident the car has just passed.
  g.enemies=Array.from({length:20*population},(_,i)=>infected('behind/'+i,[i-10,61*direction],g.seedInt))
  return g
}
function verge(g,direction=1,count=26){
  const d=g.space.get([0,-165*direction])
  d.spawns=Array.from({length:count},(_,i)=>({id:'home/'+direction+'/'+i,p:[i-13,-165*direction]}))
  return d
}

test('road reserve follows real velocity, including reversing while looking out the front',()=>{
  for(const direction of [-1,1])for(const population of [0,.25,.5,.75,1]){
    const g=drive(direction,population)
    const behind=g.enemies.slice()
    verge(g,direction)
    verge(g,-direction)
    const budget=roadView(g,20*population).reserve
    g.horde.seedArea()
    assert(g.enemies.length<=behind.length+budget)
    assert.equal(g.enemies.length>behind.length,population>0)
    assert(behind.every(z=>g.enemies.includes(z)))
    for(const z of g.enemies.slice(behind.length)){
      assert(z.p[1]*direction<0)
      assert(dist(z.p,g.p)>lastVisible+6&&dist(z.p,g.p)<=populateAt)
      assert(!spawnExposed(g,z.p))
    }
    const occupied=g.enemies.slice()
    g.velocity=[0,0];g.speed=0
    g.horde.seedArea()
    assert.deepEqual(g.enemies,occupied)
    assert(!roadView(g,20))
  }
})

test('the reserve never uses a visible road, a passenger view, a lit spot or an occupied verge',()=>{
  const g=drive(),d=verge(g)
  const peer=drive()
  peer.p=[0,-160];peer.aim.p=peer.p
  g.metroParty=new Map([['driver',g],['ahead',peer]])
  g.horde.seedArea()
  assert.equal(d.spawned.size,0)
  g.metroParty=null
  g.time+=1.2 // Pass the visibility deferral before testing the lamp.
  g.structures.push({type:'lantern',p:[0,-165],y:0})
  g.space.solid=p=>p[0]<0
  g.space.water=p=>p[0]>=5
  g.horde.seedArea()
  assert.equal(d.spawned.size,0)
  g.structures=[]
  g.horde.seedArea()
  assert(d.spawned.size>0)
  assert(g.enemies.slice(20).every(z=>z.p[0]>=0&&z.p[0]<5))
})

test('road travellers use deterministic shoulders, without borrowing a tunnel, rail crossing or footpath',()=>{
  const g=drive(),d=verge(g,1,0)
  const lanes=[{a:[0,-64],b:[0,-192],way:'Prince',width:8,h:'tertiary'}]
  d.streets={residents:225,lanes}
  const source=roadsideSites(d)
  assert(source.length>=1)
  assert.deepEqual(roadsideSites(structuredClone(d)),source)
  assert(source.every(f=>Math.abs(f.p[0])>=2.9&&Math.abs(f.p[0])<6.4))
  for(const bad of [{walk:true},{deck:1},{deck:-1},{ya:0},{la:1},{circle:3},{h:'service'}]){
    const deck={...d,streets:{...d.streets,lanes:[{...lanes[0],...bad}]}}
    assert.deepEqual(roadsideSites(deck),[])
  }
  assert.deepEqual(roadsideSites({...d,garrison:{kind:'command'}}),[])
  const stepped=source.find(f=>f.p[1]<-95)
  assert(stepped)
  g.p=[0,stepped.p[1]+169];g.aim.p=g.p
  g.horde.seedArea(d)
  const z=g.enemies.find(z=>z.id===stepped.id)
  assert(z&&!spawnExposed(g,z.p))
  assert.deepEqual(z.home,stepped.p)
})

test('a driver can round a populated corner without filling parallel streets or spending the last forward place',()=>{
  const g=drive(),d=g.space.get([110,-124])
  d.streets={residents:150,lanes:[{a:[69,-124],b:[138,-124],way:'Cross',width:7,h:'secondary'}]}
  const f=roadsideSites(d)[0]
  assert(f&&f.p[0]>64)
  // Approach from the south. This shoulder is in the far admission
  // ring before the turn and well inside the camera range after it.
  const forward=Math.sqrt(168**2-f.p[0]**2)
  g.p=[0,f.p[1]+forward];g.aim.p=g.p
  const main={id:'lane',p:[2,g.p[1]-167]},home=g.space.get(main.p)
  // surfaceSites normally initializes these before the road pass.
  d.spawned=new Set();home.spawned=new Set()
  const view=roadView(g,20)
  const candidates=roadSites(g,[d],[{d:home,f:main,rank:dist2(main.p,g.p)}],view)
  assert.deepEqual(candidates.map(e=>e.f.id),['lane',f.id])
  const parallel={...d,streets:{residents:180,lanes:[
    {a:[110,-65],b:[110,-190],way:'Parallel',width:8,h:'secondary'}]}}
  assert.deepEqual(roadSites(g,[parallel],[],view),[])
  const rural={...d,streets:{...d.streets,residents:0}}
  assert.deepEqual(roadSites(g,[rural],[],view),[])
  g.horde.seedArea()
  const z=g.enemies.find(z=>z.id===f.id)
  assert(z&&!spawnExposed(g,z.p))
  g.p=[0,f.p[1]];g.velocity=[27,0];g.aim={...g.aim,p:g.p,axis:[1,0,0]}
  g.horde.prune();g.horde.seedArea()
  assert(spawnExposed(g,z.p))
  assert.deepEqual(g.enemies.filter(other=>other.id===z.id),[z])
})

test('a U-turn recovers one wounded resident after leaving its street, without evicting a sector or resurrecting a kill',()=>{
  const g=drive(),d=verge(g,1,2)
  g.horde.seedArea()
  const [a,b]=g.enemies.slice(20)
  g.horde.hurt(a,17)
  g.horde.hurt(b,300)
  g.p=[0,47]
  g.horde.prune()
  assert(g.space.sectors.has(tileAt(a.home)))
  assert(!g.enemies.includes(a)&&!g.enemies.includes(b))
  g.p=[0,0];g.aim.p=[0,5]
  g.horde.seedArea(d);g.horde.seedArea()
  const again=g.enemies.filter(z=>z.id===a.id)
  assert.equal(again.length,1)
  assert.equal(again[0].hp,a.hp)
  assert(!g.enemies.some(z=>z.id===b.id))
  g.driving=null;g.speed=0;g.velocity=[0,0]
  const save=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  assert.equal(save.injuredInfected[a.id].hp,a.hp)
  assert(Object.hasOwn(save.killed,b.id))
})

test('driving into dusk keeps both relay waves and admits no duplicate actor across refreshes',()=>{
  const g=drive()
  for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)if(!g.space.get([x*128,y*128]))g.integrate(flat(x,y))
  verge(g)
  g.horde.seedArea()
  const day=g.enemies.slice()
  assert(day.length>20)
  const d=g.space.get(g.p)
  d.spawns=Array.from({length:32},(_,i)=>({id:'market/'+i,p:[(i%12)*3-15,32+Math.floor(i/12)*3]}))
  g.clock=1300
  for(let n=0;n<4;n++)g.horde.seedArea()
  assert.equal(g.enemies.length,200)
  assert(day.every(z=>g.enemies.includes(z)))
  assert.equal(new Set(g.enemies.map(z=>z.id)).size,200)
  assert(g.enemies.filter(nightVisitor).every(z=>dist2(z.p,g.p)>=32**2&&!spawnExposed(g,z.p)))
  g.driving=null;g.velocity=[0,0];g.speed=0
  g.relayWave();g.relayWave()
  assert.equal(g.enemies.length,244)
  assert(g.enemies.length<MAX_INFECTED)
})
