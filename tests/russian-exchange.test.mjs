import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {officeBays,officeCrown,officeWall} from '../src/commercial-towers.js'
import {exchangeFinish,exchangeNotice} from '../src/russian-exchange.js'
import {exchangeGlass,stoneOffice} from '../src/russian-offices.js'
import {exchangeRibs} from '../src/russian-crowns.js'
import {cityRoof,distantRoof,raisedRoof} from '../src/city-roofs.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {add,centerBox,centroid,dist,sub} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const a={quarter:{region:'ru',district:'exchange',form:'tower'},c:0x5d7c9d,trim:0xe7e5dd,ink:0x2f3445,
  glazed:true,variant:1,block:9888133,seed:19872}
const u=[1,0],origin=[0,0]
const roof={u,span:15,depth:22}
const key=(x,y,z)=>[x,y,z].map(Math.fround).join()
function points(batch){
  const coords=new Set()
  for(let j=0;j<batch.data.length;j+=STRIDE)
    coords.add(key(batch.data[j],batch.data[j+1],batch.data[j+2]))
  return coords
}

test('four exchange profiles and both handed cuts fit the roof and keep their distant corners',()=>{
  const forms=new Set()
  for(const variant of [0,1,2,3])for(const seed of [0,2048]){
    const accent=officeCrown({...a,variant,seed},origin,roof,34)
    const tile={base:new Batch(),near:new Batch()},far=[],indices=[]
    raisedRoof(tile,accent,109)
    distantRoof(accent,109,origin,(x,y,z,c,mat)=>far.push({x,y,z,mat})-1,indices)
    assert(indices.length&&indices.every(i=>i>=0&&i<far.length))
    assert(far.some(v=>v.mat===79))
    const near=points(tile.base.bake())
    for(const {x,y,z,mat} of far){
      assert(Math.abs(x)<roof.span*.5&&Math.abs(z)<roof.depth*.5)
      assert(y>=109&&y<169)
      if(mat===78)assert(near.has(key(x,y,z)))
    }
    assert.equal(!!accent.spires,variant===1)
    forms.add(accent.bands.map(b=>b[1]).join())
  }
  assert.equal(forms.size,4)
})

const lot={id:'tower',p:[[0,0],[24,0],[24,-18],[0,-18]],box:[0,-18,24,0]}
function wall(glass){
  const cols=glass?officeBays(24):8,step=24/cols
  const levels=glass?30:7,dy=3.21,windows=[]
  for(let level=0;level<levels;level++)for(let k=0;k<cols;k++){
    const x=(k+.5)*step,retail=!level
    const w=retail?step-.5:glass?step-.32:1.68
    if(retail&&Math.abs(x-12)<w*.5+.915+.24)continue
    windows.push({x,w,level,k,retail,base:level*dy+(retail?.45:glass?.5:.81),h:retail?1.83:glass?dy-.94:1.7})
  }
  return {u,out:[0,1],q:(x,d=0)=>[x,d],flip:1,front:true,index:0,mid:12,dw:1.83,len:24,cols,dy,levels,y:0,
    store:true,windows,gap:2.15,top:levels*dy,fabric:{year:1982},posts:[],title:'Кофейня',type:'cafe',
    door:{name:'Кофейня',tags:{amenity:'cafe'}},towerLobby:glass}
}
function build(style,w,C=Batch){
  const tile={base:new C(),near:new C(),blocks:[],h:()=>0,label(){}}
  if(style.glazed)officeWall(tile,lot,style,w)
  else stoneOffice(tile,lot,style,w)
  return tile
}
function clear(batch,w){
  const {data,indices}=batch.bake()
  const cuts=w.windows.concat({x:w.mid,w:w.dw,base:0,h:2.37})
  assert(data.every(Number.isFinite))
  for(let i=0;i<indices.length;i+=3){
    const abc=[indices[i],indices[i+1],indices[i+2]]
    const col=k=>abc.map(j=>data[j*STRIDE+k])
    const x=col(0),y=col(1),z=col(2)
    const l=Math.min(...x),r=Math.max(...x),b=Math.min(...y),top=Math.max(...y)
    assert(Math.max(...z)<(w.towerLobby?1.6:w.gap))
    assert(!cuts.some(o=>l<o.x+o.w*.5-.001&&r>o.x-o.w*.5+.001&&b<o.base+o.h-.001&&top>o.base+.001))
  }
}

