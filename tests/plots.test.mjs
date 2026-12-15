import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {T} from '../src/mesh.js'
import {contains,segDist2,lerp,width,tile} from '../src/geo.js'
import {gardenProps} from '../src/garden-props.js'

// A mix of houses, terraces, open land and shops, centred over a sector seam.
const center=[-3720922.7,8772737.3],world=new World('Hollow-18PWFT0')
const [x,y]=center.map(tile),land=new Land(world)
const features=new Map(world.query([center[0]-330,center[1]-330,center[0]+330,center[1]+330],19).map(f=>[f.id,f]))
const sectors=[land.generate(x,y,0),land.generate(x+1,y,0),land.generate(x,y+1,0),land.generate(x+1,y+1,0),land.generate(x-1,y,0)]

test('fences, porches and yard objects preserve the width of Elsewhere paths between doors and roads',()=>{
  const obstacles=sectors.flatMap(s=>s.solids.filter(p=>p.garden))
  const paths=sectors.flatMap(s=>s.doors.map(d=>features.get(d.id+'/access')).filter(Boolean))
  assert(obstacles.length>120&&paths.length>27)
  assert(paths.some(f=>f.tags.service==='driveway'))
  for(const f of paths){
    for(let k=1;k<f.p.length;k++){
      const a=f.p[k-1],b=f.p[k]
      for(let j=0;j<=25;j++){
        const p=lerp(a,b,j/25)
        for(const s of obstacles){
          if(Math.abs(s.a[0]-p[0])>8||Math.abs(s.a[1]-p[1])>8)continue
          assert(segDist2(p,s.a,s.b)>=(width(f.tags)*.5+s.r)**2,f.id)
        }
      }
    }
  }
})
test('yard contents have independent save keys and repeat for the same seed',()=>{
  const all=sectors.flatMap(s=>s.containers).map(c=>c.id)
  assert.equal(new Set(all).size,all.length)
  const props=new Set(sectors.flatMap(s=>s.scenery.map(p=>p.key)))
  for(const key of ['planter','shed','picnic','barrow','swing','tent'])assert(props.has(key),key)
  const [,height]=gardenProps.planter
  for(const d of sectors)for(const box of d.scenery)if(box.key==='planter'){
    const edge=d.solids.find(s=>s.shape&&s.h===height&&Math.abs(s.y-box.y)<.02&&contains(box.p,s.shape))
    assert(edge,'the window box has a footprint at sill height')
    assert(Math.abs(edge.y+edge.h-(box.y+height-.012))<.001)
  }
  const again=new Land(new World('Hollow-18PWFT0')).generate(x,y,0)
  assert.deepEqual(again.scenery,sectors[0].scenery)
  assert.deepEqual(again.containers,sectors[0].containers)
})
test('the exterior material choices follow the mapped construction types',()=>{
  const ids=new Set()
  for(const {base,near} of sectors){
    for(const mesh of [base,near]){
      assert(mesh.data.every(Number.isFinite))
      for(let i=8;i<mesh.data.length;i+=10)ids.add(mesh.data[i])
    }
  }
  for(const mat of [T.brick,T.seam,T.siding,T.clay,T.fence,T.hedge,T.louver,T.bill])assert(ids.has(mat),String(mat))
})
