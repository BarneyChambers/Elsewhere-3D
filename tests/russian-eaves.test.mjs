import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {centerBox,centroid} from '../src/geo.js'
import {architecture,massing} from '../src/regions.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {districtRoof} from '../src/district-roofs.js'
import {cityRoof} from '../src/city-roofs.js'
import {aatProfile} from '../src/aat-roofs.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {streetFeatures} from '../src/street-lots.js'
import {joinery} from '../src/russian-verges.js'
import {sweptCottage,endBoards,sweptEnds} from '../src/russian-eaves.js'
import {upperBay} from '../src/russian-upper-bays.js'
import {Land} from '../src/tiles.js'

const house={quarter:{region:'ru',district:'timber',form:'cottage'},seed:327,block:101,
  tex:T.siding,c:0x9b7150,trim:0xdfd8c5}
const end={q:(x,d=0)=>[12+d,-x],u:[0,-1],out:[1,0],len:8,gap:2.15,top:6.4}
function roof(shape,material='metal'){
  return roofPlan({id:'dacha/'+shape,p:[[0,0],[12,0],[12,-8],[0,-8]],
    tags:{building:'house','roof:material':material,'roof:shape':shape,'roof:height':'2.47'}})
}

test('cut boards only follow the exposed part of an end wall, including the offset saltbox ridge',()=>{
  const r=roof('saltbox')
  assert(sweptCottage(house,r))
  for(const change of [{region:'zh'},{district:'estate'},{form:'walkup'}])
    assert(!sweptCottage({...house,quarter:{...house.quarter,...change}},r))
  for(const shape of ['gabled','mansard','hipped','monitor'])assert(!sweptCottage(house,roof(shape)))
  for(const wall of [{...end,gap:.742},{...end,q:(x,d=0)=>[9+d,-x]}])
    assert.deepEqual(endBoards(wall,r),[])
  const partial={...end,q:(x,d=0)=>[12+d,-x-1.4],len:5.1}
  const [run]=endBoards(partial,r),[[,start],[x]]=aatProfile(r,r).stations
  assert.equal(run.length,3)
  assert(run[0][0]>0&&run[2][0]<partial.len)
  assert(Math.abs(run[1][0]-(x*8-1.4))<.001&&Math.abs(run[1][1]-r.rise)<.001)
  assert(run[0][1]>start*r.rise)
})

test('eaves, carved strips and attic vents fit beneath the measured roof and above the real lintels',()=>{
  for(const shape of ['gambrel','butterfly','skillion','saltbox','barrel','pointed-barrel'])for(const gap of [.8,2.15]){
    const material=shape.endsWith('barrel')?'earth':'metal'
    const r=roof(shape,material),w={...end,gap},profile=aatProfile(r,r).stations
    if(material==='earth')r.finish=districtRoof({tags:{building:'house','roof:material':material}},house,r)
    const draw=C=>{
      const tile={base:new C(),near:new C()}
      sweptEnds(w,r,house,joinery(house),w.top,p=>p,(...args)=>tile.base.quad(...args),tile)
      return tile
    }
    const tile=draw(Batch),layout=draw(BatchLayout)
    for(const layer of ['base','near']){
      const {data,indices}=tile[layer].bake()
      assert(indices.length>0&&data.every(Number.isFinite))
      assert.equal(layout[layer].n,data.length/STRIDE)
      assert.equal(layout[layer].indices.length,indices.length)
      if(material==='earth'){
        const skins=new Set()
        for(let i=8;i<data.length;i+=STRIDE)skins.add(data[i])
        assert(skins.has(T.ashlar)&&skins.has(T.woodwork))
        if(layer==='base')assert(skins.has(T.louver))
      }
      for(let i=0;i<data.length;i+=STRIDE){
        const d=data[i]-12,x=-data[i+2]/8,h=data[i+1]-w.top
        assert(d>=0&&d<gap*.5&&x>0&&x<1&&h>-.361)
        const j=profile.findIndex(p=>p[0]>=x)
        const [l,b]=profile[j-1],[k,t]=profile[j]
        assert(h<r.rise*(b+(t-b)*(x-l)/(k-l))+.001,shape)
      }
    }
  }
})

test('wooden lean-to and masonry gambrel retain every far corner on two generated streets',()=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world)
  const houses=[
    [-34693,75177,'p1/-283/613/bv0qilm~babb/lot1-5','skillion'],
    [145148,70015,'p1/1183/571/b1b4zdpu~baab/lot6-8','gambrel']
  ]
  for(const [i,j,id,shape] of houses){
    const tile=land.generate(i,j,0,'explore'),room=tile.rooms.find(r=>r.id===id)
    const {data}=tile.base,street=new Set(),key=(x,y,z)=>[x,y,z].map(Math.fround).join()
    for(let k=0;k<data.length;k+=STRIDE)street.add(key(data[k],data[k+1],data[k+2]))
    const frames=[]
    for(const zoom of [19,16,14]){
      const fs=streetFeatures(world,centerBox(tile.origin,153),zoom),f=fs.find(g=>g.id===id)
      const a=architecture(world,f),{levels,height}=massing(f),plan=cityRoof(f,centroid(f.p),a,levels)
      assert.equal(plan.shell.shape,shape)
      const v=[],indices=[]
      districtOutline(f,a,room.y,height,levels,tile.origin,(...p)=>v.push(p)-1,indices,fs,plan)
      assert(v.length>12&&indices.every(i=>v[i]))
      assert(v.every(p=>street.has(key(...p))))
      frames.push([v,indices])
    }
    assert.deepEqual(frames[1],frames[0])
    assert.deepEqual(frames[2],frames[0])
  }
})

