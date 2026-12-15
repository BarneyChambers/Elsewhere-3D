import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {roomBatch} from '../src/interior.js'
import {onStair,reserved,stairHeight} from '../src/stairs.js'
import {add,area,centerBox,centroid,dist,sub,unit,lerp,tile,inShape} from '../src/geo.js'
import {roofPlan,skyline,straightWalls} from '../src/roofline.js'

function silhouette(plan,origin){
  const points=[],indices=[]
  skyline(plan,0,origin,(...p)=>points.push(p)-1,indices)
  assert(points.every(p=>p.every(Number.isFinite)))
  assert(indices.every(i=>i>=0&&i<points.length))
  assert.equal(indices.length%3,0)
  return {points,indices}
}

for(const [seed,p,kind,cap] of [
  ['Hollow-18PWFT0',[-3720933.905,8772851.267],'church','spire'],
  ['Ash-3RZBLT',[4174819.17,7537311.94],'museum','dome']
])test('mapped '+kind+' keeps its footpath, entrance and distant outline',()=>{
  const w=new World(seed),fs=w.query(centerBox(p,93),19)
  const f=fs.find(f=>f.kind==='area'&&f.tags.building===kind)
  const center=centroid(f.p),plan=roofPlan(f,center)
  assert.equal(plan.main.type,cap)
  assert(inShape(plan.main.p,f))
  if(cap==='dome'){
    assert.equal(f.holes.length,2)
    assert.equal(plan.rise,0)
  }else assert(plan.rise>0)
  const {points}=silhouette(plan,center)
  assert.equal(Math.max(...points.map(p=>p[1])),plan.main.apex)
  const d=new Land(w).generate(...center.map(tile),0)
  assert(d.labels.some(l=>l.text===f.tags.name))
  for(const b of [d.base,d.near,d.glass])assert(b.data.every(Number.isFinite))
  const door=d.doors.find(q=>q.id===f.id),s=new Space()
  s.add(d)
  const entry=fs.find(v=>v.id===f.id+'/door').p[0]
  assert(dist(door.p,entry)<.01)
  assert(fs.some(q=>q.tags.highway==='footway'&&q.p.some(a=>dist(a,entry)<.01)))
  const from=add(door.p,door.out,6),to=add(door.p,door.out,-.78),y=door.y+1.4
  assert.equal(s.room(to).id,f.id)
  assert(s.cast(from,y,to,y,.35)<1)
  s.open.add(f.id)
  assert.equal(s.cast(from,y,to,y,.35),1)
  assert.equal(s.cast(to,y,from,y,.35),1)
  const base=s.room(to),stairs=base.stairs
  assert.equal(stairs.levels,+f.tags['building:levels'])
  for(let i=0;i<stairs.levels;i++){
    const room=s.level(base,i)
    assert(roomBatch(room).data.every(Number.isFinite))
    assert(!room.fittings.some(o=>o.type==='bed'||reserved(stairs,o.p,o.u,o.w,o.d)))
    if(i<stairs.levels-1){
      const landing=onStair(stairs,stairs.run+.51,.69)
      assert(Math.abs(stairHeight(stairs,landing,room.y)-room.y-stairs.rise*.5)<1e-6)
      const down=onStair(stairs,stairs.run+.51,-.69)
      assert(Math.abs(stairHeight(stairs,down,room.y+stairs.rise)-room.y-stairs.rise*.5)<1e-6)
    }
    if(cap==='dome'){
      assert(room.fittings.some(o=>o.type==='exhibit'))
      assert(Math.abs(stairs.rise-stairs.ceiling-.265)<1e-6)
      assert(room.walls.some(w=>w.holes.length))
    }
  }
  if(cap==='spire'){
    const walk=fs.find(q=>q.tags.highway==='footway'&&q.p.some(a=>dist(a,entry)<.01))
    const start=walk.p[0],end=add(entry,unit(sub(entry,start)),2.1)
    for(let i=0;i<=210;i++){
      const p=lerp(start,end,i/210)
      assert(!s.solid(p,s.height(p),.357),'path blocked at '+i)
    }
    assert(d.fixtures.some(v=>v.type==='seat'&&v.name==='Sit on pew'))
    assert(d.solids.some(v=>v.fence&&inShape(v.a,fs.find(g=>g.tags.landuse==='religious'))))
  }else{
    const pools=fs.filter(g=>g.tags.amenity==='fountain')
    assert.equal(pools.length,2)
    for(const pool of pools){
      const c=centroid(pool.p)
      assert(s.solid(c,s.height(c),.357))
      for(const q of pool.p){
        const p=add(q,unit(sub(q,c)),1.81),y=s.height(p)
        assert(!s.solid(p,y))
        assert(s.nearby(p,'fixtures',3.61).some(t=>t.type==='water'&&t.id.startsWith(pool.id)&&
          s.cast(p,y+1.2,t.p,t.y+.26,.025)>.999))
      }
    }
  }
})

test('roof triangles preserve the projected area of rotated cottages, courts and villas',()=>{
  const center=[456736.87,2937381.21]
  for(const [shape,ring] of [
    ['hipped',[[0,0],[3,0],[10,0],[10,9],[0,9]]],
    ['half-hipped',[[0,0],[12,0],[12,7],[5,7],[5,10],[0,10]]],
    ['gabled',[[0,0],[12,0],[12,10],[9,10],[9,5],[3,5],[3,10],[0,10]]],
    ['pyramidal',[[3,0],[7,0],[7,2],[10,2],[10,9],[0,9],[0,2],[3,2]]]
  ]){
    const p=ring.map(([x,y])=>add(add(center,[.8,.6],x),[-.6,.8],y))
    const f={id:'test',p,tags:{building:'house','roof:shape':shape}}
    const plan=roofPlan(f)
    assert(plan.rise>0)
    if(shape==='hipped')assert.equal(straightWalls(p).length,4)
    if(shape==='pyramidal')assert(plan.pyramid)
    const {points,indices}=silhouette(plan,center)
    let surface=0
    for(let i=0;i<indices.length;i+=3)surface+=Math.abs(area(indices.slice(i,i+3).map(j=>[points[j][0],points[j][2]])))
    assert(Math.abs(surface-Math.abs(area(p)))<1e-5)
  }
})
