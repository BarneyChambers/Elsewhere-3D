import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {HALF,SIZE,GRID,tile} from '../src/geo.js'
import {inspect} from '../src/inspection.js'
import {paintFormations} from '../src/geomorphology.js'
import {mats,groundInk} from '../src/ground.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'
import {formationCards} from '../tools/formation-guide.mjs'
import {landformAlbum,surveyStart} from '../src/formation-cards.js'

// Use stable addresses here, not a search whose results could silently
// change. Terrain is produced by the shipped generator and sector builder.
const visits=[
  ['barchan-dune',-589272,801322],['parabolic-dune',-465378,852586],
  ['transverse-dune',-572177,623372],['longitudinal-dune',-741271,1450693],
  ['star-dune',-599816,463404],['reversing-dune',-515035,768270],
  ['deflation-basin',-525088,1231460],['yardang',-873029,1088230]
]
const node=(d,x,z)=>d.heights[x+z*(GRID+1)]
const step=SIZE/GRID

test('the eight wind surveys agree with playable triangles across sectors, visits and worker transfers',()=>{
  const w=new World('Halcyon',{cacheScale:.2}),land=new Land(w)
  for(const [model,x,z] of visits){
    const p=[x,z],i=tile(x),j=tile(z),space=new Space()
    const site=w.formationAt(x,z)
    assert.equal(site?.model,model)
    const original=land.generate(i,j,0)
    const left=structuredClone(original,{transfer:transferList(original)}),right=land.generate(i+1,j,0)
    assert.ok(left.features.some(f=>f.formation?.id===site.id&&f.formation.part==='site'),model)
    assert.equal(left.formations[0].id,site.id)
    for(let k=0;k<=GRID;k++)assert.equal(node(left,GRID,k),node(right,0,k),model)
    space.add(right)
    space.add(left)
    for(let v=0;v<GRID;v+=4)for(let u=0;u<GRID;u+=4){
      const q=[left.origin[0]-HALF+u*step,left.origin[1]-HALF+v*step]
      const h=node(left,u,v)
      assert.ok(Number.isFinite(h))
      assert.ok(Math.abs(h-w.groundAt(...q))<.003,model+' '+q)
      assert.equal(space.ground(q),h)
      assert.equal(space.water(q,h),false)
    }
    const y=space.ground(p)
    assert.ok(!space.solid(p,y))
    assert.ok(Math.abs(space.move(p,[.6,0],y)[0]-x-.6)<1e-5)
    const report=inspect(w,p).formation
    assert.equal(report.id,site.id)
    assert.equal(report.material,w.terrainAt(x,z).material)
    space.remove(left.key)
    assert.ok(!space.get(p))
    w.clear()
    const replay=new Land(w).generate(i,j,0,'coarse')
    assert.deepEqual(replay.heights,left.heights)
    assert.deepEqual(replay.formations,left.formations)
  }
})

test('wind masks preserve direction and occlusion in both resolutions, without painting over roads',()=>{
  const w=new World('Halcyon')
  for(const [model,x,z] of visits){
    const p=[x,z],s=w.formationAt(...p),d={origin:p,formations:[s],terrainMaterials:0}
    const masks=[128,256].map(res=>{
      const mask=new Uint8Array(4*res*res)
      for(let k=0;k<mask.length;k+=4)mask.set([groundInk(mats.leaves),155,128,255],k)
      mask[0]=groundInk(mats.paving)
      paintFormations(mask,res,d,mats)
      assert.equal(mask[0],groundInk(mats.paving))
      assert.ok(d.terrainMaterials)
      return mask
    })
    let changed=0
    for(let j=1;j<128;j++)for(let i=1;i<128;i++){
      const k=4*(i+j*128),a=4*(2*i+2*j*256)
      for(let c=0;c<4;c++)assert.equal(masks[0][k+c],masks[1][a+c],model)
      if(masks[0][k]===groundInk(mats.leaves))continue
      changed++
      assert.ok(masks[0][k+1]<192)
      if(masks[0][k+3]===2)assert.equal(masks[0][k+2]>>3,Math.round(Math.atan2(s.axis[1],s.axis[0])*16/Math.PI)&31)
    }
    assert.ok(changed>1200,model)
  }
})

test('the flight panorama and the postcards resolve the same survey and share its relief',()=>{
  const cards=formationCards('aeolian'),w=new World('Halcyon'),land=new Land(w)
  for(const [model,x,z] of visits){
    const t=cards.find(t=>t.model===model)
    assert.deepEqual(surveyStart(t,false).point,[x,z])
    assert.ok(Number.isFinite(surveyStart(t,true).view.alt))
    assert.ok(landformAlbum(cards,model,true).includes('surveyVisit:'+model))
    assert.ok(landformAlbum(cards,model,true).includes('surveyFly:'+model))
    assert.equal(t.id,w.formationAt(x,z).id)
    assert.ok(Math.abs(t.rows[48][0]-w.groundAt(x,z))<.006)
  }
  const s=w.formationAt(-599816,463404)
  for(const res of [0,256]){
    const origin=panoramaOrigin(s.p),m=panorama(land,origin,res)
    let count=0,peak=0
    for(let k=0;k<m.position.length;k+=3){
      const x=m.position[k]+origin[0],z=m.position[k+2]+origin[1]
      if(Math.hypot(x-s.p[0],z-s.p[1])>s.radius*.5)continue
      assert.equal(m.colour[k/3*4+3],181)
      const elevation=m.position[k+1]+(res?0:.65)
      assert.ok(Math.abs(elevation-w.groundAt(x,z))<.01)
      peak=Math.max(peak,elevation)
      count++
    }
    assert.ok(count>12&&peak>s.level+.72*s.h)
    assert.ok(m.indices.every(i=>i*3<m.position.length))
  }
})
