import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {centerBox,centroid,inShape} from '../src/geo.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {gardenBays,housingWall} from '../src/chinese-housing.js'
import {capRise,estateCap,hipCover} from '../src/chinese-estate-caps.js'

const style={quarter:{district:'gardens'},block:32768,variant:1}
const record={year:1998,roof:'flat'}
const near=([x,y,z],[u,v,w])=>Math.abs(x-u)+Math.abs(y-v)+Math.abs(z-w)<.0001

test('a sloping cover belongs to a broad loggia on an early concrete estate',()=>{
  const cap=estateCap({},style,record)
  assert.equal(cap.tile,T.clay)
  assert.equal(estateCap({},style,{...record,year:2005}).tile,T.seam)
  assert.equal(estateCap({},style,{...record,year:2021}),undefined)
  assert.equal(estateCap({},style,{...record,renovated:true}),undefined)
  assert.equal(estateCap({},style,{...record,roof:'hipped'}),undefined)
  assert.equal(estateCap({},{quarter:{district:'workUnits'}},record),undefined)
  const plan={cap,up:1.98,depth:1.21}
  assert.ok(capRise(plan,{span:6.07})>1.1)
  assert.equal(capRise(plan,{span:2.79}),0)
  assert.equal(capRise({...plan,depth:.66},{span:6.07}),0)
})

test('folded ends, the two slopes and ridge all face up and carry across both wall windings',()=>{
  for(const sign of [-1,1])for(const year of [1996,2006]){
    const cap=estateCap({},style,{...record,year})
    const wall={u:[1,0],out:[0,sign],q:(x,d)=>[x,d*sign],len:19,cols:6,gap:2.15,levels:14,index:1}
    const plan=gardenBays(style,wall,cap),bay=plan.stacks[0],crest=51.17
    const head=crest-capRise(plan,bay)
    const mesh=new Batch([0,0]),layout=new BatchLayout([0,0])
    for(const m of [mesh,layout])hipCover(wall,plan,bay,head,crest,m)
    const {data,indices}=mesh.bake()
    assert.equal(layout.n*STRIDE,data.length)
    assert.equal(layout.indices.length,indices.length)
    const sky={indices:[],points:[],point([x,z],y){return this.points.push([x,y,z])-1}}
    hipCover(wall,plan,bay,head,crest,null,sky)
    assert.equal(sky.indices.length,indices.length)
    for(let i=0;i<indices.length;i++){
      const j=indices[i]*STRIDE
      assert.ok(data[j+4]>.1)
      assert.ok(data[j]>=bay.left-.0001&&data[j]<=bay.right+.0001)
      assert.ok(sign*data[j+2]>.017&&sign*data[j+2]<plan.depth+.025)
      assert.ok(data[j+1]>=head-.0001&&data[j+1]<=crest+.0001)
      assert.ok(near(data.slice(j,j+3),sky.points[sky.indices[i]]))
    }
    assert.equal(sky.points.filter(p=>p[1]===crest).length,year<2002?2:4)
  }
})

test('the stock terrace remains clear under every peak on a real eighteen-storey folded plan',()=>{
  const world=new World('Folded Paper 941')
  const blocks=streetFeatures(world,centerBox([-59343.16,-3892539.95],144),16)
  const f=blocks.find(g=>g.id==='p0/-1/-73/blv6z4i~aaaaab/lot6-0')
  const p=centroid(f.p),a=architecture(world,f,p)
  const {height,levels,dy}=massing(f),cap=estateCap(f,a)
  assert.equal(levels,18)
  assert.ok(cap)
  const tile={base:new Batch(p),near:new Batch(p)}
  for(let i=0;i<f.p.length;i++){
    const frame=outsideWall(f,i,levels,blocks)
    if(frame)housingWall(tile,f,a,{...frame,y:0,dy,top:height,windows:[]})
  }
  const {data}=tile.base.bake(),peaks=[]
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]!==cap.tile||data[i+1]<height+.17)continue
    const [x,h,z]=data.slice(i,i+3)
    assert.ok(!inShape([x+p[0],z+p[1]],f))
    assert.ok(h<height+2.452)
    peaks.push([x,h,z])
  }
  assert.ok(peaks.length>=14)
  for(const range of [209,548,1039]){
    // Opposing viewpoints include both sides of the folded plan after
    // panorama culling discards the wall behind the building.
    const vertices=[]
    for(const shift of [-range,range]){
      const origin=[p[0]+shift,p[1]]
      districtOutline(f,a,0,height,levels,origin,(x,y,z)=>vertices.push([x+shift,y,z])-1,[],blocks)
    }
    const top=Math.max(...vertices.map(v=>v[1]))
    assert.ok(top<height+2.452)
    for(const peak of peaks)assert.ok(vertices.some(v=>near(peak,v)),'a tiled crest vanished at '+range)
  }
})
