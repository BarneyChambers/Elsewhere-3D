import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {architecture,massing} from '../src/regions.js'
import {boulevardFront} from '../src/arabian-offices.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {doorHandle,doorHeight} from '../src/interaction.js'
import {cityRoof} from '../src/city-roofs.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {streetFeatures} from '../src/street-lots.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,centerBox,centroid} from '../src/geo.js'

test('the brass office pulls meet the hand on both sides and leave specialist doors alone',()=>{
  const tags={building:'commercial','elsewhere:district':'ar/boulevard/office'}
  const door={tags,store:true,w:1.83,a:[0,0],u:[1,0],out:[0,1],y:0}
  for(const change of [{entrance:'modern'},{shopfront:'salon'},{venueLeaf:'hotel'},{roller:true},{w:1.42},
    {tags:{...tags,'elsewhere:district':'zh/finance/office'}}])assert.equal(districtLeaf({...door,...change}),undefined)
  const exchange={...door,tags:{...tags,'elsewhere:district':'ru/exchange/office'}}
  assert.equal(districtLeaf(exchange),'ru/shop/exchange')
  assert.equal(districtLeaf({...exchange,shopfront:'salon'}),undefined)
  const key=districtLeaf(door),points=[],textures=new Set()
  assert.equal(key,'ar/boulevard/office')
  const {data,indices}=gateLeaf(key)
  assert(data.every(Number.isFinite)&&indices.length<1900)
  for(let i=0;i<data.length;i+=STRIDE){
    const [x,y,z]=data.subarray(i,i+3)
    points.push([x,y,z])
    textures.add(data[i+8])
    if(data[i+8]===T.fret)assert(data[i+7]<=1)
    assert(x>=-.001&&x<=door.w+.001&&y>=-.001&&y<=doorHeight+.001&&Math.abs(z)<.141)
  }
  assert(textures.has(T.frosted)&&textures.has(T.brass))
  for(const s of [-1,1]){
    const {p:[x,z],y}=doorHandle(door,0,s)
    const pull=points.filter(([a,,b])=>Math.hypot(a-x,b-z)<.026)
    assert(pull.some(([,h])=>h<y-.43)&&pull.some(([,h])=>h>y+.43))
  }
})

test('the office sun hoods and projecting frames miss the door and every glass opening',()=>{
  for(let k=0;k<4;k++)for(const glazed of [false,true])for(const gap of [.28,.57,1.6]){
    const len=26.1,levels=7,dy=3.21,cols=glazed?7:9,mid=10.8,dw=1.83
    const a={seed:k<<9,glazed},windows=[]
    for(let level=0;level<levels;level++)for(let i=0;i<cols;i++){
      const x=(i+.5)*len/cols,curtain=level&&glazed,w=len/cols-(curtain?.32:.5)
      if(!level&&Math.abs(x-mid)<(w+dw)*.5+.24)continue
      windows.push({x,w,level,base:level*dy+(!level?.45:curtain?.5:.81),h:!level?1.83:curtain?dy-.94:1.7})
    }
    const w={q:(x,z=0)=>[x,z],u:[1,0],index:0,front:true,store:true,y:0,top:levels*dy,len,cols,levels,dy,mid,dw,windows}
    const wire={base:new BatchLayout(),near:new BatchLayout()},tile={base:new Batch(),near:new Batch()}
    for(const t of [wire,tile])boulevardFront(t,a,w,gap)
    const cuts=[{x:mid,w:dw,base:0,h:2.37},...windows]
    for(const name of ['base','near']){
      assert.equal(tile[name].n,wire[name].n)
      assert.equal(tile[name].indices.length,wire[name].indices.length)
      const {data,indices}=tile[name].bake()
      assert(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.fret)assert(data[i+7]<=1)
      for(let i=0;i<indices.length;i+=3){
        const j=indices[i]*STRIDE,k=indices[i+1]*STRIDE,l=indices[i+2]*STRIDE
        const left=Math.min(data[j],data[k],data[l]),right=Math.max(data[j],data[k],data[l])
        const low=Math.min(data[j+1],data[k+1],data[l+1]),high=Math.max(data[j+1],data[k+1],data[l+1])
        assert(left>=-.001&&right<=len+.001&&Math.max(data[j+2],data[k+2],data[l+2])<gap)
        assert(!cuts.some(o=>left<o.x+o.w*.5-.002&&right>o.x-o.w*.5+.002&&low<o.base+o.h-.002&&high>o.base+.002))
      }
    }
  }
})

test('office and tower entrances stay walkable as the boulevard switches to real curtain walls',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12}),town=site(world,0,-228,62)
  const box=centerBox(town.p,185),fs=streetFeatures(world,box),far=streetFeatures(world,box,16)
  const tile=new Land(world).generate(-95088,26024,0),space=new Space()
  space.add(tile)
  for(const [lot,glass,type] of [['1-0',false,'office'],['0-2',true,'office'],['0-1',true,'tower']]){
    const id=town.id+'/b1uznbh6~bababa/lot'+lot
    const f=fs.find(g=>g.id===id),a=architecture(world,f)
    const room=tile.rooms.find(r=>r.id===id),door=tile.doors.find(d=>d.id===id)
    const {levels,height}=massing(f),roof=cityRoof(f,centroid(f.p),a,levels)
    assert.equal(a.glazed,glass)
    assert.equal(room.district.form,type)
    assert.deepEqual(door.p,fs.find(d=>d.id===id+'/door').p[0])
    assert(door.awning&&door.shopLamp?.gap>0)
    assert.equal(room.stairs.windows.length,levels)
    assert(space.solid(door.p,door.y,.29))
    space.open.add(id)
    const point=space.move(add(door.p,door.out,.757),door.out.map(v=>-1.55*v),door.y,.27)
    assert.equal(space.room(point,door.y)?.id,id)
    if(type==='tower'){
      assert.equal(districtLeaf(door),'ar/boulevard/tower')
      assert(roof.accent.bands.some(b=>b[2]===T.screen))
      continue
    }
    assert(roof.accent.bands.at(-1)[0]<6)
    const g=far.find(s=>s.id===id),sky=[],indices=[]
    districtOutline(g,architecture(world,g),room.y,height,levels,tile.origin,(...p)=>sky.push(p)-1,indices,far)
    assert(sky.length>16&&indices.every(i=>i>=0&&i<sky.length))
    const {data}=tile.base
    for(const [x,y,z] of sky){
      let found=false
      for(let j=0;j<data.length;j+=STRIDE){
        if(Math.abs(x-data[j])+Math.abs(y-data[j+1])+Math.abs(z-data[j+2])<.001){found=true;break}
      }
      assert(found,id+' has a displaced frame at '+[x,y,z])
    }
  }
})
