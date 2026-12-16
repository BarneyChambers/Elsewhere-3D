import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {sedimentCoast} from '../Elsewhere/src/sediment.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {inspect} from '../src/inspection.js'
import {encounters} from '../src/habitats.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'
import {tile,surface,add,HALF,SIZE,lerp,inside} from '../src/geo.js'

const w=new World('Halcyon'),s=sedimentCoast(w)
const land=new Land(w),space=new Space()
function load(p){
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}

test('all shoreline destinations share the water mask, source elevations and field survey',()=>{
  for(const f of [...s.deposits.map(d=>d.land),s.lagoon,s.apex,...s.arms]){
    const p=f.focus||f.p[f.p.length>>1],d=load(p),survey=inspect(w,p)
    const water=f.kind!=='area'
    const i=Math.round(p[0]-d.origin[0])+HALF,j=Math.round(p[1]-d.origin[1])+HALF
    assert.equal(space.water(p),water)
    assert.equal(!!d.shore?.[i+j*SIZE],water)
    assert.ok(Math.abs(w.groundAt(...p)-space.height(p))<.05)
    assert.ok(!space.solid(p,space.height(p),.36))
    assert.ok(!d.containers.some(c=>c.id===f.id))
    const record=d.features.find(g=>g.id===f.id)
    assert.deepEqual(record.delta,f.delta)
    assert.equal(survey.coast.name,s.name)
    assert.equal(survey.coast.arms,s.arms.length)
    assert.equal(survey.coast.bars,3)
    if(!water){
      for(let day=0;day<12;day++)assert.ok(encounters(d,day,false).every(a=>a.kind==='hooded-crow'))
      assert.ok(d.near.data.length>0)
      assert.ok(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite))
      const sandy=f.delta.kind==='barrier'
      assert.equal(survey.coast.kind,sandy?'dune':'levee')
      assert.equal(survey.coast.span,f.delta.span)
      const cover=surface(d.cover,d.origin,...p)
      assert.ok(sandy?cover<4:Math.abs(cover-128)<10)
    }else if(f.kind==='line'){
      assert.equal(survey.coast.ref,f.delta.ref)
      assert.equal(survey.coast.percent,f.delta.percent)
      assert.equal(survey.coast.span,w.riverProfile(f.id).metres)
      assert.equal(survey.water.elevation,0)
    }else assert.equal(survey.coast.kind,f.delta.kind)
  }
})

test('each tidal arm opens from the river at sea level for swimmers and the navigation mask',()=>{
  for(const f of s.arms){
    const [a,b]=f.p
    for(let j=0;j<=20;j++){
      const p=lerp(a,b,j/20),q=p.map(Math.round),d=load(q)
      load(p)
      const x=q[0]-d.origin[0]+HALF,z=q[1]-d.origin[1]+HALF
      assert.ok(space.water(p),f.id+' closed at '+p)
      assert.ok(Math.abs(space.height(p))<.05,f.id+' changed height at '+p)
      assert.ok(d.shore[x+z*SIZE],f.id+' chart gap at '+p)
    }
  }
})

test('one channel crosses multiple sectors without a dry sill and a cross-section reaches dry sand',()=>{
  let seams=0,prev
  for(const [i,b] of s.main.p.entries()){
    if(!i)continue
    const a=s.main.p[i-1]
    for(let j=0;j<4;j++){
      const p=lerp(a,b,j/4),d=load(p)
      if(prev&&prev!==d)seams++
      prev=d
      assert.ok(space.water(p))
      assert.ok(space.height(p)<.05)
      assert.ok(!space.solid(p,space.height(p),.36))
    }
  }
  assert.ok(seams>15)
  const bar=s.deposits.filter(d=>d.barrier)[1]
  const y=bar.land.focus
  const width=Math.max(...bar.rows.map(r=>r[2]))
  for(const k of [-1.3,-.75,-.3,0,.3,.75,1.3]){
    const p=add(y,s.u,k*width)
    load(p)
    assert.equal(space.water(p),Math.abs(k)>1)
    assert.equal(space.water(p),w.terrainAt(...p).ocean)
    if(Math.abs(k)<.7)assert.ok(space.height(p)>2)
  }
})

test('the horizon retains exposed islands beyond the camera chart without a forest over the dunes',()=>{
  const bar=s.deposits.filter(d=>d.barrier)[1]
  for(const p of [s.p,s.lagoon.p[0],bar.land.focus]){
    const origin=panoramaOrigin(p),mesh=panorama(land,origin,256)
    if(p!==s.p)assert.equal(mesh.treeCount,0)
    let dry=0,far=0
    for(let i=0;i<mesh.position.length/3;i++){
      const k=mesh.colour[i*4+3]
      if(k>1)continue
      const dx=mesh.position[i*3],dz=mesh.position[i*3+2],q=[origin[0]+dx,origin[1]+dz]
      if(!inside(q,s.box))continue
      const t=w.terrainAt(...q)
      if(!t.delta||t.elevation<2)continue
      assert.equal(k,0)
      const y=mesh.position[i*3+1]
      assert.ok(y>=1)
      if(Math.max(Math.abs(dx),Math.abs(dz))>mesh.span/2){
        assert.ok(Math.abs(y-t.elevation)<.01)
        far++
      }
      dry++
    }
    assert.ok(dry>1100&&far>250)
  }
})
