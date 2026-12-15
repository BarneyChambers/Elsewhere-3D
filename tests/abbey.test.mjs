import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {inspect} from '../src/inspection.js'
import {panorama} from '../src/panorama.js'
import {STRIDE} from '../src/mesh.js'
import {upperRoom} from '../src/interior.js'
import {FieldMap} from '../src/map.js'
import {chooseSpawn} from '../src/spawn.js'
import {add,basis,dist,lerp,middle,normal,sub,surface,tile,unit} from '../src/geo.js'

const world=new World('Halcyon'),s=world.monastery(),land=new Land(world),space=new Space()
const q=basis(s.c,s.u)
function load(p){
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}
for(const f of s.parts){
  for(const p of f.p)load(p)
  if(f.abbey.centre)load(f.abbey.centre)
}
const close=(a,b,r=.005)=>assert.ok(Math.abs(a-b)<r,a+' differs from '+b)

test('all eight atlas views land on a dry route outside the walls, even with every door closed',()=>{
  const rows=world.heritageDestinations().filter(r=>r.feature.abbey)
  assert.equal(rows.length,8)
  for(const {p,feature:f} of rows){
    const start=chooseSpawn(world,8,p)
    assert.deepEqual(start.p,p)
    const y=space.ground(p)
    assert.ok(!space.solid(p,y,.35,1.76),f.id)
    assert.ok(!space.water(p,y),f.id)
    const road=s.links.find(g=>g.p.some((a,i)=>i&&dist(a,p)+dist(p,g.p[i-1])<dist(a,g.p[i-1])+.001))
    assert.ok(road,f.id)
    close(y,structureAt(road.structure,p))
  }
})

test('each tread, landing and bridge can be crossed in both directions without hitting the cliff or rails',()=>{
  for(const f of s.buildings)space.open.add(f.id)
  try{
    let seams=0
    for(const f of s.links)for(const ps of [f.p,[...f.p].reverse()]){
      let y,prev
      for(let i=1;i<ps.length;i++){
        const a=ps[i-1],b=ps[i],n=Math.ceil(dist(a,b)/.23),perp=normal(unit(sub(b,a)))
        if(load(a)!==load(b))seams++
        for(let j=0;j<=n;j++){
          const p=lerp(a,b,j/n),h=structureAt(f.structure,p),d=load(p)
          const level=space.ground(p,y??h)
          close(level,h,.115)
          assert.ok(!space.solid(p,level,.34,1.76)&&!space.water(p,level),f.id)
          if(prev){
            assert.ok(Math.abs(level-y)<.22)
            close(dist(space.move(prev,sub(p,prev),y,.34,1.76),p),0)
          }
          if(f.abbey.steps||['bridge','turn'].includes(f.abbey.kind)){
            assert.ok(surface(d.heights,d.origin,...p)<h+.06)
            if(j>0&&j<n)for(const x of [-.88,.88]){
              const side=add(p,perp,x)
              close(space.ground(side,h),h,.115)
              assert.ok(!space.solid(side,h,.32,1.76))
            }
          }
          prev=p;y=level
        }
      }
    }
    assert.ok(seams>0)
    // The cleft is just past the foot of the side stair. The far end
    // of the timber walk continues onto the chapel terrace.
    const p=q(53,15.7),d=load(p)
    assert.ok(space.ground(p)-surface(d.heights,d.origin,...p)>9)
    for(const p of [q(-18,21.89),q(27.9,2),q(58.62,4),q(73.32,1)])
      assert.ok(space.solid(p,space.ground(p),.34,1.75))
  }finally{space.open.clear()}
})

test('six doors and eleven furnished floors keep the use and level of their atlas buildings',()=>{
  const contents={church:'lectern',refectory:'table',library:'bookcase',cell:'pew',dormitory:'bed',guest:'bed'}
  let floors=0
  for(const f of s.buildings){
    const a=f.abbey,d=load(a.centre),room=d.rooms.find(r=>r.id===f.id)
    close(dist(room.door,a.door),0)
    close(room.y,f.structure.start)
    assert.equal(room.abbey,a.kind)
    const levels=+f.tags['building:levels']
    assert.equal(room.stairs?.levels||1,levels)
    for(let i=0;i<levels;i++){
      const level=i?upperRoom(room,i):room
      assert.ok(level.fittings.some(item=>item.type===contents[a.kind]),level.name)
      assert.equal(level.business,room.business)
      floors++
    }
  }
  assert.equal(floors,11)
})

test('the map and inspection panel agree on the ascent, surveyed flight and hermitage',()=>{
  const f=s.flightsDown[4],p=middle(...f.p)
  const a=inspect(world,p).abbey
  assert.equal(a.total,s.steps)
  assert.equal(a.flights,s.count)
  assert.equal(a.index,4)
  assert.equal(a.steps,+f.tags.step_count)
  close(a.ascent,s.distance)
  close(a.at,space.ground(p))
  close(inspect(world,s.cell.abbey.centre).abbey.ledge,s.ledge)
  const map=FieldMap.prototype.layers.call({},load(p).features)
  assert.ok(map.abbey.some(g=>g.id===f.id&&g.abbey.steps===a.steps))
  assert.ok(map.roads.some(r=>r.color==='#e7ae67'))
})

test('the bell tower and distant silhouette end at the mapped finial height',()=>{
  const p=s.bell.p[0],d=load(p),far=panorama(land,p,0)
  function top(data,stride,origin){
    let h=-Infinity
    for(let i=0;i<data.length;i+=stride){
      if(Math.abs(data[i]+origin[0]-p[0])<3.55&&Math.abs(data[i+2]+origin[1]-p[1])<3.55)
        h=Math.max(h,data[i+1])
    }
    return h
  }
  const y=s.summit+Number(s.bell.tags.height)
  close(top(d.base.data,STRIDE,d.origin),y)
  close(top(far.position,3,far.origin),y)
})
