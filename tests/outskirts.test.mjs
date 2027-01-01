import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,basis,centerBox,dist,lerp,normal,tile} from '../src/geo.js'
import {tapReach} from '../src/household.js'
import {motorSite} from '../src/motor-sites.js'
import {fringeSkyline} from '../src/outskirts/horizon.js'

const w=new World('Sorrel-1UOCYIS'),land=new Land(w)
function parcel(kind,p,world=w,terrain=land){
  const features=world.query(centerBox(p,72),19)
  const yard=features.find(f=>f.fringe?.part==='yard'&&f.fringe.kind===kind&&dist(p,f.fringe.centre)<1)
  assert.ok(yard,kind+' near '+p)
  const g=yard.fringe,fs=features.filter(f=>f.fringe?.id===g.id)
  const space=new Space(),sectors=[]
  for(const a of fs.flatMap(f=>f.p))if(!space.get(a)){
    const d=terrain.generate(...a.map(tile),0,'survival','full')
    space.add(d)
    sectors.push(d)
  }
  const records=key=>sectors.flatMap(d=>d[key]).filter(r=>r.id?.startsWith(g.id+'/'))
  assert.ok(space.get(g.centre).features.some(f=>f.fringe?.id===g.id))
  const clear=(p,r=.36)=>!space.solid(p,space.ground(p),r,1.77)
  return {g,q:basis(g.centre,g.u),fs,space,sectors,records,clear}
}

test('the Sorrel pump and tower are solid, have usable water and a single stash across sector seams',()=>{
  for(const [kind,p] of [['water',[5191523,-9859474]],['well',[5191566,-9859988]]]){
    const {g,q,space,records,clear}=parcel(kind,p)
    const taps=records('fixtures').filter(f=>f.type==='water')
    assert.equal(taps.length,1)
    assert.equal(records('containers').length,1)
    const at=add(taps[0].p,normal(g.u),-1.33)
    assert.ok(clear(at)&&tapReach({space,p:at,y:space.ground(at)},taps[0]))
    assert.ok(!clear(q(3,3)))
  }
})

test('Sorrel road gates and doors stay passable, and the petrol stop contains actual pumps',()=>{
  for(const [kind,p,count] of [['homes',[5191755,-9859866],3],['fuel',[5191374,-9847948],1]]){
    const {fs,space,records,clear}=parcel(kind,p)
    const lane=fs.find(f=>f.fringe.part==='lane')
    assert.ok(lane)
    const [a,b]=lane.p
    for(let i=0;i<=12;i++)assert.ok(clear(lerp(a,b,i/12),1.08),kind+' drive '+i)
    assert.equal(records('rooms').length,count)
    assert.equal(records('doors').length,count)
    for(const r of records('rooms')){
      const door=fs.find(f=>f.id===r.id+'/door').p[0]
      assert.ok(dist(r.door,door)<.02)
      assert.ok(records('containers').some(c=>c.room===r.id))
      space.open.add(r.id)
      assert.ok(!space.solid(door,r.y,.32,1.77))
    }
    if(kind==='fuel'){
      const station=motorSite(fs.find(f=>f.fringe.part==='forecourt'))
      assert.equal(records('fixtures').filter(f=>f.station===station.id).length,2)
    }
  }
})

test('the relay keeps its silhouette and identical detail on late and full passes',()=>{
  const {g,fs,space,records}=parcel('relay',[5191146,-9848832])
  const pin=fs.find(f=>f.fringe.part==='tower'),p=pin.p[0]
  assert.equal(records('containers').find(c=>c.id===g.id+'/service').kind,'parts')
  const d=space.get(p),[i,j]=p.map(tile)
  const coarse=land.generate(i,j,0,'survival','coarse')
  const replay=land.generate(i,j,0,'survival','near')
  assert.deepEqual(coarse.base,d.base)
  assert.deepEqual(replay,d.near)
  assert.ok(replay.data.every(Number.isFinite))
  assert.ok(d.base.data.length<5000*10)
  for(const res of [0,1024]){
    const points=[],indices=[]
    fringeSkyline(fs,p,()=>10,(x,y,z)=>points.push([x,y,z])-1,indices,res)
    assert.equal(Math.max(...points.map(a=>a[1])),10+Number(pin.tags.height))
    assert.ok(points.length<48&&indices.length&&indices.every(i=>points[i]))
  }
})
