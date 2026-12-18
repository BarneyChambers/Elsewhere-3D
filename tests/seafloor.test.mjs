import test from 'node:test'
import assert from 'node:assert/strict'
import {inspect} from '../src/inspection.js'
import {World} from '../Elsewhere/src/world.js'
import {oceanSection} from '../Elsewhere/src/geography.js'
import {Land,transferList} from '../src/tiles.js'
import {GRID,SIZE,HALF,surface,tile,centerBox} from '../src/geo.js'
import {Space} from '../src/space.js'
import {depthAt,immersion} from '../src/swim.js'

const world=new World('Halcyon')
const land=new Land(world)
const near=(x,y,tolerance=.001)=>assert.ok(Math.abs(x-y)<tolerance,x+' vs '+y)
function send(space,p,mode){
  const source=land.generate(...p.map(tile),0,mode)
  const transfers=transferList(source)
  assert.ok(source.seafloor instanceof Float32Array)
  assert.ok(transfers.includes(source.seafloor.buffer))
  const data=structuredClone(source,{transfer:transfers})
  assert.equal(source.seafloor.byteLength,0)
  space.add(data)
  return data
}
test('a transferred bed matches the atlas across a worker seam without changing the free surface',()=>{
  const p=[-565356,-2735650],space=new Space()
  const a=send(space,p,'coarse')
  const b=send(space,[p[0]+SIZE,p[1]])
  const stride=GRID+1
  assert.equal(a.seafloor.length,stride**2)
  for(let j=0;j<=GRID;j++){
    const q=[a.origin[0]+HALF,a.origin[1]-HALF+j*SIZE/GRID]
    assert.equal(a.seafloor[j*stride+GRID],b.seafloor[j*stride])
    near(a.seafloor[j*stride+GRID],world.seafloorAt(...q).elevation)
  }
  assert.ok(world.seafloorAt(...p).forms.includes('submarine-canyon'))
  near(space.bedHeight(p),world.seafloorAt(...p).elevation)
  assert.equal(space.height(p),0)
  assert.equal(depthAt(space,p),1)
  const swimmer={space,p,y:0,swimming:false,damp:0,immersion:0}
  near(immersion(swimmer,0),-.89)
  space.remove(a.key)
  assert.equal(space.bedHeight(p),undefined)
})

test('submerged casts stop on a real chimney even when both endpoints clear the surrounding floor',()=>{
  const mid=world.earth.ocean.at(oceanSection(world,0).centre,0)
  const site=world.hydrothermalVentsIn(centerBox(mid,180000))
    .find(s=>Math.abs(s.p[0]-tile(s.p[0])*SIZE)<HALF-14)
  const space=new Space(),p=site.p.map(x=>Math.round(x/2)*2),d=send(space,p)
  const [x,z]=p,h=space.bedHeight(p)
  near(h,world.seafloorAt(...p).elevation)
  assert.ok(space.solid(p,h-.3))
  assert.ok(!space.solid(p,h+.1))
  near(space.cast(p,h+3,p,h-2,0),.6)
  near(space.cast(p,h+3,p,h-2,.2),.56)
  const a=[x-12,z],b=[x+12,z],y=h-2
  assert.ok(space.bedHeight(a)<y&&space.bedHeight(b)<y)
  for(const [from,to] of [[a,b],[b,a]]){
    const hit=space.cast(from,y,to,y,0)
    assert.ok(hit>0&&hit<.5)
    near(surface(d.seafloor,d.origin,from[0]+(to[0]-from[0])*hit,z),y)
  }
  assert.equal(space.cast(a,0,b,0),1)
  space.remove(d.key)
  assert.equal(space.cast(a,y,b,y,0),1)
})

test('waders follow the measured bank until swimming and a surveyed coast opens the same profile',()=>{
  const space=new Space(),p=[338492,38544],d=send(space,p)
  const depth=world.seafloorAt(...p).depth
  assert.ok(depth>0&&depth<.1)
  near(depthAt(space,p),depth/.89)
  near(immersion({space,p,y:0,swimming:false,damp:0,immersion:0},0),-depth)
  assert.equal(depthAt(space,[338490,38544]),0)
  const deeper=[338510,38548]
  assert.equal(space.get(deeper),undefined)
  send(space,deeper)
  assert.equal(depthAt(space,deeper),1)
  const report=inspect(world,p)
  near(report.seafloor.depth,depth)
  near(report.seafloor.profile[64],-space.bedHeight(p))
  assert.ok(report.seafloor.profile.some(x=>x===null))
  assert.equal(space.get(p),d)
})
test('a canyon, fan, ridge, trench, volcanic track and vent are inspectable over the streamed terrain',()=>{
  const mid=world.earth.ocean.at(oceanSection(world,0).centre,0)
  const vent=world.hydrothermalVentsIn(centerBox(mid,180000))[0].p.map(x=>Math.round(x/2)*2)
  const space=new Space()
  for(const [form,p] of Object.entries({
    'submarine-canyon':[-565356,-2735650],'submarine-fan':[-2402764,-2735650],
    'mid-ocean-ridge':[-1931634,-2735650],'ocean-trench':[-235566,-2571512],
    'guyot':[-1884520,-2626224],'hydrothermal-vent':vent
  })){
    const d=send(space,p)
    const r=inspect(world,p)
    assert.ok(r.seafloor.forms.includes(form),form)
    near(r.seafloor.elevation,space.bedHeight(p))
    assert.equal(space.height(p),0)
    near(r.seafloor.profile[64],r.seafloor.depth)
    space.remove(d.key)
  }
})

test('terrain draws a depth dependent water column without lowering the sea or changing its material',async()=>{
  const {ground}=await import('../src/renderer.js')
  const {T}=await import('../src/mesh.js')
  for(const p of [[338492,38544],[-565356,-2735650]]){
    const d=send(new Space(),p),floor=ground(d)
    const {position,surfaceData}=floor.attributes
    let samples=0
    for(let i=0;i<d.seafloor.length;i++){
      if(!d.seafloor[i])continue
      const tag=surfaceData.getX(i)
      assert.equal(Math.floor(tag),T.grass)
      near(2**((tag-Math.floor(tag))*16)-1,-d.seafloor[i],.001-d.seafloor[i]*1e-5)
      near(position.getY(i),d.heights[i])
      samples++
    }
    assert.ok(samples>0)
    floor.dispose()
  }
})
