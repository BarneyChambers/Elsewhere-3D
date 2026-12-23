import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {basis,centerBox,centroid,dot,inShape,normal,polygon,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {districtPalette} from '../src/district-palette.js'
import {cityRoof} from '../src/city-roofs.js'
import {roofHeight,roofClear} from '../src/roof-height.js'
import {extraction,plantRoom,plantSkyline} from '../src/works-roofs.js'

const top=178.347
const key=(x,y,z,c,kind)=>[x,y,z,c,kind].map(Math.fround).join('/')
function checkPlant(f,a,roof){
  const center=centroid(f.p),{foundry,...legacy}=roof.extraction
  const t=roof.extraction,stack=t.kind==='stack'
  assert.deepEqual(legacy,extraction(f,a,roof))
  const room={id:f.id,p:f.p,top,roof:{shape:roof.shell.shape,building:f.tags.building,
    height:f.tags['roof:height'],cover:roof.shell.cover}}
  const axis=basis(t.p,t.u)
  for(const u of [-.5,0,.5])for(const v of [-.5,-.25,0,.25,.5]){
    const p=axis(t.w*u,t.d*v),support=roofHeight(room,p)-top
    assert(support>=t.base-.001&&support<t.deck)
    assert(roofClear(room,p,0))
  }
  const draw=M=>{
    const tile={base:new M(center),near:new M(center)},reserved=[]
    plantRoom(tile,t,top,(...args)=>reserved.push(args))
    assert.deepEqual(reserved,[[t.p,t.u,t.w,t.d]])
    return tile
  }
  const tile=draw(Batch),layout=draw(BatchLayout)
  room.roofObstacles=[[t.p,t.u,t.w/2,t.d/2]]
  assert(!roofClear(room,t.p))
  const curb=sub(t.p,center),v=normal(t.u),base=[],near=[]
  let lights=0,peak=0
  for(const part of ['base','near']){
    const {data,indices}=tile[part].bake()
    assert.equal(layout[part].n,tile[part].n)
    assert.equal(layout[part].indices.length,indices.length)
    assert(data.every(Number.isFinite)&&indices.every(i=>i>=0&&i<tile[part].n))
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z,,,,,,skin,c]=data.subarray(i,i+STRIDE)
      const d=sub([x,z],curb)
      assert(Math.abs(dot(d,t.u))<=t.w/2+.001&&Math.abs(dot(d,v))<=t.d/2+.001,foundry.type)
      assert(y>=top+t.base-.001)
      peak=Math.max(peak,y)
      if(skin===T.red)lights++
      if(part==='base')base.push(key(x,y,z,c,skin===T.red||skin===T.tube?79:78))
    }
    if(part==='base')for(const i of indices)near.push(base[i])
  }
  assert.equal(lights,stack?16:0)
  assert(Math.abs(peak-top-t.deck-t.height-(stack?.104:0))<.001)

  // Simulate the shared skyline buffer. Identical corners reuse their
  // prior indices, and unrelated surfaces can already occupy positions.
  const seen=new Map(),points=new Map(),indices=[]
  const vertex=(...p)=>{
    const k=key(...p)
    if(!seen.has(k)){
      const i=points.size*3+17
      points.set(i,k);seen.set(k,i)
    }
    return seen.get(k)
  }
  plantSkyline(t,top,center,vertex,indices)
  assert.equal(indices.length,near.length)
  assert(indices.length<=660)
  for(let i=0;i<indices.length;i+=3){
    const triangle=indices.slice(i,i+3).map(k=>points.get(k))
    assert.equal(new Set(triangle).size,3)
    assert.deepEqual(triangle.sort(),near.slice(i,i+3).sort())
  }
  return foundry.type
}

test('plant footprints and beacons survive a swap between the municipal skyline and the roof',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.11})
  for(const [x,z,type] of [[-23094239,5437795,'brick'],[-15116062,-25885620,'concrete'],
    [-15115223,-25885678,'twin'],[-23094670,5437921,'lantern']]){
    const p=[x,z],f=world.query(centerBox(p,2),19).find(f=>f.kind==='area'&&f.tags.building&&inShape(p,f))
    const a=architecture(world,f),roof=cityRoof(f,centroid(f.p),a,massing(f).levels)
    assert.equal(checkPlant(f,a,roof),type)
  }
})

test('turned and reflected boiler houses keep the same curb and glass clearance as the plain shed',()=>{
  const p=[-566387.82,124998.319],q=basis(p,[.8,.6]),seen=new Set()
  for(const hand of [-1,1])for(const building of ['industrial','warehouse']){
    for(const shape of ['skillion','barrel','pointed-barrel','monitor','sawtooth']){
      const f=polygon('hall-'+shape,[[0,0],[34,0],[34,25],[0,25]].map(([x,z])=>q(x,hand*z)),
        {building,'roof:shape':shape,'roof:height':'4.35','roof:material':'metal'})
      const a=districtPalette({seed:306401,block:114,city:{lang:'ru'}},
        {region:'ru',district:'foundry',form:'works'},hand>0?'metal':'concrete')
      const roof=cityRoof(f,centroid(f.p),a,2)
      const ordinary=cityRoof(f,centroid(f.p),{...a,city:{lang:'en'}},2)
      assert(!ordinary.extraction?.foundry)
      if(!roof.extraction){assert(!ordinary.extraction);continue}
      assert.deepEqual(ordinary.extraction,extraction(f,a,roof))
      seen.add(checkPlant(f,a,roof))
    }
  }
  assert.deepEqual([...seen].sort(),['concrete','lantern','twin'])
})
