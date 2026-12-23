import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {centerBox,dist} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T,cross3,minus} from '../src/mesh.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {architecture,massing} from '../src/regions.js'
import {atticPlan,streetOrder} from '../src/russian-attics.js'
import {turretPlan,turretOutline,streetTurrets} from '../src/russian-turrets.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'

const quarter={region:'ru',district:'perimeter',form:'mansion'}
const house={quarter,seed:(9<<15)+823,block:332165,c:0xd4a595,tex:T.ashlar,trim:0xfff1dd,roof:0x3e5646}
const period=streetOrder(house,{year:1891})
const wall={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],index:0,len:18,cols:6,levels:4,top:13.52,gap:2.15}

test('period tent roofs take the end bays only where both the cornice and returns are clear',()=>{
  for(const change of [{levels:1},{index:2},{gap:2.03},{len:10,cols:3}])
    assert(!turretPlan(house,{...wall,...change},period))
  for(const change of [{form:'court'},{form:'merchant'},{region:'ar'},{district:'estate'}])
    assert(!turretPlan({...house,quarter:{...quarter,...change}},wall,period))
  for(const style of [streetOrder(house,{year:1839}),streetOrder(house,{year:1963}),streetOrder({...house,tex:T.siding},{year:1871})])
    assert(!turretPlan(house,wall,style))
  const modes=new Set()
  for(let seed=713;seed<4194304;seed+=6661){
    const h={...house,seed},g=turretPlan(h,wall,period)
    modes.add(g?.xs.length||0)
    if(!g)continue
    for(const x of g.xs){
      const free=Math.abs(x-wall.len/2)-g.half-(atticPlan(h,wall,period)?.span||0)*.5
      assert(free>.12&&x-g.half>.08&&x+g.half<wall.len-.08)
    }
  }
  assert.deepEqual([...modes].sort(),[0,1,2])
})

function valid(points,indices){
  assert(points.every(p=>p.every(Number.isFinite)))
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=indices.slice(i,i+3).map(k=>points[k])
    assert(Math.hypot(...cross3(minus(b,a),minus(c,a)))>1e-6)
  }
}

test('the metal folds are closed on both windings and keep clear of the surveyed roof and opposite projections',()=>{
  for(const sign of [1,-1])for(const year of [1855,1891]){
    const t=streetOrder(house,{year}),o=[16300788,-5019924]
    const w={...wall,q:(x,d=0)=>[o[0]+.8*x-sign*.6*d,o[1]+.6*x+sign*.8*d],u:[.8,.6],out:[-sign*.6,sign*.8]}
    const g=turretPlan(house,w,t)
    assert.equal(g.xs.length,2)
    assert.equal(g.ogee,year===1891)
    const draw=C=>{
      const tile={base:new C(o),near:new C(o)}
      streetTurrets(tile,house,w,t)
      return tile
    }
    const mesh=draw(Batch),layout=draw(BatchLayout)
    for(const key of ['base','near']){
      const {data,indices}=mesh[key].bake()
      assert.equal(layout[key].n,mesh[key].n)
      assert.equal(layout[key].indices.length,indices.length)
      const points=Array.from({length:mesh[key].n},(_,i)=>Array.from(data.slice(i*STRIDE,i*STRIDE+3)))
      valid(points,Array.from(indices))
      for(const [x,y,z] of points){
        const d=sign*(z*.8-x*.6)
        assert(d>0&&d<1.035&&y>=w.top-.172)
      }
    }
    const vertices=[],indices=[]
    turretOutline(house,w,t,w.top,o,(...p)=>vertices.push(p)-1,indices)
    assert.equal(vertices.length,38)
    valid(vertices,indices)
    for(let i=12;i<indices.length;i+=15){
      const [a,b,c]=indices.slice(i,i+3).map(j=>vertices[j])
      assert(cross3(minus(b,a),minus(c,a))[1]>0)
    }
  }
})

test('the two 1885 turrets in Липовский retain their eaves and crest through all three map scales',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.064}),land=new Land(world)
  const id='p1/1183/571/btwr5xc~aa/lot1-0',tile=land.generate(145151,70015,0,'explore')
  assert.deepEqual(land.generate(145151,70015,0,'explore','near'),tile.near)
  const room=tile.rooms.find(r=>r.id===id),box=centerBox(tile.origin,173)
  let last
  for(const z of [19,16,14]){
    const fs=streetFeatures(world,box,z),f=fs.find(x=>x.id===id),a=architecture(world,f)
    const {height,levels}=massing(f),w=outsideWall(f,0,levels,fs),t=streetOrder(a,fabricFor(f.tags))
    const g=turretPlan(a,w,t)
    assert.equal(t.year,1885)
    assert(g.ogee&&g.xs.length===2)
    const vertices=[],indices=[]
    districtOutline(f,a,room.y,height,levels,tile.origin,(...p)=>vertices.push(p)-1,indices,fs)
    assert(vertices.length>=38)
    if(last)assert.deepEqual({vertices,indices},last)
    else{
      const data=tile.base.data
      for(const [x,y,z] of vertices){
        let found=false
        for(let j=0;j<data.length;j+=STRIDE)
          if(Math.abs(data[j+1]-y)<.001&&dist([x,z],[data[j],data[j+2]])<.001){found=true;break}
        assert(found)
      }
      last={vertices,indices}
    }
  }
})
