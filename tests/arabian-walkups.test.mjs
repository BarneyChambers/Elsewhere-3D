import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,bounds,centerBox,centroid,dir,dot,normal} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {streetFeatures} from '../src/street-lots.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof} from '../src/city-roofs.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {applyWindows,windowStyles} from '../src/horizon-windows.js'
import {courtFinish} from '../src/arabian-bays.js'
import {onGallery,walkupBays,walkupFront,walkupOutline} from '../src/arabian-walkups.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[19720801.041,-9951561.195],key=(x,y,z)=>[x,y,z].map(Math.fround).join()

function site(phase,city={},hand=1,gap=2.15){
  const seed=(phase<<12)+71,cols=[3,6,8,7][phase],levels=phase+3
  const a={quarter:{region:'ar',district:'courts',form:'walkup'},city,seed,
    block:123635,variant:phase,trim:0xfff1ce,ink:0x764938}
  const u=dir(phase*.863+.312),out=normal(u).map(x=>hand*x)
  const q=(x,z=0)=>add(add(origin,u,x),out,z)
  const y=356.238,dy=3.04+phase*.084,top=y+levels*dy,len=cols*2.873
  const w={q,u,out,gap,levels,cols,len,y,dy,top,index:0}
  return {a,w,plan:walkupBays(a,w,courtFinish(a))}
}

function projection(w,plan){
  const vertices=[],indices=[]
  const point=(x,z,y,c,m=78,code)=>{
    const p=w.q(x,z)
    return vertices.push([p[0]-origin[0],y,p[1]-origin[1],c,m,code])-1
  }
  const face=(...ids)=>indices.push(...ids)
  walkupOutline(w,plan,point,face)
  assert(vertices.length<=18&&indices.every(i=>i>=0&&i<vertices.length))
  const panes=vertices.filter(v=>v[5]!==undefined),slope=new Int8Array(panes.length*4)
  applyWindows(slope,panes.flatMap((p,i)=>[i,p[5]]))
  assert.equal(panes.length,plan.bays.length*6)
  for(const [i,p] of panes.entries()){
    const [x,y,n,style]=slope.subarray(4*i,4*i+4),b=plan.bays[Math.floor(i/6)]
    assert.equal(x,i%6<3?b.first:b.end)
    assert.equal(y,Math.round((p[1]-w.y)*8/w.dy))
    assert.equal(n,w.levels)
    assert.equal(Math.floor(-style/8),windowStyles.balcony)
    assert.equal(p[4],2)
  }
  return vertices
}

test('paired loggias keep clear of the widest real window cuts and neighbouring walls',()=>{
  for(let phase=0;phase<4;phase++)for(const hand of [-1,1])for(const gap of [.858,2.15]){
    for(const city of [{hot:true},{frozen:true},{}]){
      const {w,plan}=site(phase,city,hand,gap)
      const {len,levels,dy,top,y,cols}=w,step=len/cols
      const t={base:new Batch(origin),near:new Batch(origin)}
      const layout={base:new BatchLayout(origin),near:new BatchLayout(origin)}
      for(const tile of [t,layout])walkupFront(tile,w,plan)
      const vertices=new Set()
      let high=-Infinity
      for(const layer of ['base','near']){
        const {data,indices}=t[layer].bake(),local=[]
        assert.equal(t[layer].n,layout[layer].n)
        assert.equal(indices.length,layout[layer].indices.length)
        assert(indices.every(i=>i<t[layer].n)&&data.every(Number.isFinite))
        for(let i=0;i<data.length;i+=STRIDE){
          const p=[data[i],data[i+2]],h=data[i+1],x=dot(p,w.u),d=dot(p,w.out)
          assert(x>.06&&x<len-.06&&d>=-len*2**-22&&d<gap)
          assert(h>y+dy+.15&&h<top+2.25)
          if(h>top)assert(d>.456)
          if(data[i+8]===T.fret)assert(data[i+7]>=0&&data[i+7]<=1)
          if(layer==='base')vertices.add(key(p[0],h,p[1]))
          high=Math.max(high,h)
          local.push([x,h])
        }
        for(let i=0;i<indices.length;i+=3){
          const [l,b,r,h]=bounds([local[indices[i]],local[indices[i+1]],local[indices[i+2]]])
          for(let level=1;level<levels;level++){
            const sill=y+level*dy+.81
            if(h<=sill||b>=sill+1.7)continue
            for(let col=0;col<cols;col++)assert(r<=col*step+.25||l>=(col+1)*step-.25)
          }
        }
      }
      const far=projection(w,plan)
      assert(far.every(v=>vertices.has(key(...v))))
      assert.equal(Math.fround(Math.max(...far.map(p=>p[1]))),high)
      assert.equal(high>top,!!phase&&gap>1)
    }
  }
})

