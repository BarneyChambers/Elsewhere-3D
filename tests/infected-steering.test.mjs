import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {bounds,dist,rect,unit,sub} from '../src/geo.js'
import {MIN_PURSUIT_SPEED,PURSUIT_SPEED} from '../src/pace.js'
import {steerPursuit} from '../src/infected-steering.js'
import {partition} from '../tools/population-grid.mjs'

function pack(count,metro=false,solids=[]){
  const d=flat(0,0,solids)
  if(metro){
    const p=rect([0,0],[1,0],74,74)
    d.underground=[{p,box:bounds(p),id:'hall',structure:{start:-16},clearance:4}]
  }
  const g=world({},d)
  if(metro)g.y=-16
  g.enemies=Array.from({length:count},(_,i)=>{
    const z=infected('queue/'+i,[0,10+i*1.24],4,true)
    z.pursuit=PURSUIT_SPEED
    z.yaw=0
    z.see=true
    if(metro){z.metro='hall';z.floorY=g.y}
    return z
  })
  return g
}

function run(g,ticks){
  for(let i=0;i<ticks;i++){
    const before=g.enemies.map(z=>z.p)
    g.time+=1/60
    g.horde.update(1/60)
    for(const [k,z] of g.enemies.entries()){
      assert.ok(dist(z.p,before[k])<=z.pursuit/60+1e-6)
      assert.ok(!g.space.solid(z.p,g.y,.28))
    }
  }
  return g.enemies.map(z=>z.p)
}

for(const metro of [false,true])test('a single-file chase spreads to both sides in an open '+(metro?'station':'street'),()=>{
  const positions=run(pack(12,metro),60)
  assert.deepEqual(positions,run(pack(12,metro),60))
  assert.ok(positions.filter(([x])=>x<-.75).length>=2)
  assert.ok(positions.filter(([x])=>x>.75).length>=2)
  for(const [i,p] of positions.entries())assert.ok(dist(p,[0,0])<10+1.24*i-3.25)
})

test('closing on the survivor or winding up a bite takes priority over a passing move',()=>{
  const g=pack(2)
  const [z]=g.enemies
  g.velocity=[4,0]
  const u=[0,-1]
  // A close contact must not even query neighbours or the world.
  assert.equal(steerPursuit(g,z,u,1.4,0),u)
  for(const field of ['attack','stagger','stuck']){
    z[field]=.5
    assert.equal(steerPursuit(g,z,u,6,0),u)
    z[field]=0
  }
})

test('a lone pursuer runs straight, but leads a crossing survivor on either side',()=>{
  const g=pack(1),[z]=g.enemies
  g.velocity=[0,-4]
  run(g,1)
  assert.equal(z.p[0],0)
  g.velocity=[4,0]
  run(g,1)
  assert.ok(z.p[0]>0)
  const edge=z.p[0]
  g.velocity=[-4,0]
  run(g,1)
  assert.ok(z.p[0]<edge)
})

test('a narrow open gate keeps a column in line, then releases it into the hall',()=>{
  const walls=[-1,1].map(s=>({a:[s*.58,7],b:[s*.58,21],y:-16,h:3,r:.08,metro:true}))
  walls.push({a:[-.58,7],b:[.58,7],y:-16,h:3,r:.08,metro:true,door:'gate'})
  const g=pack(6,true,walls)
  g.space.open.add('gate')
  run(g,28)
  assert.ok(g.enemies.every(z=>Math.abs(z.p[0])<.19))
  run(g,61)
  assert.ok(g.enemies.filter(z=>z.p[1]<7).length>=3)
  assert.ok(g.enemies.some(z=>Math.abs(z.p[0])>.4))
})

test('a neighbouring body on a different deck cannot redirect a same-floor chase',()=>{
  const g=pack(2,true)
  const [z,other]=g.enemies
  other.floorY-=8
  g.horde.organize()
  const u=unit(sub(g.p,z.p)),key=(i,j)=>(i&127)*128+(j&127)
  const direction=()=>steerPursuit(g,z,u,10,-16,g.horde.bins,key)
  assert.equal(direction(),u)
  other.floorY=-16;other.metro=null
  assert.equal(direction(),u)
  other.metro='hall'
  z.pursuit=MIN_PURSUIT_SPEED
  const offsets=[]
  for(let i=0;i<12;i++){
    z.phase=i*Math.PI/6
    const v=direction()
    assert.ok(Math.abs(Math.hypot(...v)-1)<1e-6)
    offsets.push(v[0])
  }
  assert.ok(Math.max(...offsets)-Math.min(...offsets)>.1)
})

test('server ownership uses the shared bins to disperse an overlapping pack',()=>{
  const a=pack(10),b=pack(0)
  a.seatId='host';b.seatId='guest';b.p=[0,-5]
  for(let i=0;i<48;i++){
    partition([a,b])
    for(const g of [a,b]){g.time+=1/60;g.horde.update(1/60)}
  }
  assert.ok(a.enemies.every(z=>z.targetSeat==='host'&&b.enemies.includes(z)))
  assert.ok(a.enemies.some(z=>z.p[0]>.8)&&a.enemies.some(z=>z.p[0]<-.8))
})
