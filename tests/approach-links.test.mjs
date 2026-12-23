import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {centerBox,lerp} from '../src/geo.js'
import {cityAt} from '../src/regions.js'
import {roadDistrict,streetFixtures} from '../src/street-fixtures.js'
import {Land} from '../src/tiles.js'
import {STRIDE,T} from '../src/mesh.js'
import {assertNearReplay} from './mesh-replay.mjs'

function survey(world,p){
  const fs=world.query(centerBox(p,105),18)
  const paths=fs.filter(f=>f.kind==='line'&&f.tags.highway)
  return {world,paths,ids:new Map(fs.map(f=>[f.id,f]))}
}

test('signed approaches use the owning end of a link, including an unsplit section and a bridge approach',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.05})
  for(const [p,key,part,bulb,owner] of [
    [[-11082408.74,4213661.46],'p1/-706/268~p1/-707/269:0','/limit/0','/lamp/1/1','p1/-706/268'],
    [[-12170098.91,3330858.45],'p0/-228/62~p1/-774/212:0/part/0','/limit/0','/lamp/1/2','p0/-228/62'],
    [[-5607077.83,20327422.96],'p0/-104/380~p0/-105/381:235','','/lamp/1/8','p0/-105/381']
  ]){
    const tile=survey(world,p),id=key+part,light=tile.ids.get(key+bulb)
    const city=cityAt(world,owner,p)
    assert(city.center&&streetFixtures(tile,city))
    assert.equal(roadDistrict(tile,id,p),city)
    assert.equal(roadDistrict(tile,id+'/1/39/0',p),city)
    assert.equal(roadDistrict(tile,light.id,light.p[0]),city)
    assert.equal(tile.district,undefined)
    assert.equal(streetFixtures(tile),undefined)
  }
})

test('surveyed lamps on either side of the same town limit keep separate fittings in either query order',()=>{
  const world=new World('Survey-68203dcd',{cacheScale:.05}),p=[-7500755.15,-21898718.41]
  const tile=survey(world,p),source='p1/-478/-1394~p1/-478/-1395:51'
  const town=tile.ids.get(source+'/limit/1'),country=tile.ids.get(source+'/limit/0')
  const city=cityAt(world,'p1/-478/-1395',p)
  assert.equal(city.lang,'ru')
  assert.deepEqual(country.p.at(-1),town.p[0])
  const near=tile.ids.get(source+'/lamp/6/0'),outside=tile.ids.get(source+'/lamp/5/1')
  for(const paths of [tile.paths,tile.paths.slice().reverse()]){
    const t={...tile,paths}
    assert.equal(roadDistrict(t,town.id,p),city)
    assert.equal(roadDistrict(t,near.id,near.p[0]),city)
    assert.equal(roadDistrict(t,outside.id,outside.p[0]),null)
    assert.equal(roadDistrict(t,near.id,town.p[0]),null)
    assert.equal(roadDistrict(t,country.id,lerp(country.p.at(-2),country.p.at(-1),.5)),null)
  }
  for(const tags of [{bridge:'yes'},{tunnel:'yes'},{motorroad:'yes'},{highway:'footway'},{maxspeed:'80'}]){
    const f={...town,tags:{...town.tags,...tags}}
    assert.equal(roadDistrict({world,ids:new Map([[f.id,f]])},f.id,p),null)
  }
  const trunk={...town,tags:{...town.tags,highway:'trunk',maxspeed:'60'}}
  assert.equal(roadDistrict({world,ids:new Map([[trunk.id,trunk]])},trunk.id,p),city)
  // A slow link outside both settlement outlines cannot borrow the nearer one.
  const fake={...country,tags:town.tags}
  assert.equal(roadDistrict({world,ids:new Map([[fake.id,fake]])},fake.id,country.p[0]),null)
})

test('the unaddressed approach to بئر الجبل keeps its dark circuits and replays the local kerbs',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.06}))
  const i=-95127,j=26028,d=land.generate(i,j,0,'explore'),posts=d.solids.filter(s=>s.lamp)
  assert.equal(d.census,undefined)
  assert.equal(d.labels.length,0)
  assert.equal(posts.length,3)
  assert.equal(d.solids.filter(s=>s.r===.135&&s.h===8).length,4)
  for(const s of posts){
    assert.equal(s.r,.12)
    assert.equal(s.lamp.source,null)
    const skins=new Set()
    for(let i=s.lamp.base;i<s.lamp.base+s.lamp.n;i++)skins.add(d.base.data[i*STRIDE+8])
    assert(skins.has(T.brass)&&skins.has(T.enamel)&&skins.has(T.frosted)&&!skins.has(T.light))
  }
  // On both sides of the signed link the 177 mm cap shares a straight
  // edge with a 65 mm aggregate heel. There is no building to tag it.
  const a=d.near.data
  const span=j=>Math.hypot(a[j+3*STRIDE]-a[j],a[j+3*STRIDE+2]-a[j+2])
  let chalk=0,stone=0
  for(let i=0;i+7*STRIDE<a.length;i+=STRIDE){
    if(a[i+6]||a[i+7]||Math.abs(a[i+4])<.9||a[i+4*STRIDE+8]!==T.slab)continue
    if(Math.abs(span(i)-.177)>.001||Math.abs(span(i+4*STRIDE)-.065)>.001)continue
    if(a[i+8]===T.limewash)chalk++
    if(a[i+8]===T.slab)stone++
  }
  assert(chalk>40&&stone>40)
  assertNearReplay(land,i,j,d.near)
})
