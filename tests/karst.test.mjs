import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {karstIn} from '../Elsewhere/src/karst.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {inspect} from '../src/inspection.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'
import {tile,lerp,add} from '../src/geo.js'

const world=new World('Halcyon'),land=new Land(world),space=new Space()
const tour=world.karstDestinations(),site=karstIn(world,tour[0].feature.box)[0]
const load=p=>{
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
}

test('the exposed stream crosses sector edges at its surveyed height while the flooded conduit stays buried',()=>{
  for(const f of site.channels){
    let seams=0
    for(let i=1;i<f.p.length;i++){
      load(f.p[i])
      load(f.p[i-1])
      if(space.get(f.p[i])!==space.get(f.p[i-1]))seams++
      for(let j=0;j<8;j++){
        const p=lerp(f.p[i-1],f.p[i],j/8)
        load(p)
        const water=!!world.terrainAt(...p).water
        assert.equal(space.water(p),water)
        if(!f.tags.tunnel){
          assert.ok(water)
          assert.ok(!space.solid(p,space.height(p),.36))
          assert.ok(Math.abs(space.height(p)-world.groundAt(...p))<.05)
        }
      }
    }
    assert.ok(seams>=3)
  }
  const cave=site.channels[1],p=cave.p[cave.p.length>>1]
  assert.ok(!space.water(p))
  assert.ok(space.height(p)>world.riverProfile(cave.id).points[0].elevation+145)
  assert.ok(!space.get(p).channels.some(f=>f.tags.tunnel))
})

test('each spring and sink has an open mouth, a solid back and the same drainage survey as the atlas',()=>{
  const mouths=site.features.filter(f=>f.karst.stream)
  assert.equal(mouths.length,4)
  for(const f of mouths){
    const p=f.p[0],channel=site.channels.find(g=>g.id===f.karst.stream)
    const back=add(p,f.karst.axis,channel.width*.44)
    load(p);load(back)
    assert.ok(space.water(p))
    assert.ok(!space.solid(p,space.height(p),.4))
    assert.ok(space.solid(back,space.height(back),.4))
    assert.ok(!space.get(p).containers.some(c=>c.id===f.id))
    const survey=inspect(world,p)
    assert.equal(survey.karst.length,world.traceRiver(channel.id).metres)
    assert.equal(survey.karst.cave,world.riverProfile(site.channels[1].id).metres)
    assert.equal(survey.water.name,channel.tags.name)
    assert.ok(space.get(p).base.data.every(Number.isFinite))
  }
})

test('a distant summit retains its height and fluted silhouette across camera cells',()=>{
  const p=site.shapes[0].p
  const targets=new Map()
  for(const dx of [1080,1344]){
    const origin=panoramaOrigin(add(p,[1,0],dx))
    const mesh=panorama(land,origin,256),v=mesh.position
    assert.ok(mesh.indices.every(k=>k<v.length/3))
    let highest=0,count=0
    for(let j=0;j<v.length;j+=3){
      const x=v[j]+origin[0],z=v[j+2]+origin[1],h=v[j+1]
      if(Math.abs(x-p[0])>112||Math.abs(z-p[1])>112||x%16||z%16)continue
      highest=Math.max(h,highest)
      assert.ok(Math.abs(world.groundAt(x,z)-h)<.001)
      if(dx===1080)targets.set(x+'/'+z,h)
      else assert.equal(targets.get(x+'/'+z),h)
      count++
    }
    assert.ok(count>=180)
    assert.ok(Math.abs(highest-world.groundAt(...p))<2)
  }
})
