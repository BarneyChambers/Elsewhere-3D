import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fjordCoast,fjordSample} from '../Elsewhere/src/fjord.js'
import {buildFjord} from '../src/fjord.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'
import {add,centerBox,dist2,HALF,SIZE,surface,tile,tileAt} from '../src/geo.js'

const w=new World('Halcyon'),site=fjordCoast(w)
function details(p){
  const origin=p.map(v=>tile(v)*SIZE),key=tileAt(p)
  const base=new Batch(origin),near=new Batch(origin),solids=[],shadows=[]
  buildFjord({
    base,near,shadows,box:centerBox(origin,HALF),
    h:q=>fjordSample(site,...q)?.height||0,
    owns:q=>tileAt(q)===key,
    solid:(a,b,y,h,door,r)=>solids.push({a,b,y,h,r})
  },site)
  return {base:base.bake(),near:near.bake(),solids,shadows}
}

test('granite ribs, scree and wind-pruned spruce stay on their surveyed bank',()=>{
  const p=site.lookout
  const result=details(p),materials=new Set()
  for(const {data,indices} of [result.base,result.near]){
    assert.ok(indices.length&&indices.every(i=>i*STRIDE<data.length))
    assert.ok(data.every(Number.isFinite))
    for(let k=0;k<data.length;k+=STRIDE)materials.add(data[k+8])
  }
  for(const m of [T.leaf,T.bark,T.stone,T.weeds])assert.ok(materials.has(m))
  assert.ok(result.solids.length)
  for(const {a,y,h,r} of result.solids){
    assert.equal(tileAt(a),tileAt(p))
    assert.ok(dist2(a,p)>(6+r)**2)
    const q=fjordSample(site,...a)
    assert.ok(!q.water&&q.height===y&&h>0)
  }
  const next=details(add(p,site.u,128))
  assert.ok(next.shadows.length)
  assert.deepEqual(details(p),result)
  const water=details(site.axis[129])
  assert.equal(water.base.indices.length+water.near.indices.length,0)
  assert.equal(water.solids.length,0)
})

test('the generated walking surface preserves the lookout and the open inlet',()=>{
  const land=new Land(w),p=site.lookout
  const bank=land.generate(...p.map(tile),0)
  const eye=surface(bank.heights,bank.origin,...p)
  assert.ok(Math.abs(eye-fjordSample(site,...p).height)<.12)
  assert.ok(bank.solids.every(o=>dist2(o.a,p)>(2+o.r)**2))
  assert.ok(bank.base.data.some((v,i)=>i%STRIDE===8&&v===T.stone))
  const centre=site.axis[129],sea=land.generate(...centre.map(tile),0)
  assert.ok(Math.abs(surface(sea.heights,sea.origin,...centre))<.01)
})

test('the horizon preserves both snow-covered walls and the sea between them',()=>{
  const origin=panoramaOrigin(site.lookout),land=new Land(w)
  for(const res of [0,256]){
    const {position,colour,treeCount}=panorama(land,origin,res)
    const peaks=new Set()
    let surfaceCount=0
    for(let k=0;k<position.length/3;k+=3){
      const x=origin[0]+position[k*3],z=origin[1]+position[k*3+2]
      const y=position[k*3+1]+(res?0:.65)
      const q=fjordSample(site,x,z)
      if(!q)continue
      assert.ok(Math.abs(y-q.height)<.001)
      assert.equal(colour[k*4+3],q.water?1:0)
      if(q.water&&q.bank<0)surfaceCount++
      if(q.cover==='snow'&&y>630){
        assert.ok(colour[k*4]>210&&colour[k*4+2]>210)
        peaks.add(Math.sign((x-site.p[0])*site.v[0]+(z-site.p[1])*site.v[1]))
      }
    }
    assert.ok(peaks.has(-1)&&peaks.has(1))
    assert.ok(surfaceCount>60)
    assert.equal(treeCount,0)
  }
})
