import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {STRIDE} from '../src/mesh.js'
import {FieldMap} from '../src/map.js'
import {chooseSpawn} from '../src/spawn.js'
import {inspect} from '../src/inspection.js'
import {panorama} from '../src/panorama.js'
import {add,dist,lerp,normal,sub,tile} from '../src/geo.js'

const world=new World('Halcyon'),s=world.ghostTown(),land=new Land(world),space=new Space()
function load(p){
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}
for(const f of s.parts){
  for(const p of f.p)load(p)
  if(f.ghost.centre)load(f.ghost.centre)
}
const close=(a,b,r=.005)=>assert.ok(Math.abs(a-b)<r,a+' differs from '+b)

test('the nine ghost town links are dry, outside closed doors and clear of debris',()=>{
  const stops=world.heritageDestinations().filter(row=>row.feature.ghost)
  assert.equal(stops.length,9)
  for(const {p,feature:f} of stops){
    const spawn=chooseSpawn(world,812,p)
    assert.deepEqual(spawn.p,p)
    const y=space.ground(p)
    close(y,world.groundAt(...p),.1)
    assert.ok(!space.water(p,y)&&!space.solid(p,y,.35,1.77),f.id)
  }
})

test('ruins have open thresholds and no invisible rooms, while the remaining buildings preserve their use',()=>{
  for(const f of s.buildings){
    const {centre,condition,door,u,kind}=f.ghost,y=f.structure.start
    const d=load(centre),room=d.rooms.find(r=>r.id===f.id),roofed=condition==='roofed'
    assert.equal(!!room,roofed)
    assert.equal(space.solid(door,y,.32,1.76),roofed)
    if(room){
      close(dist(room.door,door),0)
      close(room.y,y)
      assert.equal(room.ghost,kind)
      assert.equal(room.hall,'abandoned')
      assert.ok(!room.store&&!room.company&&!room.lamps.length)
      assert.ok(!d.fixtures.some(g=>g.room===room.id&&g.type==='water'))
      assert.ok(!d.spawns.some(g=>g.room===room.id||g.id===f.id+'/front'))
      const former={school:'pupilDesk',store:'counter',house:'shelf'}
      assert.ok(room.fittings.some(g=>g.type===former[kind]))
    }else{
      assert.ok(!d.doors.some(g=>g.id===f.id))
      close(space.ground(centre),y)
    }
    space.open.add(f.id)
    try{
      for(let j=-8;j<=8;j++)assert.ok(!space.solid(add(door,normal(u),j/5),y,.34,1.73),f.id)
    }finally{space.open.delete(f.id)}
  }
})

test('walk from the public road to every threshold and down all three benches across streamed sectors',()=>{
  for(const f of s.survivors)space.open.add(f.id)
  let seams=0
  try{
    for(const f of s.links)for(const ps of [f.p,[...f.p].reverse()]){
      let prior,prev
      for(let i=1;i<ps.length;i++){
        const a=ps[i-1],b=ps[i],n=Math.ceil(dist(a,b)/.29)
        if(load(a)!==load(b))seams++
        for(let j=0;j<=n;j++){
          const p=lerp(a,b,j/n),h=structureAt(f.structure,p)
          load(p)
          const y=space.ground(p,prior??h)
          close(y,h,f===s.approach?.32:.116)
          assert.ok(!space.solid(p,y,.34,1.72)&&!space.water(p,y),f.id)
          if(prev){
            close(prior,y,.126)
            close(dist(p,space.move(prev,sub(p,prev),prior,.34,1.72)),0)
          }
          prev=p;prior=y
        }
      }
    }
    assert.ok(seams>10)
    close(space.ground(s.workFace.p[0]),s.floor-s.depth)
  }finally{space.open.clear()}
})

test('survey, map and horizon distinguish a disused industrial site from a working settlement',()=>{
  const sample=inspect(world,s.mill.ghost.centre).ghost
  assert.equal(sample.ruins,s.ruins.length)
  assert.equal(sample.roofs,s.survivors.length)
  assert.equal(sample.closed,s.closed)
  assert.equal(sample.condition,'shell')
  assert.equal(sample.road,s.roadName)
  close(inspect(world,s.pit.ghost.centre).ghost.at,s.floor-s.depth)
  const sheet=FieldMap.prototype.layers.call({},load(s.loading.p[0]).features)
  assert.ok(sheet.ghosts.some(f=>f.id===s.tramway.id))
  assert.ok(sheet.roads.some(r=>r.broken))
  assert.ok(!sheet.shops.some(f=>f.ghost))
  const horizon=panorama(land,s.c,0)
  for(const f of [s.stack,s.tank]){
    const p=f.p[0],d=load(p),h=s.floor+Number(f.tags.height)
    function top(a,origin,stride){
      let high=-Infinity
      for(let i=0;i<a.length;i+=stride)
        if(Math.abs(a[i]+origin[0]-p[0])<5&&Math.abs(a[i+2]+origin[1]-p[1])<5)
          high=Math.max(high,a[i+1])
      return high
    }
    close(top(horizon.position,horizon.origin,3),h)
    close(top(d.base.data,d.origin,STRIDE),h,.011)
  }
})

test('former stone works have a separate resource history and an open central aisle',()=>{
  const w=new World('Arden'),site=w.ghostTown(),tiles=new Land(w),area=new Space()
  assert.equal(site.product,'granite')
  const {centre,door}=site.mill.ghost
  area.add(tiles.generate(...centre.map(tile),0))
  if(!area.get(door))area.add(tiles.generate(...door.map(tile),0))
  for(let i=0;i<=46;i++){
    const p=lerp(door,centre,i/46)
    assert.ok(!area.solid(p,area.ground(p),.35,1.77))
  }
  assert.equal(inspect(w,centre).ghost.product,site.product)
})
