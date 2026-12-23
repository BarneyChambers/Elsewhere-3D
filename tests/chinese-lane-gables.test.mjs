import test from 'node:test'
import assert from 'node:assert/strict'
import {add,basis,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {laneGable} from '../src/chinese-lane-gables.js'
import {laneWall} from '../src/chinese-lanes.js'

const p=[-7_451_633.17,1_227_914.23],u=dir(.713),v=normal(u),q=basis(p,u)
const style={lane:'shikumen',quarter:{region:'zh',district:'lilong',form:'row'},
  seed:37,tex:T.brick,c:0x894f44,ink:0x42312c,trim:0xddc8a2,roof:0x4b4945,
  variant:1,pattern:{crown:2,windows:3,entrance:0,columns:2}}
const make=(span=9.4,levels=3)=>{
  const f=polygon('row',[p,q(span,0),q(span,-17.1),q(0,-17.1)],{building:'house','roof:shape':'gabled'})
  const roof=roofPlan(f),y=418.37,dy=3.26
  const wall={...outsideWall(f,0,levels,[f]),y,dy,top:y+dy*levels,open:true,front:true,
    facing:1,home:true,roof,pitched:true,mid:span*.5,dw:1.42,windows:[],holes:[],flip:1}
  return {f,wall,roof}
}
const tile=Mesh=>({near:new Mesh(p),base:new Mesh(p)})
function walk(m){
  const {data}=m.bake(),points=[]
  for(let i=0;i<data.length;i+=STRIDE)points.push([data[i],data[i+1],data[i+2]])
  return points
}

test('front gable wings preserve the original tiled ridge, attic grille and access on either side of a row',()=>{
  const forms=new Set()
  for(const block of [0,256,512])for(const len of [5.24,9.41,13.92]){
    const {wall,roof}=make(len),a={...style,block}
    const b=tile(Batch),layout=tile(BatchLayout)
    const original=structuredClone(roof)
    laneGable(a,wall,roof,b)
    laneGable(a,wall,roof,layout)
    assert.deepEqual(roof,original)
    assert.ok(b.base.n>0)
    forms.add(b.base.n)
    for(const k of ['base','near']){
      assert.equal(b[k].n,layout[k].n)
      for(const [x,h,z] of walk(b[k])){
        const along=dot([x,z],u),depth=dot([x,z],v)
        assert.ok(depth>.011&&depth<.221&&along>.04&&along<len-.04)
        assert.ok(h>wall.top-.058&&h<wall.top+roof.rise-.152)
        assert.ok(Math.abs(along-len*.5)>1.039)
      }
    }
  }
  assert.equal(forms.size,2)
})

test('existing party walls, low pitches, hips and internal or obstructed ends retain their own terminations',()=>{
  const {wall,roof}=make()
  const a={...style,block:256}
  for(const [w,r] of [
    [{open:false},{}],[{front:false},{}],[{len:3.27},{}],
    [{},{inset:2}],[{},{fireWalls:[{}]}],[{},{parts:[roof]}],[{},{shell:{}}],
    [{},{rise:1.21}],[{},{utility:{}}],[{},{depth:5.89}],
    [{},{left:add(roof.left,v,.37),right:add(roof.right,v,.37)}]
  ]){
    const t=tile(BatchLayout)
    laneGable(a,{...wall,...w},{...roof,...r},t)
    assert.equal(t.base.n+t.near.n,0)
  }
})

test('street masonry and cap endpoints match the three horizon passes across a large origin shift',()=>{
  for(const block of [0,256,512]){
    const {f,wall,roof}=make(9.68,1),a={...style,block}
    const t=tile(Batch)
    laneWall(t,f,a,wall)
    const points=walk(t.base),top=wall.top
    for(const range of [326,679,1043]){
      const origin=add(p,v,range),delta=sub(origin,p),vertices=[],indices=[]
      districtOutline(f,a,wall.y,wall.dy,1,origin,(x,h,z)=>
        vertices.push([x+delta[0],h,z+delta[1]])-1,indices,[f],roof)
      assert.ok(indices.every(i=>i>=0&&i<vertices.length))
      const high=vertices.filter(([,h])=>h>top+.24)
      assert.ok(high.length)
      for(const [x,h,z] of high)assert.ok(points.some(([a,b,c])=>Math.hypot(x-a,h-b,z-c)<.0001))
    }
  }
})
