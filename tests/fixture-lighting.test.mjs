import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector4} from 'three'
import {dist2,dot,normal,sub} from '../src/geo.js'
import {LampPool} from '../src/local-lights.js'
import {unitAt} from '../src/room-power.js'
import {sample} from '../tools/interior-samples.js'
import {examples,replay} from '../tools/installed-study.mjs'

test('a private office does not hang a second ceiling globe inside a light panel or fan',()=>{
  let rooms=0
  for(let i=0;i<80;i++){
    const {room:r}=sample('office',i)
    for(const globe of r.luminaires.filter(l=>l.kind==='ceiling')){
      for(const p of r.office.panels){
        const delta=sub(globe.p,p),u=r.street.u
        assert(Math.abs(dot(delta,u))>.817||Math.abs(dot(delta,normal(u)))>.507,r.id+' lights collide')
      }
      assert(!r.office.fan||dist2(globe.p,r.office.fan)>1.15**2)
    }
    if(r.zones.some(z=>z.door))rooms++
  }
  assert(rooms>25)
})

test('record shelves, consoles and audio gear use bounded colour that follows the mains independently of room switches',async()=>{
  const {fixtureLights}=await import('../src/local-lights.js')
  const vectors=()=>({value:Array.from({length:6},()=>new Vector4())})
  const u={pools:vectors(),paintLight:vectors(),lampBounds:vectors(),day:{value:.36}}
  for(const key of ['record','controller','console','amplifier']){
    const {room:r}=replay(examples()[key])
    const accents=r.luminaires.filter(l=>l.kind==='accent')
    assert(accents.length>0&&accents.length<=2,key)
    assert(!accents.includes(r.primary))
    const g={p:accents[0].p,y:r.y,clock:103,mode:'survival',rules:{power:1},time:1}
    const lights=()=>{
      const items=[]
      fixtureLights(items,g,r)
      return items
    }
    assert(lights().some(l=>l.kind==='accent'&&l.fitting&&l.bounds===r.box))
    g.unlit={[r.id]:true}
    const dim=lights()
    assert(dim.length>0&&dim.every(l=>l.kind==='accent'&&l.ink))
    const pool=new LampPool()
    pool.write(u,dim,g,r.center)
    const color=u.paintLight.value[0]
    assert(color.w< -8,'marked as a close-range accent, inside a storey')
    assert.equal(u.pools.value.filter(v=>v.w>0).length,dim.length)
    assert(key==='record'?color.x>color.z:color.z>color.y,key)
    assert.equal(u.pools.value.length,6)
    g.clock=1500
    assert.deepEqual(lights(),[],'no light through an outage')
    g.time+=.5
    pool.write(u,lights(),g,r.center)
    assert(u.pools.value.every(v=>!v.w))
  }
})

test('the games lounge above the Blue Hour shop lights the framed prints and keeps its loose cushions off the floor',async()=>{
  const {readFileSync}=await import('node:fs')
  const {World}=await import('../Elsewhere/src/world.js')
  const {Game}=await import('../src/game.js')
  const {Land}=await import('../src/tiles.js')
  const {roomBatch}=await import('../src/interior.js')
  const {STRIDE}=await import('../src/mesh.js')
  const {tile}=await import('../src/geo.js')
  const {positionVisit,visitRun}=await import('../src/benchmark-camera.js')
  const start=JSON.parse(readFileSync(new URL('../assets/postcards/bluehour.json',import.meta.url)))
  const run=visitRun('gaming'),g=new Game(start,run)
  g.integrate(new Land(new World(run.seed)).generate(...start.p.map(tile),0))
  g.readyAtSpawn(false)
  positionVisit(g,'gaming')
  const r=g.room,u=unitAt(r,g.p)
  assert.equal(u.brief.activity,'gaming')
  const a=r.fittings.find(f=>f.gallery&&f.wing===u.unit)
  assert.equal(a.gallery.length,6)
  const installed=[],mesh=roomBatch(r,false,null,0,null,{installed})
  const pads=installed.filter(c=>c.selector==='installed.throwPillow')
  assert(pads.length>=3,'cushions on a three-seat sofa')
  const first=pads[0],v=mesh.data
  const uv=new Set(),normals=new Set()
  for(let i=first.first*STRIDE;i<(first.first+first.count)*STRIDE;i+=STRIDE){
    assert(v[i+1]>r.y+.24)
    uv.add(v[i+7].toFixed(3))
    normals.add(v[i+4].toFixed(3))
  }
  assert(uv.size>=7&&normals.size>=7,'vertical fabric grain and curved crown')
  const lights=r.luminaires.filter(l=>l.kind==='accent'&&l.circuit===u.unit)
  assert.equal(lights.length,2)
  for(const l of lights){
    const delta=sub(l.p,a.p)
    assert(Math.abs(dot(delta,normal(a.u))+a.d*.5)<.28)
    assert(Math.abs(dot(delta,a.u))<a.w/2)
    assert(l.h>a.h&&l.h<a.gallery[0].b)
  }
})