test('cross gables shelter whole upper windows without projecting into a tight lane or meeting the walking pitch',()=>{
  const plan=roof('skillion'),w={...end,index:0,dy:3.3,levels:2,len:13.5,cols:5,u:[1,0],out:[0,1],q:(x,z=0)=>[x,z]}
  for(const patch of [{levels:1},{dy:3.06},{gap:1.74},{cols:2},{index:3,u:[0,1]}])
    assert(!upperBay({...w,...patch},plan,house,[]))
  assert(!upperBay(w,plan,house,[[[0,0],[10,2.12]]]))
  for(const cols of [3,4,5,7])for(const gap of [1.78,2.15]){
    const len=cols*2.7,t={...w,len,cols,gap}
    const b=upperBay(t,plan,house,[])
    assert(b&&b.lift<plan.rise)
    const draw=C=>{
      const tile={base:new C(),near:new C()}
      sweptEnds(t,plan,house,joinery(house),t.top,p=>p,(...args)=>tile.base.quad(...args),tile)
      return tile
    }
    const tile=draw(Batch),layout=draw(BatchLayout)
    for(const layer of ['base','near']){
      const {data,indices}=tile[layer].bake()
      assert(indices.length>0&&data.every(Number.isFinite))
      assert.equal(layout[layer].n,data.length/STRIDE)
      assert.equal(layout[layer].indices.length,indices.length)
      for(let j=0;j<indices.length;j+=3){
        const v=Array.from(indices.subarray(j,j+3),k=>data.subarray(k*STRIDE,k*STRIDE+3))
        for(const [x,y,z] of v){
          assert(x>0&&x<len&&z>=0&&z<gap*.5)
          assert(y<t.top+plan.rise&&y>t.top-t.dy+.174)
          if(y>t.top)assert(z>.363)
        }
        const y=v.map(p=>p[1]-t.top+t.dy)
        if(Math.max(...y)<=.81||Math.min(...y)>=2.51)continue
        for(let k=0;k<cols;k++){
          const x=v.map(p=>p[0]-(k+.5)*2.7)
          assert(Math.min(...x)>.84||Math.max(...x)<-.84)
        }
      }
    }
  }
})

test('only the residential earth vaults in a timber district receive painted eaves and masonry grilles',()=>{
  const r=roof('barrel','earth'),tags={building:'house','roof:material':'earth','roof:shape':'barrel'}
  const finish=(change={},a=house,plan=r)=>districtRoof({tags:{...tags,...change}},a,plan)
  assert(sweptCottage(house,{...r,finish:finish()}))
  for(const change of [{building:'retail'},{building:'commercial'},{building:'industrial'},{shop:'bakery'},
    {tourism:'hotel'},{amenity:'school'},{office:'company'},{'roof:colour':'#ae8363'}]){
    assert.equal(finish(change),undefined)
    assert(!sweptCottage(house,{...r,finish:finish(change)}))
  }
  for(const change of [{region:'ar'},{region:'zh'},{form:'walkup'},{district:'estate'}]){
    const a={...house,quarter:{...house.quarter,...change}}
    assert(!sweptCottage(a,{...r,finish:finish()}))
  }
  for(const material of ['copper','thatch','wood','metal']){
    const plan=roof('barrel',material)
    assert(!sweptCottage(house,{...plan,finish:finish({'roof:material':material},house,plan)}))
  }
  assert.equal(finish({},house,roof('gambrel','earth')),undefined)
})

test('round and pointed earth vaults retain all three bays, masonry ends and street grilles across map detail',()=>{
  const world=new World('Survey-b9954f978ad0',{cacheScale:.07})
  const tile=new Land(world).generate(-197764,-82728,0,'explore')
  const {data}=tile.base,street=new Set(),key=(x,y,z,c)=>[x,y,z,c].map(Math.fround).join()
  for(let k=0;k<data.length;k+=STRIDE)street.add(key(data[k],data[k+1],data[k+2],data[k+9]))
  for(const [suffix,shape] of [['bfh57xw~bbbaab/lot6-1','barrel'],['bznfwv0~bbaba/lot3-1','pointed-barrel']]){
    const id='p0/-474/-198/'+suffix,room=tile.rooms.find(r=>r.id===id)
    assert.equal(room.roof.cover,'earth')
    assert.equal(room.roof.shape,shape)
    assert.equal(room.roofObstacles,undefined)
    let first
    for(const zoom of [19,16,14]){
      const fs=streetFeatures(world,centerBox(tile.origin,153),zoom),f=fs.find(g=>g.id===id)
      const a=architecture(world,f),{levels,height}=massing(f),plan=cityRoof(f,centroid(f.p),a,levels)
      const {finish}=plan
      assert.equal(finish.skin,T.plaster)
      assert.equal(finish.gable,a.c)
      assert.notEqual(finish.colour,plan.colour)
      assert.deepEqual(plan.shell,roofPlan(f).shell)
      const points=[],indices=[],vertex=(...v)=>points.push(v)-1
      districtOutline(f,a,room.y,height,levels,tile.origin,vertex,indices,fs,plan)
      assert.equal(points.filter(v=>v[3]===0x344446).length,2*3*4)
      skyline(plan,room.top,tile.origin,vertex,indices)
      assert(points.some(v=>v[3]===finish.gable&&v[4]===78))
      assert(points.some(v=>v[3]===finish.colour&&v[4]===4))
      assert(points.every(v=>street.has(key(...v))))
      assert(indices.every(i=>points[i]))
      if(first)assert.deepEqual([points,indices],first)
      else first=[points,indices]
    }
  }
})
