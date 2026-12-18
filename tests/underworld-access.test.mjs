import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {inspect} from '../src/inspection.js'
import {Game} from '../src/game.js'
import {add,basis,centerBox,dist,lerp,mix,sub,tile,unit} from '../src/geo.js'
import {roadSpace} from '../src/roadside.js'
import {stationPath} from '../src/underworld-station.js'

test('street props clear the oriented headhouse and pavement approach across sector seams',()=>{
  const entry=[64.2,0],u=[.8,.6],q=basis(entry,u)
  const station={entry,centre:q(32,0)}
  const exit={p:[entry],underworld:{kind:'entrance',station}}
  const clear=roadSpace({box:centerBox([0,0],64),fs:[],stations:[exit]})
  assert.equal(clear(q(-1.8,0),.12),false)
  assert.equal(clear(q(7.8,2.9),.12),false)
  assert.equal(clear(q(4,-1.2),.35),false)
  assert.equal(clear(q(4,-3),.35),true)
  assert.equal(clear(q(-4,0),.12),true)
})

const world=new World('Halcyon'),land=new Land(world)
test('the senate gate keeps the crossing metro in both the sector and the player map',()=>{
  const gate=[-270.6930601284272,2568.3290297350427]
  const sector=land.generate(...gate.map(tile),0,'explore')
  assert.ok(sector.doors.some(d=>d.id==='p0/0/0/university/senate'))
  const id='p0/0/0/metro/transit2.0/bore10'
  const record=sector.features.find(f=>f.id===id)
  assert.equal(record.underworld.ref,'M3')
  assert.ok(record.p.length>=2)
  assert.ok(sector.underground.some(f=>f.id===id))
  assert.ok(!sector.features.some(f=>f.id.startsWith('p0/0/0/underworld/7/')))
})
for(const [obstacle,id,centre] of [
  ['shallower railway','p0/0/0/underworld/9/stop23',[-4160.938,9150.33]],
  ['river bridge abutment','p0/0/0/underworld/12/stop15',[767.013,-1999.132]],
  ['estate wall','p0/0/0/metro/transit3.0/stop78',[-3526.594,9399.462]],
  ['raised roadbed','p0/0/0/metro/transit3.0/stop30',[16010.512,2588.76]],
  ['lower pavement','p0/0/0/metro/transit5.0/stop2',[23213.926,11455.448]],
  ['steep approach','p0/0/0/metro/transit6.0/stop66',[1005.601,-3861.164]],
  ['lamp','p0/0/0/metro/transit6.0/stop86',[-4479.84,-10350.47]],
  ['Highwall market planter','p0/0/0/metro/transit1.0/stop50',[3818.063,-3525.985]],
  ['garden fence','p0/0/34/underworld/0/stop5',[17582.53,1824369.35]]
])test('the metro stair is clear of the '+obstacle+' in both directions',()=>{
  const s=world.query(centerBox(centre,8),19).find(f=>f.underworld?.id===id).underworld
  const start=add(s.entry,unit(sub(s.entry,s.centre)),1.5)
  const g=new Game({seed:world.seed,town:s.town,p:start,centre,yaw:0},{mode:'survival',nonce:2})
  const path=[[start,s.ground],...stationPath(s).slice(0,obstacle==='shallower railway'?undefined:3)]
  for(const [p] of path)if(!g.space.get(p))g.integrate(land.generate(...p.map(tile),0,'survival'))
  g.p=start
  g.y=g.space.ground(start)
  path.push(...path.slice(0,-1).reverse())
  for(let i=1;i<path.length;i++){
    const [a,y]=path[i-1],[b,h]=path[i],n=Math.ceil(dist(a,b)/.16)
    for(let j=1;j<=n;j++){
      const p=lerp(a,b,j/n)
      // A diagonal leg can touch a third sector between its two endpoints.
      if(!g.space.get(p))g.integrate(land.generate(...p.map(tile),0,'survival'))
      g.p=g.space.move(g.p,sub(p,g.p),g.y,.33,1.74)
      g.y=g.footing(.033)
      assert.ok(dist(g.p,p)<.024,s.name+' blocked at '+p+' on leg '+i+' reached '+g.p+' y '+g.y+' tile '+g.space.get(p)?.key)
      assert.ok(Math.abs(g.y-mix(y,h,j/n))<.65,s.name+' lost footing at '+p)
    }
  }
})

test('stop 90 has the same street waypoint in search, a platform survey and the rendered sector',()=>{
  const w=new World('Survey-9845da68'),id='p0/0/0/metro/transit5.0/stop90'
  const stop=w.nearby([9521.89333,-8916.13205],'subway',{radius:10})[0]
  assert.equal(stop.id,id)
  const {features}=inspect(w,stop.feature.p[0])
  for(const key of [id,id+'/platforms']){
    const arrival=features.find(f=>f.id===key).arrival
    assert.equal(arrival.label,'Street entrance')
    assert.ok(arrival.distance>20)
    assert.deepEqual(arrival.p,stop.p)
  }
  const sector=new Land(w).generate(...stop.p.map(tile),0,'explore')
  const entry=sector.features.find(f=>f.id===id+'/entrance')
  assert.deepEqual(entry.p[0],stop.p)
})
