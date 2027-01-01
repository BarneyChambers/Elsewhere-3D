import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {FieldMap} from '../src/map.js'
import {inspect} from '../src/inspection.js'
import {Space} from '../src/space.js'
import {centerBox,dist,inside,lerp,tile,tileKey} from '../src/geo.js'
import {dayCapacity} from '../src/night-population.js'
import {encounters,free,populate} from '../src/habitats.js'
import {holdingWildlife} from '../src/outskirts/encounters.js'

const seed='Sorrel-1UOCYIS',world=new World(seed),terrain=new Land(world)
const west=[5191360,-9859904,5191872,-9859136],p=[5191616,-9859520]

test('the western Sorrel survey has sparse roaming groups, searchable sites and dry wildlife ground',()=>{
  const sectors=[]
  for(let y=-77030;y<=-77025;y++)for(let x=40558;x<=40561;x++)
    sectors.push(terrain.generate(x,y,0,'survival','coarse'))
  const g=new Game({seed,p:p.slice(),centre:p.slice(),town:'Field',yaw:325*Math.PI/180},{mode:'survival'})
  g.clock=720
  g.integrateRing(sectors)
  g.y=g.space.height(g.p)
  const slots=sectors.flatMap(d=>d.spawns).filter(f=>f.roam)
  assert.equal(new Set(slots.map(f=>f.id)).size,slots.length)
  assert.ok(slots.length>=4&&slots.length<20)
  assert.ok(slots.some(f=>f.id.endsWith('/wayfarer')))
  assert.ok(sectors.filter(d=>d.containers.length).length>=9)
  assert.ok(sectors.filter(d=>d.rooms.length).length>=4)
  for(const f of slots){
    assert.ok(inside(f.p,west)&&!g.space.water(f.p))
    assert.ok(!g.space.solid(f.p,g.space.ground(f.p),.34,1.8),f.id)
  }
  g.rules.population=0
  g.horde.seedArea()
  assert.equal(g.enemies.length,0)
  g.rules.population=1
  g.horde.seedArea()
  assert.ok(g.enemies.length<=dayCapacity(g))
  const z=g.enemies.find(z=>slots.some(f=>f.id===z.id))
  assert.ok(z?.radius>=14)
  g.killed[z.id]=1
  g.enemies=[]
  for(const d of sectors)d.spawned?.clear()
  g.horde.seedArea()
  assert.ok(g.enemies.every(a=>a.id!==z.id))
  const animals=[]
  for(const d of sectors)for(const plan of encounters(d,1,false))populate(g.space,d,plan,animals,48)
  assert.ok(animals.some(a=>a.kind==='red-fox'))
  assert.ok(animals.every(a=>!['moose','roe-deer','reindeer'].includes(a.kind)))
  assert.ok(animals.every(a=>free(g.space,a.p,.14)))
})

test('the drive and path from the water tower stay clear through streamed road and verge fixtures',()=>{
  const space=new Space()
  const ways=world.query(centerBox([5191523,-9859474],80),19)
    .filter(f=>f.fringe?.part==='trail'&&(f.fringe.road||f.fringe.to))
  let drive=0,walk=0
  const samples=[]
  for(const f of ways){
    const r=f.tags.highway==='path'?.38:1.08
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i],steps=Math.ceil(dist(a,b)*1.46)
      for(let j=0;j<=steps;j++){
        const p=lerp(a,b,j/steps)
        if(!space.get(p))space.add(terrain.generate(...p.map(tile),0,'survival','coarse'))
        samples.push({p,r,id:f.id})
        if(r<1)walk++
        else drive++
      }
    }
  }
  assert.ok(drive>300&&walk>200)
  for(const {p,r,id} of samples){
    const y=space.ground(p)
    assert.ok(!space.water(p,y)&&!space.solid(p,y,r,1.78),id+' at '+p)
  }
  const labels=[...space.sectors.values()].flatMap(d=>d.labels)
  assert.ok(labels.some(({text})=>/^Water tower · \d+ m$/.test(text)))
  const centre=[5191523,-9859474],records=space.get(centre).features
  const chart=FieldMap.prototype.layers.call({},records)
  const tower=[...chart.holdings.values()].find(f=>f.fringe.kind==='water')
  assert.ok(tower&&labels.some(l=>l.text===tower.tags.name))
  const driveIn=ways.find(f=>f.fringe.id===tower.id&&f.fringe.road)
  const entry=inspect(world,centre,terrain).features.find(f=>f.id===tower.id)
  assert.equal(entry.name,'Water tower · '+tower.tags.name)
  assert.deepEqual(entry.arrival.p,driveIn.p[0])
  assert.deepEqual(tower.focus,entry.arrival.p)
})

test('a farm crossing a sector seam has one herd and a winter well attracts no bats',()=>{
  const areas=[{fringe:{part:'yard',kind:'farm',id:'ranch',centre:[61,0],u:[1,0]}}]
  let visits=0
  for(let day=1;day<=12;day++){
    const groups=[0,1].map(i=>holdingWildlife({key:tileKey(i,0),seed:3},areas,day,false,false)).filter(Boolean)
    assert.ok(groups.length<=1)
    if(groups.length){
      visits++
      assert.ok(['sheep','pig','dairy-cow'].includes(groups[0].kind))
    }
  }
  assert.ok(visits>5)
  areas[0].fringe.kind='well'
  for(let day=1;day<=10;day++)assert.notEqual(holdingWildlife({key:tileKey(0,0),seed:3},areas,day,true,true)?.kind,'bat')
})
