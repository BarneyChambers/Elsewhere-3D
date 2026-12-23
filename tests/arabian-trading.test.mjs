import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,bounds,centerBox,centroid,dir,dot,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {streetFeatures} from '../src/street-lots.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof} from '../src/city-roofs.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {officeBays,officeWall} from '../src/commercial-towers.js'
import {tradingOffice} from '../src/arabian-trading.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[-17515651.177,-13442550.619],base=234.4857
const key=(x,y,z)=>[x,y,z].map(Math.fround).join()

function site(phase,hand,gap){
  const len=[8.69,13.849,27.16,43.376][phase],levels=[3,4,6,10][phase],dy=3.204
  const u=dir(phase*.771-.341),out=normal(u).map(x=>x*hand)
  const q=(x,z)=>add(add(origin,u,x),out,z)
  const area=(id,p)=>({kind:'area',p,id,box:bounds(p),tags:{building:'commercial','roof:shape':'flat'}})
  const f=area('office',[q(0,0),q(len,0),q(len,-17),q(0,-17)])
  const other=area('return',[q(.1,gap),q(2,gap),q(2,gap+7),q(.1,gap+7)])
  const blocks=[f,other],a={
    quarter:{region:'ar',district:'souk',form:'office'},glazed:true,family:'glass',
    seed:phase<<12,block:4784,city:{hot:phase===0,port:phase===1,frozen:phase===3}
  }
  return {f,a,blocks,w:{...outsideWall(f,0,levels,blocks),cols:officeBays(len),y:base,top:base+levels*dy,dy}}
}

function outline(f,a,base,height,levels,p,blocks,plan){
  const vertices=[],indices=[]
  districtOutline(f,a,base,height,levels,p,(...v)=>vertices.push(v)-1,indices,blocks,plan)
  assert(indices.every(i=>i>=0&&i<vertices.length))
  assert(vertices.length<=44&&indices.length===vertices.length*1.5)
  return vertices
}

test('the screen and fins clear all upper glass, ground signs and opposing walls on either side',()=>{
  for(let phase=0;phase<4;phase++)for(const hand of [-1,1])for(const gap of [.473,.82,3.01]){
    const {f,a,blocks,w}=site(phase,hand,gap)
    const {dy,levels,cols,len,top}=w,step=len/cols
    const t={base:new Batch(origin),near:new Batch(origin),blocks}
    const layout={base:new BatchLayout(origin),near:new BatchLayout(origin),blocks}
    for(const tile of [t,layout])officeWall(tile,f,a,w)
    const vertices=new Set()
    let peak=0,grilles=0
    for(const layer of ['base','near']){
      assert.equal(t[layer].n,layout[layer].n)
      const {data,indices}=t[layer].bake()
      assert(indices.every(i=>i<t[layer].n)&&data.every(Number.isFinite))
      assert.equal(indices.length,layout[layer].indices.length)
      const local=[]
      for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],y=data[i+1],x=dot(p,w.u),depth=dot(p,w.out)
        assert(x>0&&x<len&&depth<gap)
        // The metal slab bears exactly on the wall. Rotating a Float32
        // point back into the wall frame can lose a micrometre here.
        if(y<top&&data[i+8]===T.metal)assert(depth>=-len*2**-22)
        else assert(depth>0)
        assert(y>base+3.418)
        peak=Math.max(peak,y)
        local.push([x,y])
        if(layer==='base')vertices.add(key(p[0],y,p[1]))
        if(data[i+8]===T.fret)assert(data[i+7]>=0&&data[i+7]<=1)
        if(data[i+8]===T.screen)grilles++
      }
      // The whole projected triangle must miss the open rectangle. Testing
      // its corners alone could miss a return that crosses a pane.
      for(let i=0;i<indices.length;i+=3){
        const pts=[local[indices[i]],local[indices[i+1]],local[indices[i+2]]]
        const [l,b,r,h]=bounds(pts)
        for(let level=1;level<levels;level++){
          const slab=base+dy*level
          if(h<=slab+.5||b>=slab+dy-.44)continue
          for(let col=0;col<cols;col++)assert(r<=col*step+.16||l>=(col+1)*step-.16)
        }
      }
    }
    assert(grilles>=4)
    const far=outline(f,a,base,levels*dy,levels,origin,blocks)
    assert(far.length>=28&&far.every(v=>vertices.has(key(...v))))
    assert.equal(Math.fround(Math.max(...far.map(p=>p[1]))),peak)
    assert(peak>top+.78&&peak<top+(levels<5?1:1.63))
  }
})

test('the glass front stays off a tight party wall, open court, traditional shops and boulevard',()=>{
  const {f,a,blocks}=site(3,-1,.319)
  assert.equal(outline(f,a,base,32,10,origin,blocks).length,0)
  assert(!tradingOffice({...f,holes:[[]]},a,5))
  assert(!tradingOffice(f,{...a,glazed:false},5))
  for(const [region,district] of [['ar','boulevard'],['zh','finance'],['ru','exchange']])
    assert(!tradingOffice(f,{...a,quarter:{region,district,form:'office'}},5))
})

test('the trading street keeps its real door, breakable panes and rooftop plant through all three surveys',()=>{
  const world=new World('Elsewhere',{cacheScale:.071}),land=new Land(world)
  const i=-136841,j=-105020,id='p0/-328/-252/b5gvwxx~baaa/lot2-10'
  const tile=land.generate(i,j,0,'explore'),room=tile.rooms.find(r=>r.id===id)
  const door=tile.doors.find(d=>d.id===id),box=centerBox(add(tile.origin,[64,64]),189)
  const street=new Set(),{data}=tile.base
  for(let k=0;k<data.length;k+=STRIDE)street.add(key(data[k],data[k+1],data[k+2]))
  let first
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom),f=fs.find(g=>g.id===id)
    const a=architecture(world,f),{height,levels}=massing(f)
    const plan=cityRoof(f,centroid(f.p),a,levels)
    assert.equal(levels,5)
    assert(tradingOffice(f,a,levels))
    assert.deepEqual(room.roofObstacles.map(o=>o[0]),[plan.accent.p])
    const far=outline(f,a,room.y,height,levels,tile.origin,fs,plan)
    assert(far.length===28&&far.every(v=>street.has(key(...v))))
    if(first)assert.deepEqual(far,first)
    first=far
    if(zoom===19)assert.deepEqual(door.p,fs.find(g=>g.id===id+'/door').p[0])
  }
  for(const floor of room.stairs.windows.slice(1)){
    assert.equal(floor[0].length,2)
    for(const cut of floor[0])for(let j=0;j<4;j++)
      assert.equal(tile.glass.data[(cut.slot+j)*STRIDE+8],T.officeGlass)
  }
  assertNearReplay(land,i,j,tile.near)
})