test('the folded steel ribs, granite piers and transfer floors leave curtain panes and entrances clear',()=>{
  const stone={...a,glazed:false,quarter:{...a.quarter,form:'office'}}
  assert.equal(exterior(stone),stoneOffice)
  assert.notEqual(exterior({...stone,glazed:true}),stoneOffice)
  assert.notEqual(exterior({...stone,quarter:{...stone.quarter,region:'zh'}}),stoneOffice)
  assert(exchangeFinish(stone,{year:1982}).early)
  assert(!exchangeFinish(stone,{year:2014}).early)
  for(const style of [stone,a,{...a,variant:2}]){
    const w=wall(style.glazed),tile=build(style,w),layout=build(style,wall(style.glazed),BatchLayout)
    for(const part of ['base','near']){
      assert.equal(tile[part].n,layout[part].n)
      assert.equal(tile[part].indices.length,layout[part].indices.length)
      clear(tile[part],w)
    }
    if(style.glazed){
      assert(w.door.awning.depth>1)
      assert.equal(w.door.shopLamp.kind,'fascia')
      const clearAbove=w.dy*9.7
      const heights=[]
      exchangeRibs(style,{...w,clearAbove},(...args)=>heights.push(...args.slice(0,4).map(v=>v[1])),false)
      assert(heights.length&&Math.min(...heights)>=clearAbove)
    }
  }
  const labels=[]
  const tile={base:new Batch(),label:(p,u,y,w,h,text)=>labels.push(text)}
  exchangeNotice(tile,{'addr:street':'Рабочая улица'},wall(true),{centre:8,w:.86})
  assert.deepEqual(labels,['РАБОЧАЯ УЛИЦА','ЭТАЖИ','1–30'])
})

test('roof flashing meets the horizon at both parcel corners even on flush party walls',()=>{
  const w=wall(true)
  for(const gap of [0,.083,1.6]){
    const tile={base:new Batch(),near:new Batch()}
    exchangeGlass(tile,a,w,gap)
    const corners=points(tile.base.bake())
    assert(corners.has(key(0,w.top,0)))
    assert(corners.has(key(w.len,w.top,0)))
  }
})

test('Малинка retains roof services, an occupied tower and the real ground-floor tenants',()=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world),space=new Space()
  const tile=land.generate(31000,-10539,0,'explore')
  assert.deepEqual(land.generate(31000,-10539,0,'explore','near'),tile.near)
  space.add(tile)
  const far=streetFeatures(world,centerBox(tile.origin,159),16)
  const near=points(tile.base)
  for(const lot of ['budbxa7~baababab/lot1-3','b1ov66to~abbaa/lot6-0']){
    const id='p0/74/-25/'+lot,f=far.find(g=>g.id===id)
    const r=tile.rooms.find(g=>g.id===id),d=tile.doors.find(g=>g.id===id)
    const style=architecture(world,f),{levels,height}=massing(f)
    const plan=cityRoof(f,centroid(f.p),style,levels)
    assert.equal(r.stairs.windows.length,levels)
    if(style.glazed){
      assert.equal(r.name,'Столовая «Малиноград»')
      assert.equal(d.shopLamp.kind,'fascia')
      assert.equal(plan.accent.region,'ru')
      for(const hole of r.stairs.windows.at(-1).flat())
        assert.equal(tile.glass.data[hole.slot*STRIDE+8],T.officeGlass)
    }else{
      assert.equal(r.name,'Магазин «Павлово»')
      assert(plan.utility)
      const vertices=[],indices=[]
      districtOutline(f,style,r.y,height,levels,tile.origin,(x,y,z)=>vertices.push(key(x,y,z))-1,indices,far,plan)
      assert(indices.length&&vertices.every(v=>near.has(v)))
    }
    const start=add(d.p,d.out,1.28),end=add(d.p,d.out,-.92)
    assert(space.solid(d.p,d.y))
    space.open.add(id)
    assert(dist(space.move(start,sub(end,start),d.y),end)<.02)
    assert.equal(space.room(end,d.y).id,id)
  }
})
