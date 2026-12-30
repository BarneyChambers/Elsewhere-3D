import assert from 'node:assert/strict'
import test from 'node:test'
import {isDeepStrictEqual} from 'node:util'
import {World} from '../Elsewhere/src/world.js'
import {add} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {roadDistrict,streetFixtures} from '../src/street-fixtures.js'
import {lamp} from '../src/streets.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const approaches=[
  {lang:'ru',seed:'Survey-46bdcd92a884',road:'p0/164/-196/b123b18v~aba/s',p:[8759619,-10475876],x:68433,z:-81843,power:[false]},
  {lang:'ar',seed:'Survey-93f5637f3347',road:'p0/-101/-497/b9izfsj/s',p:[-5411699,-26545881],x:-42279,z:-207390,power:[true,false,false,true]}
]
const axis=[.6,-.8],pins=[-.72,-.4,.4,.72]
function verge(world,p,district){
  return {world,district,blocks:[],seed:42,solids:[],lights:[],base:new Batch(p),near:new Batch(p),
    h:()=>15,solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
}

for(const {lang,seed,road,p,x,z,power} of approaches){
  test(`${lang} approach hardware follows the road without assigning its town to an empty sector`,()=>{
    const w=new World(seed,{cacheScale:.06}),id=road+'/lamp/1/2'
    const open=verge(w,p,null),city=roadDistrict(open,id,p)
    assert.equal(city.lang,lang)
    assert.ok(city.center)
    const built=verge(w,p,city)
    for(const tile of [open,built]){
      lamp(tile,p,axis,id)
      const district=roadDistrict(tile,road,p)
      streetFixtures(tile,district).mast(tile,add(p,axis,9),axis,15,pins,district)
    }
    for(const name of ['base','near'])assert.deepEqual(open[name].bake(),built[name].bake())
    assert.deepEqual(open.solids,built.solids)
    assert.deepEqual(open.lights,built.lights)
    assert.equal(open.district,null)
    assert.equal(streetFixtures(open),undefined)
    assert.equal(roadDistrict(open,'country/road/14',p),null)
    assert.equal(roadDistrict(open,'',p),null)
    assert.equal(roadDistrict({...open,isles:true},id,p),null)
    const other={lang:'en'}
    assert.equal(roadDistrict({...open,district:other},id,p),other)
    assert.equal(streetFixtures(open,other),undefined)
  })

  test(`${lang} town lamps keep the same circuits and light positions outside the last block`,()=>{
    const land=new Land(new World(seed,{cacheScale:.06}))
    const d=land.generate(x,z,0,'explore'),posts=d.solids.filter(s=>s.lamp)
    assert.equal(d.census,undefined)
    assert.equal(d.labels.length,0)
    assert.deepEqual(posts.map(s=>!!s.lamp.source),power)
    assert.equal(d.lights.length,power.filter(Boolean).length)
    for(const s of posts){
      const {base,n,source,u}=s.lamp
      assert.equal(s.r,.12)
      const materials=new Set()
      for(let i=base;i<base+n;i++)materials.add(d.base.data[i*STRIDE+8])
      assert.equal(materials.has(T.light),!!source)
      assert.ok([...materials].some(t=>t!==T.metal&&t!==T.light))
      if(source){
        assert.deepEqual(source,{p:add(s.a,u,1.21),y:s.y+s.h+.07,kind:'lamp'})
        assert.ok(d.lights.includes(source))
      }
    }
    const coarse=land.generate(x,z,0,'explore','coarse')
    assert.ok(isDeepStrictEqual(coarse.base,d.base),'coarse mesh changed')
    assert.ok(land.w.home.id)
    assert.equal(d.districtRoot,land.w.home.id)
    assert.equal(coarse.districtRoot,d.districtRoot)
    assert.ok(!Object.hasOwn(d.near,'districtRoot'))
    assertNearReplay(land,x,z,d.near)
  })
}
