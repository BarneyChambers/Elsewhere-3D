import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,centerBox,centroid,dot,polygon,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtPalette} from '../src/district-palette.js'
import {cityRoof} from '../src/city-roofs.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {roofHeight} from '../src/roof-height.js'
import {drawAatRoof} from '../src/aat-roofs.js'
import {worksWall} from '../src/works-fronts.js'
import {foundryWall,russianFoundry} from '../src/russian-foundries.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[-23094726.61,5437940.337],q=basis(origin,[.8,-.6]),top=139.422
const yard=(material='brick',region='ru')=>districtPalette({seed:306401,block:114,city:{lang:region}},
  {region,district:{ar:'depot',zh:'mill',ru:'foundry'}[region],form:'works'},material)
const mill=(shape='barrel',side=1)=>polygon('works',[[0,0],[42,0],[42,27],[0,27]].map(([x,z])=>q(x,z*side)),
  {building:'industrial','roof:shape':shape,'roof:material':'metal','roof:height':'6.41'})
const key=(x,y,z,c)=>[x,y,z,c].map(Math.fround).join('/')
const batch=(Mesh=Batch)=>({base:new Mesh(origin),near:new Mesh(origin)})

test('only local manufacturing blocks get the foundry profile',()=>{
  const f=mill(),a=yard()
  assert(russianFoundry(f,a))
  for(const material of ['metal','concrete','brick'])assert(russianFoundry({...f,tags:{building:'warehouse'}},yard(material)))
  for(const tag of ['airportId','waystation','port','polder','hydro','campus','wing','split','abbey','highwayStop']){
    assert(!russianFoundry({...f,[tag]:true},a))
  }
  for(const building of ['hangar','commercial','shed','apartments','residential']){
    assert(!russianFoundry({...f,tags:{building}},a))
  }
  for(const region of ['zh','ar'])assert(!russianFoundry(f,yard('metal',region)))
  assert(!russianFoundry(f,{...a,city:{lang:'zh'}}))
  assert(!russianFoundry(f,{...a,quarter:{...a.quarter,district:'estate'}}))
})

test('local steelwork leaves the entrance, shop sign and solid glazing piers unchanged',()=>{
  const f=mill(),a=yard(),roof=cityRoof(f,centroid(f.p),a,2)
  const w={...outsideWall(f,0,2),top,y:top-6.6,cols:8,front:true,mid:21,dw:1.34,number:127,
    title:'Мастерская',roof,windows:[{x:2.625,w:2.3,h:.94,base:top-5.79}]}
  const wall=(gap,style)=>{
    const tile=batch(),labels=[],glazing={}
    worksWall({...tile,label:(...a)=>labels.push(a)},f,style,{...w,gap,glazing})
    return {labels,glazing,tile}
  }
  for(const gap of [.287,.294,.73,2.15]){
    const actual=wall(gap,a),prior=wall(gap,{...a,city:null})
    assert.deepEqual(actual.labels,prior.labels)
    assert.deepEqual(actual.glazing,prior.glazing)
    if(gap<.29)assert.equal(actual.tile.base.n+actual.tile.near.n,0)
    if(gap>.55)assert(actual.labels.some(l=>l.includes(w.title)))
  }
})

test('glazed end bays and their bracing always bear on a surveyed wall below the real roof skin',()=>{
  for(const shape of ['skillion','monitor','pointed-barrel','barrel','sawtooth'])for(const side of [1,-1]){
    const f=mill(shape,side),a=yard('metal'),roof=cityRoof(f,centroid(f.p),a,1),legacy=roofPlan(f)
    const room={id:f.id,p:f.p,top,roof:{shape,building:'industrial',cover:'metal',height:f.tags['roof:height']}}
    assert.deepEqual(roof.shell,legacy.shell)
    assert.deepEqual(roof.ps,legacy.ps)
    assert.equal(roof.rise,legacy.rise)
    const cap=batch(),skin=new Set(),indices=[]
    drawAatRoof(cap,roof,top,a)
    const {data}=cap.base.bake()
    for(let i=0;i<data.length;i+=STRIDE)skin.add(key(data[i],data[i+1],data[i+2],data[i+9]))
    let count=0,ends=0
    skyline({...roof,extraction:undefined},top,origin,(x,y,z,c,kind)=>{
      assert(skin.has(key(x,y,z,c)))
      if(kind===78){assert.equal(c,a.c);ends++}
      return count++
    },indices)
    assert(ends&&indices.length&&indices.every(i=>i>=0&&i<count))
    let glazed=0
    for(let index=0;index<4;index++){
      const w={...outsideWall(f,index,1),top,y:top-3.42,cols:6,gap:.291,roof,windows:[]}
      const local=batch(),layout=batch(BatchLayout),start=sub(w.q(0),origin)
      foundryWall(local,a,w)
      foundryWall(layout,a,w)
      for(const part of ['base','near']){
        const {data,indices}=local[part].bake()
        assert.equal(layout[part].n,local[part].n)
        assert.equal(layout[part].indices.length,indices.length)
        assert(indices.every(i=>i>=0&&i<local[part].n))
        for(let i=0;i<data.length;i+=STRIDE){
          const v=sub([data[i],data[i+2]],start),x=dot(v,w.u),d=dot(v,w.out),y=data[i+1]
          assert(x>0&&x<w.len&&d>-.001&&d<w.gap)
          assert(y>top&&y<roofHeight(room,w.q(x,-.001)),shape+' end at '+[index,x,y])
          if(data[i+8]===T.frosted)glazed++
        }
      }
    }
    assert(glazed>0,shape)
  }
})

