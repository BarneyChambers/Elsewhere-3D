import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,centerBox,centroid,contains,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {outsideWall,districtOutline} from '../src/neighbourhood-view.js'
import {screenAboveYard,yardScreen,yardOutline} from '../src/arabian-roof-screens.js'
import {roofClear,roofHeight} from '../src/roof-height.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {cityRoof} from '../src/city-roofs.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[730901.38,-3347472.63],top=485.127
const frame={top,levels:5,dy:3.08,roof:{rise:0}}
function building(hand,phase,cold){
  const a={quarter:{region:'ar',district:'hillside',form:'walkup'},city:{lang:'ar',frozen:cold},
    block:0,seed:phase<<11,variant:phase%4,trim:0xf0d4a3,ink:0x3a2e28}
  const u=dir(1.145),v=normal(u)
  const coords=[[0,0],[12,0],[12,10],[0,10]]
  const f=polygon('home',coords.map(([x,z])=>add(add(origin,u,x),v,z*hand)),
    {building:'apartments','roof:shape':'flat'})
  const w={...outsideWall(f,2,5),...frame}
  return {f,a,w}
}

test('the terrace retains clear sky through every opening, a dry sill and a free roof edge',()=>{
  const variants=new Set()
  for(const hand of [-1,1])for(const cold of [true,false])for(let phase=1;phase<7;phase++){
    const {f,a,w}=building(hand,phase,cold)
    const s=yardScreen(f,a,w),start=sub(w.q(0),origin)
    const project=([x,y,z])=>{
      const v=sub([x,z],start)
      return [dot(v,w.u),y,dot(v,w.out)]
    }
    const clear=({points,indices})=>{
      for(const x of s.legs.slice(0,-1)){
        const p=[x+(s.step+s.post)/2,s.timber?s.sill+.678:(s.sill+s.spring)/2]
        for(let i=0;i<indices.length;i+=3){
          assert(!contains(p,[points[indices[i]],points[indices[i+1]],points[indices[i+2]]]),'blocked opening')
        }
      }
    }
    variants.add([s.legs.length,s.timber,!!s.wing,s.skew>0].join('/'))
    const draw=M=>{
      const tile={base:new M(origin),near:new M(origin)}
      screenAboveYard(tile,f,a,w)
      return tile
    }
    const tile=draw(Batch),layout=draw(BatchLayout)
    let seats=0
    for(const key of ['base','near']){
      const {data,indices}=tile[key].bake(),points=[]
      assert.equal(tile[key].n,layout[key].n)
      assert.equal(indices.length,layout[key].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(i=>i>=0&&i<tile[key].n))
      for(let k=0;k<data.length;k+=STRIDE){
        const [x,y,d]=project([data[k],data[k+1],data[k+2]])
        points.push([x,y])
        assert(x>.592&&x<w.len-.592&&d>=-.0001&&d<w.gap*.5)
        assert(y>top-frame.dy+2.51&&y<top+3)
        if(y>=top)assert(d>.34)
        if(d<.001&&y<top-.12)seats++
        assert(![T.tube,T.light,T.shopLamp,T.pane].includes(data[k+8]))
      }
      clear({points,indices})
    }
    assert(seats>=4)
    const points=[],indices=[]
    yardOutline(f,a,frame,5,[],origin,(...v)=>points.push(project(v))-1,indices)
    assert(points.length>0&&points.length<=35)
    assert(indices.every(i=>i>=0&&i<points.length))
    clear({points,indices})
    assert(s.height(s.l,s.d)<s.height(s.l,s.back))
  }
  assert(variants.size>=6)
})

test('the screen leaves shops, tight yards, service towers and the opposite gallery alone',()=>{
  const {a,f,w}=building(1,3,false)
  assert(yardScreen(f,a,w))
  for(const change of [{gap:1.219},{store:true},{dock:true},{index:1},{index:3},{pitched:true},
    {roof:{utility:{type:'tank'}}},{roof:{reservation:{}}},{roof:{accent:{}}},{levels:1},{dy:3.079}])
    assert(!yardScreen(f,a,{...w,...change}))
  for(const change of [{glazed:true},{city:{lang:'ru'}},{seed:0}])assert(!yardScreen(f,{...a,...change},w))
  for(const change of [{wing:{}},{holes:[[]]},{tags:{...f.tags,building:'office'}}])
    assert(!yardScreen({...f,...change},a,w))
})

const yards=[
  ['Halcyon',-3770,-93495,'p0/-9/-224/b1cffuw7~bbbbaba/lot2-1',2],
  ['Elsewhere',106752,5402,'p0/256/13/b123uyre~baaabbb/lot3-3',2],
  ['Halcyon',-182373,-28376,'p0/-437/-68/b15y5yxl~aba/lot6-1',4]
]
for(const [seed,i,j,id,index] of yards)test('the rear screen follows the surveyed roof above '+id,()=>{
  const world=new World(seed,{cacheScale:.057}),land=new Land(world),block=land.generate(i,j,0,'explore')
  const {data}=block.base,room=block.rooms.find(r=>r.id===id),box=centerBox(add(block.origin,[64,64]),168)
  let previous
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom),f=fs.find(g=>g.id===id),p=centroid(f.p)
    const a=architecture(world,f,p),{height,levels}=massing(f),roof=cityRoof(f,p,a,levels)
    const w={...outsideWall(f,index,levels,fs),top:room.top,dy:height/levels,roof}
    const s=yardScreen(f,a,w),points=[],indices=[]
    assert(s)
    for(const x of [s.l,(s.l+s.r)/2,s.r]){
      const p=w.q(x,-.531)
      assert.equal(roofHeight(room,p),room.top)
      assert(roofClear(room,p,.389))
    }
    districtOutline(f,a,room.y,height,levels,block.origin,(...v)=>points.push(v)-1,indices,fs,roof)
    assert(indices.every(k=>k>=0&&k<points.length))
    assert(points.some(v=>Math.abs(v[1]-s.height(s.l,s.back))<.001))
    if(previous)assert.deepEqual(points,previous)
    else for(const [x,y,z] of points){
      let found=false
      for(let k=0;k<data.length;k+=STRIDE){
        if(Math.abs(data[k]-x)+Math.abs(data[k+1]-y)+Math.abs(data[k+2]-z)<.001){found=true;break}
      }
      assert(found,id+' missing a terrace corner at '+[x,y,z])
    }
    previous=points
  }
  assertNearReplay(land,i,j,block.near)
})
