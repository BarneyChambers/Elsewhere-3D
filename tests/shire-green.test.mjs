import test from 'node:test'
import assert from 'node:assert/strict'
import {shireGreen} from '../Elsewhere/src/shire-gardens.js'
import {greenFixture} from '../src/shire-green.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,dist,dot,GRID,HALF,rect,SIZE,sub,surface,tileAt,unit} from '../src/geo.js'
import {Space} from '../src/space.js'
import {restStep,sit,stand} from '../src/seating.js'

function village(){
  const axis=[1,0],c=[0,0],ps=rect(c,axis,36,36),out=[]
  const road={a:ps[0],b:ps[1],f:{tags:{highway:'residential'}}}
  shireGreen({c,id:'shire/green',ps,s:728,axis},{name:'Ashcombe'},ps,[road],()=>true,()=>road.f,out)
  return out
}

function green(Mesh=Batch,owns=()=>true){
  const heights=new Float32Array((GRID+1)**2)
  for(let k=0;k<heights.length;k++){
    const x=(k%(GRID+1))*SIZE/GRID-HALF,z=Math.floor(k/(GRID+1))*SIZE/GRID-HALF
    heights[k]=13+x*.037+z*.021
  }
  const origin=[0,0]
  const tile={origin,seed:731,key:tileAt(origin),heights,owns,
    base:new Mesh(origin),near:new Mesh(origin),features:village(),solids:[],labels:[],shadows:[],
    rooms:[],doors:[],wrecks:[],containers:[],fixtures:[],
    h:p=>surface(heights,origin,...p),
    label(p,u,y,w,h,text){this.labels.push(text)},
    solid(a,b,y,h,door=null,r=.055){this.solids.push({a,b,y,h,door,r})},
    obstacle(p,u,w,d,y,h){
      const shape=rect(p,u,w,d)
      for(let i=0;i<4;i++){
        this.solid(shape[i],shape[(i+1)%4],y,h)
        if(h<=1.25)this.solids.at(-1).shape=shape
      }
    }}
  for(const f of tile.features)greenFixture(tile,f)
  return tile
}

test('the ornamental village pump leaves the mapped walk clear and never offers water or loot',()=>{
  const d=green(),space=new Space()
  space.add(d)
  const pump=d.features.find(f=>f.shire?.kind==='pump'),p=pump.p[0]
  assert.equal(pump.tags.drinking_water,'no')
  assert.equal(d.containers.length,0)
  assert.ok(d.fixtures.every(f=>f.type==='seat'))
  assert.ok(d.labels.includes('NOT DRINKING WATER'))
  assert.ok(space.solid(p,space.height(p)))
  const [gate,goal]=d.features.find(f=>f.tags.highway==='footway').p
  assert.equal(space.solid(goal,space.height(goal)),false)
  assert.ok(dist(space.move(gate,sub(goal,gate),space.height(gate)),goal)<.0001)
  assert.equal(d.shadows.length,3)
})

test('both memorial seats face the pump and support the normal approach, sit and stand on sloping ground',()=>{
  const d=green(),space=new Space()
  space.add(d)
  assert.equal(d.fixtures.length,2)
  for(const seat of d.fixtures){
    const point=d.features.find(f=>f.id===seat.id)
    assert.equal(point.tags.amenity,'bench')
    assert.ok(dot(seat.front,unit(sub([0,0],seat.p)))>.999)
    assert.deepEqual(seat.p,point.p[0])
    assert.ok(Math.abs(seat.y-seat.floor-.492)<.00001)
    const p=add(seat.p,seat.front,1.41)
    const g={space,p,y:space.height(p),yaw:0,walkView:true,horde:{nearest:Infinity},stamina:30,
      energy:31,staminaLimit:100,mood:60,message:msg=>assert.fail(msg)}
    assert.ok(sit(g,seat))
    for(let i=0;i<124;i++)restStep(g,{},1/60)
    assert.equal(g.seat.phase,'idle')
    assert.equal(space.solid(g.p,g.y,.334),false)
    stand(g)
    for(let i=0;i<56&&g.seat;i++)restStep(g,{},1/60)
    assert.equal(g.seat,null)
    assert.ok(space.solid(seat.p,seat.floor,.33))
    assert.ok(g.energy>31)
  }
})

test('one sector owns the pump and benches, with identical details in the replay pass',()=>{
  const full=green(),layout=green(BatchLayout),neighbour=green(Batch,()=>false)
  assert.deepEqual(neighbour.fixtures,[])
  assert.deepEqual(neighbour.solids,[])
  assert.deepEqual(neighbour.shadows,[])
  assert.deepEqual(full.fixtures,layout.fixtures)
  assert.deepEqual(full.labels,layout.labels)
  assert.deepEqual(full.solids,layout.solids)
  const finishes=new Set()
  for(const pass of ['base','near']){
    assert.equal(neighbour[pass].n,0)
    assert.equal(full[pass].n,layout[pass].n)
    assert.equal(full[pass].indices.length,layout[pass].indices.length)
    const {data,indices}=full[pass].bake()
    assert.ok(data.every(Number.isFinite))
    assert.ok(indices.every(i=>i<full[pass].n))
    for(let k=8;k<data.length;k+=STRIDE)finishes.add(data[k])
  }
  for(const t of [T.limestone,T.dressedStone,T.metal,T.brass,T.pool,T.oakTread,T.banister])assert.ok(finishes.has(t))
})
