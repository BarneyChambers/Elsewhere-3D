import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {districtFor} from '../Elsewhere/src/districts.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof,distantRoof,raisedRoof} from '../src/city-roofs.js'
import {Land} from '../src/tiles.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {centerBox,centroid,dist,segDist2,inShape,tile} from '../src/geo.js'

const cities=[['zh',70,-93],['ru',74,-25],['ar',-228,62]]

test('the same business district reaches the skyline, occupied top floor and breakable curtain wall',t=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world)
  const silhouettes=new Set()
  for(const [region,i,j] of cities){
    const town=site(world,0,i,j)
    const features=world.query(centerBox(town.p,400),19)
    const towers=features.filter(f=>f.id.startsWith(town.id+'/')&&districtFor(f.tags)?.form==='tower')
    assert(towers.length>=3)
    const styles=new Set()
    let inspected=false
    for(const f of towers){
      const p=centroid(f.p),a=architecture(world,f,p)
      const {levels,height}=massing(f)
      assert.equal(a.tex,T.curtain)
      assert.equal(a.glazed,true)
      assert.deepEqual(a.quarter,districtFor(f.tags))
      assert.equal(a.quarter.region,region)
      assert(levels>=20&&levels<=34)
      const plan=cityRoof(f,p,a,levels)
      assert(!plan.rise&&!plan.main&&!plan.utility)
      const {accent}=plan
      assert.equal(accent.region,region)
      styles.add(a.variant)
      const vertices=[],faces=[]
      distantRoof(accent,height,p,(x,y,z)=>vertices.push([x,y,z])-1,faces)
      for(const k of faces)assert(k>=0&&k<vertices.length)
      for(const [x,y,z] of vertices){
        assert(inShape([p[0]+x,p[1]+z],f),f.id+' crown over neighbouring roof')
        assert(y>=height&&y<height+60)
      }
      const crown={base:new Batch(p),near:new Batch(p)}
      raisedRoof(crown,accent,height)
      const {data}=crown.base.bake()
      const key=(x,y,z)=>[x,y,z].map(q=>Math.round(q*1e3)).join()
      const skin=new Set()
      for(let k=0;k<data.length;k+=STRIDE)skin.add(key(data[k],data[k+1],data[k+2]))
      // The horizon represents the aerial with two triangles. All other
      // layers must share their corners with the walkable sector.
      const envelope=vertices.slice(0,accent.bands.length*accent.sides)
      for(const v of envelope)assert(skin.has(key(...v.map(Math.fround))),f.id)
      if(levels<30||inspected)continue
      inspected=true
      silhouettes.add([accent.sides,...accent.bands.map(b=>b[1].toFixed(3))].join())
      const sector=land.generate(...p.map(tile),256)
      const room=sector.rooms.find(r=>r.id===f.id)
      assert.deepEqual(room.district,a.quarter)
      assert(Math.abs(room.top-room.y-height)<1e-7)
      const door=sector.doors.find(d=>d.id===f.id)
      assert(segDist2(door.p,door.a,door.b)<1e-8)
      assert(dist(door.p,features.find(b=>b.id===f.id+'/door').p[0])<.01)
      const {windows}=room.stairs
      assert.equal(windows.length,levels)
      const slots=new Set()
      for(const floor of windows.slice(1)){
        const cuts=floor.flat()
        assert(cuts.length>=12)
        for(const hole of cuts){
          assert(hole.w>2.7&&hole.h>2)
          assert(!slots.has(hole.slot))
          slots.add(hole.slot)
          for(let k=0;k<4;k++)assert.equal(sector.glass.data[(hole.slot+k)*STRIDE+8],T.officeGlass)
        }
      }
      const coarse=land.generate(...p.map(tile),256,'coarse')
      assert.deepEqual(coarse.detailLayout,[sector.near.data.length/STRIDE,sector.near.indices.length])
      assert.deepEqual(coarse.rooms.find(r=>r.id===f.id).stairs.windows,windows)
      t.diagnostic(town.name+' · '+towers.length+' towers · sampled '+levels+' storeys and '+slots.size+' upper panes')
    }
    assert(inspected&&styles.size>=2)
  }
  assert.equal(silhouettes.size,cities.length)
})
