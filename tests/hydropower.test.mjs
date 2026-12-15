import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {inspect} from '../src/inspection.js'
import {panorama} from '../src/panorama.js'
import {add,basis,dist,lerp,tile} from '../src/geo.js'

function valley(seed){
  const w=new World(seed),s=w.hydroStation(),q=basis(s.c,s.u)
  const land=new Land(w),space=new Space()
  const load=p=>{
    if(!space.get(p))space.add(land.generate(...p.map(tile),0))
    return space.get(p)
  }
  return {w,s,q,land,space,load}
}

const home=valley('Halcyon')

test('a dry crest and intake walk meet the graded road and all three floors of the turbine hall',()=>{
  for(const {s,load,space} of [home,valley('Cambridge')]){
    const paths=s.parts.filter(f=>f.tags.highway)
    for(const f of paths)for(const p of f.p)load(p)
    load(s.hall.hydro.centre)
    space.open.add(s.hall.id)
    for(const f of paths){
      const drive=f.tags.highway==='service'
      for(let i=1;i<f.p.length;i++){
        const a=f.p[i-1],b=f.p[i],n=Math.ceil(dist(a,b))
        for(let j=0;j<=n;j++){
          const p=lerp(a,b,j/n)
          load(p)
          const h=space.height(p)
          assert.equal(space.water(p),false,f.id)
          assert.ok(Math.abs(h-structureAt(f.structure,p))<.095,f.id)
          assert.equal(space.solid(p,h,drive?1.33:.36,drive?3.52:1.78),false,f.id)
        }
      }
    }
    const room=space.room(s.hall.hydro.centre)
    assert.equal(room.hall,'turbines')
    assert.equal(room.stairs.levels,3)
    assert.ok(dist(room.door,s.hall.hydro.door)<.01)
    assert.equal(room.y,s.hall.structure.start)
    for(let i=0;i<3;i++){
      const floor=space.level(room,i)
      const machines=floor.fittings.filter(f=>f.type==='alternator')
      assert.equal(machines.length,i?0:s.parts.filter(f=>f.hydro.kind==='penstock').length)
      assert.ok(floor.fittings.some(f=>f.type==='desk'||f.type==='bench'))
    }
  }
})

test('the intake opens onto the elevated deck and water stays at its own level on either side',()=>{
  const {w,s,q,load,space}=home
  for(const p of [q(0,-45),q(0,33),q(43,72)]){
    load(p)
    assert.equal(space.water(p),true)
    assert.ok(Math.abs(space.height(p)-w.watercourseAt(...p).elevation)<.08)
  }
  const walk=s.catwalk.p.at(-1)
  for(const dx of [-1,1]){
    for(let i=0;i<=17;i++){
      const p=add(add(walk,s.u,i*.51*dx),s.v,-.49)
      load(p)
      assert.ok(!space.water(p))
      assert.equal(space.height(p),s.crest)
      assert.ok(!space.solid(p,s.crest,.32,1.85))
    }
  }
  const d=load(s.c)
  assert.ok(d.features.find(f=>f.id===s.id&&f.hydro.kind==='dam'))
  assert.ok(space.solid(q(0,4.17),s.crest,.36,1.76))
  assert.ok(!space.solid(s.c,s.crest,1.22,3.66))
  const reading=inspect(w,s.c)
  assert.equal(reading.hydro.head,s.head)
  assert.equal(reading.features[0].id,s.id)
  assert.equal(inspect(w,s.hall.hydro.centre).hydro.kind,'hall')
})

test('the spillway gantry and dam remain in the horizon geometry at both resolutions',()=>{
  const {land,s}=home
  for(const res of [0,1024]){
    const v=panorama(land,s.c,res)
    assert.ok(v.position.every(Number.isFinite))
    assert.ok(v.indices.every(i=>i<v.position.length/3))
    let gantry=false
    for(let i=0;i<v.position.length;i+=3){
      if(Math.hypot(v.position[i],v.position[i+2])<14&&v.position[i+1]>s.crest+5.3)gantry=true
    }
    assert.ok(gantry)
  }
})