test('the short stack steps back and the rooftop stays free on pitched and inhabited roofs',()=>{
  const {a,w,plan}=site(3,{hot:true}),finish=courtFinish(a)
  const [main,small]=plan.bays
  assert(small.high<main.high&&small.d<main.d&&small.end<main.first)
  assert(!onGallery(plan.bays,{level:0,k:main.first}))
  assert(!onGallery(plan.bays,{level:small.last+1,k:small.first}))
  assert(onGallery(plan.bays,{level:main.last,k:main.end-1}))
  const ridge=site(3,{frozen:true}).plan.bays[0].roof
  assert(ridge[1][1]>ridge[0][1]&&main.roof[1][1]<main.roof[0][1])
  for(const fields of [{pitched:true},{fabric:{plan:'inherited'}}]){
    assert(!walkupBays(a,{...w,...fields},finish).bays[0].roof)
  }
  for(const fields of [{index:1},{store:true},{gap:.84},{levels:2},{levels:7},{cols:2}]){
    assert(!walkupBays(a,{...w,...fields},finish))
  }
  for(const fields of [{form:'office'},{district:'coastal'},{region:'zh'}]){
    assert(!walkupBays({...a,quarter:{...a.quarter,...fields}},w,finish))
  }
})

test('a six-storey courtyard keeps its front door, thirty upstairs panes and rooftop access in all surveys',()=>{
  const world=new World('Elsewhere',{cacheScale:.071}),land=new Land(world)
  const i=154069,j=-77747,id='p0/369/-186/brzhl8b~aa/lot1-2'
  const tile=land.generate(i,j,0,'explore'),room=tile.rooms.find(r=>r.id===id)
  const door=tile.doors.find(d=>d.id===id),box=centerBox(add(tile.origin,[64,64]),189)
  const street=new Set(),{data}=tile.base
  for(let k=0;k<data.length;k+=STRIDE)street.add(key(data[k],data[k+1],data[k+2]))
  let previous
  for(const z of [14,16,19]){
    const fs=streetFeatures(world,box,z),f=fs.find(g=>g.id===id)
    const a=architecture(world,f),{height,levels}=massing(f),far=[],indices=[]
    const plan=cityRoof(f,centroid(f.p),a,levels)
    assert.equal(f.p.length,8)
    assert.equal(levels,6)
    districtOutline(f,a,room.y,height,levels,tile.origin,(...p)=>far.push(p)-1,indices,fs,plan)
    assert.equal(far.filter(p=>p[5]).length,12)
    assert(far.every(p=>street.has(key(...p))))
    assert(indices.length&&indices.every(t=>t>=0&&t<far.length))
    if(previous)assert.deepEqual(far,previous)
    previous=far
    if(z===19)assert.deepEqual(door.p,fs.find(g=>g.id===id+'/door').p[0])
  }
  assert.equal(room.roofObstacles.length,1)
  assert.equal(room.stairs.windows.length,6)
  for(const floor of room.stairs.windows.slice(1)){
    assert.equal(floor[0].length,6)
    for(const cut of floor[0])for(let j=0;j<4;j++)assert.equal(tile.glass.data[(cut.slot+j)*STRIDE+8],T.pane)
  }
  assertNearReplay(land,i,j,tile.near)
})