test('heating mains stay above pedestrians and clear every shutter, tight lane and entry',()=>{
  const width=31.5,dx=4.5
  const windows=Array.from({length:7},(_,i)=>({x:(i+.5)*dx,w:2.3,base:.81,h:.94})).filter((_,i)=>i!==3)
  for(const material of ['brick','concrete','metal'])for(const gap of [.294,.78,1.6])for(const access of [{},{front:true},{dock:{}},{bay:{}}]){
    const w={q,u:[.8,-.6],index:0,len:width,top:6.6,y:0,mid:width*.5,dw:1.36,cols:7,gap,
      fabric:{year:material==='brick'?1905:1985},windows,...access}
    const tile=batch(),a=yard(material),v=[.6,.8]
    foundryWall(tile,a,w)
    let pipes=0
    for(const part of ['base','near']){
      const {data}=tile[part].bake()
      for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],x=dot(p,w.u),d=dot(p,v),y=data[i+1]
        assert(x>0&&x<width&&d>-.001&&d<=gap)
        if(d>.29){assert(y>2.36);pipes++}
        if(y<2.48&&Object.keys(access).length)assert(Math.abs(x-width*.5)>2.4)
        for(const cut of windows)assert(Math.abs(x-cut.x)>cut.w*.5||y<cut.base||y>cut.base+cut.h)
      }
    }
    assert.equal(pipes>0,gap>.804&&!Object.keys(access).length)
  }
})

const sites=[
  [-180429,42486,'p1/-1471/346/b1n5qw8o~b/lot2-0'],
  [-118093,-202232,'p1/-963/-1649/bz6ruld~aaba/lot1-0'],
  [140678,65086,'p1/1147/531/b15k4joh~bbbbbb/lot5-1']
]
test('working lights on metal, brick and panel halls keep their street coordinates at every survey zoom',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.11}),land=new Land(world)
  for(const [i,j,id] of sites){
    const sector=land.generate(i,j,0,'explore'),room=sector.rooms.find(r=>r.id===id)
    assert(room&&sector.doors.some(d=>d.name===room.name))
    const box=centerBox(sector.origin,165),seen=new Set(),{data}=sector.base
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]===T.tube||data[k+8]===T.frosted)seen.add(key(data[k],data[k+1],data[k+2],data[k+9]))
    }
    let previous
    for(const zoom of [14,16,19]){
      const fs=streetFeatures(world,box,zoom),f=fs.find(f=>f.id===id)
      const {height,levels}=massing(f),p=centroid(f.p),a=architecture(world,f,p)
      const roof=cityRoof(f,p,a,levels),points=[],indices=[]
      districtOutline(f,a,room.y,height,levels,sector.origin,(...p)=>points.push(p)-1,indices,fs,roof)
      assert(points.length&&indices.length<=420&&indices.every(k=>k>=0&&k<points.length))
      assert(points.some(p=>p[4]===79)&&points.some(p=>p[4]===78))
      for(const [x,y,z,c] of points)assert(seen.has(key(x,y,z,c)),id+' missing glazing at '+[x,y,z])
      if(previous)assert.deepEqual(points,previous)
      previous=points
    }
    assertNearReplay(land,i,j,sector.near)
  }
})
