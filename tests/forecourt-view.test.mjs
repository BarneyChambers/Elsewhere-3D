import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh} from 'three'
import {geometry} from '../src/actors.js'
import {dot,normal} from '../src/geo.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {objectTarget} from '../src/targeting.js'
import {islandViews,releaseIslands,syncIslands} from '../src/forecourt/view.js'
import {buildCabinet,cabinetCode} from '../src/forecourt/cabinets.js'
import {flat,world} from './fixture.mjs'
import {pumps} from './forecourt-fixture.mjs'

test('all three marques sit above the metal shell on both faces, in local coordinates at any origin',()=>{
  const origin=[-3721088,8773120],u=[.8,.6]
  for(const brand of [0,1,2])for(const pump of pumps(brand,origin,u)){
    const sign=pump.id.endsWith('/1')?1:-1
    const sizes=[]
    for(const simple of [false,true]){
      const counts=[]
      for(const code of [-1,0,1,2,107]){
        const m=new Batch(origin)
        buildCabinet(m,pump,code,simple)
        const {data,indices}=m.bake()
        assert.ok(data.every(Number.isFinite))
        assert.ok(indices.length&&indices.every(i=>i<data.length/STRIDE))
        counts.push(indices.length)
        for(let i=0;i<data.length;i+=STRIDE){
          const delta=[data[i],data[i+2]],height=data[i+1]
          assert.ok(height>=2.03&&height<=2.88)
          assert.ok(Math.abs(dot(delta,u)-3*sign)<.411)
          assert.ok(Math.abs(dot(delta,normal(u)))<.59)
        }
      }
      assert.equal(new Set(counts).size,counts.length)
      sizes.push(counts.at(-1))
    }
    assert.ok(sizes[1]<sizes[0]*.55)
  }
})

test('a live gauge distinguishes a whole can, a low reserve and empty, without a client guessing',()=>{
  const [pump]=pumps()
  const g={garages:{}}
  assert.equal(cabinetCode(g,pump),107)
  const stock=g.garages[pump.station]={fuel:44,repairs:2}
  const can=cabinetCode(g,pump)
  stock.fuel=43.99
  const low=cabinetCode(g,pump)
  assert.equal(can-low,64)
  stock.fuel=.3
  assert.equal(cabinetCode(g,pump),2)
  g.serverReplica=true
  assert.equal(cabinetCode(g,pump),-1)
  g.pumpReadings=new Set([pump.station])
  assert.equal(cabinetCode(g,pump),2)
})

test('both islands share one mesh, reuse the same stock band and release every replacement once',()=>{
  const d=flat(),g={garages:{}}
  d.fixtures=pumps()
  const tile={d,group:new Group(),islands:islandViews(d)}
  assert.equal(tile.islands.length,1)
  const [row]=tile.islands
  let bytes=0,bakes=0,disposed=0
  const make=batch=>{
    bakes++
    const mesh=new Mesh(geometry(batch))
    assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius))
    mesh.geometry.addEventListener('dispose',()=>disposed++)
    return mesh
  }
  const sync=(x,reduced=false)=>{
    bytes+=syncIslands(tile,g,[x,0],reduced,make)
    assert.equal(bytes,row.mesh?row.bytes:0)
    assert.equal(tile.group.children.length,row.mesh?1:0)
    assert.equal(bakes-disposed,row.mesh?1:0)
  }
  sync(87)
  assert.equal(bakes,0)
  sync(39.5)
  assert.equal(row.simple,true)
  const initial=bytes
  sync(37);sync(35);sync(33)
  assert.equal(bakes,1)
  sync(31)
  assert.equal(row.simple,false)
  assert.ok(bytes>initial)
  const stock=g.garages[row.id]={fuel:119,repairs:3}
  for(let i=0;i<200;i++)sync(5)
  assert.equal(bakes,2)
  stock.repairs--
  sync(3)
  assert.equal(bakes,3)
  assert.equal(row.code,106)
  sync(3,true)
  assert.equal(row.simple,true)
  assert.equal(row.code,106)
  sync(90)
  assert.equal(row.mesh.visible,false)
  sync(46)
  assert.equal(row.mesh.visible,true)
  assert.equal(bakes,4)
  bytes-=releaseIslands(tile)
  assert.equal(bytes,0)
  assert.equal(tile.group.children.length,0)
  assert.equal(disposed,bakes)
})

test('look up at either parts case within existing reach, never past a wall or at military pumps',()=>{
  const d=flat()
  d.fixtures=pumps()
  const g=world({mode:'explore'},d)
  for(const pump of d.fixtures){
    const sign=Math.sign(pump.p[0])
    const view={p:[0,.49],y:2.38,axis:[sign,0,0]}
    assert.ok(objectTarget(g,view,pump,'garage',3.1))
    assert.equal(objectTarget(g,view,pump,'garage',2.5),undefined)
    assert.equal(objectTarget(g,{...view,p:[0,.72]},pump,'garage',3.1),undefined)
    assert.equal(objectTarget(g,{...view,y:2.79},pump,'garage',3.1),undefined)
    const field={...pump,id:'mx/fuel/3/pump',station:'mx/fuel/3'}
    assert.equal(objectTarget(g,view,field,'garage',3.1),undefined)
    assert.equal(islandViews({fixtures:[field]}),undefined)
    const fence=flat(0,0,[{a:[sign,-.88],b:[sign,.88],r:.06,y:0,h:3}])
    const blocked=world({},fence)
    assert.equal(objectTarget(blocked,view,pump,'garage',3.1),undefined)
  }
})
