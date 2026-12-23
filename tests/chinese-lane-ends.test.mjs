import test from 'node:test'
import assert from 'node:assert/strict'
import {add,basis,dir,dot,polygon,sub} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {laneEnds} from '../src/chinese-lane-ends.js'
import {laneWall} from '../src/chinese-lanes.js'

const p=[10_710_548.59,-2_343_220.16],u=dir(.713),q=basis(p,u)
const style={lane:'shikumen',quarter:{region:'zh',district:'lilong',form:'row'},
  seed:37,block:0,variant:1,tex:T.brick,c:0x894f44,trim:0xddc8a2,roof:0x4b4945,ink:0x42312c,
  pattern:{crown:2,windows:3,entrance:0,columns:2}}
const tile=(Mesh=Batch)=>({base:new Mesh(p),near:new Mesh(p)})
function row(sign=1,folded=true,depth=10,height){
  const yard=folded?[q(9,sign*depth),q(9,sign*(depth+6)),q(0,sign*(depth+6))]:[q(0,sign*depth)]
  const f=polygon('home',[p,q(14,0),q(14,sign*depth),...yard],
    {building:'house','roof:shape':'gabled','roof:height':height})
  const roof=roofPlan(f),dy=3.21,y=321.62
  roof.finish={skin:T.greyTile,ridge:true}
  const w={...outsideWall(f,f.p.length-1,2,[f]),y,dy,top:y+2*dy,home:true,
    front:false,open:true,facing:0,windows:[],holes:[],pitched:true,roof}
  return {f,w,roof}
}

function vertices(mesh){
  const {data,indices}=mesh.bake(),pts=[]
  assert.ok(data.every(Number.isFinite))
  assert.ok(indices.every(i=>i>=0&&i<data.length/STRIDE))
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]===T.greyTile)assert.ok(data[i+4]>.42,'coping faces up')
    assert.ok(Math.hypot(data[i+3],data[i+4],data[i+5])>.99,'open reveal or collapsed cap')
    pts.push([data[i],data[i+1],data[i+2],data[i+8]])
  }
  return pts
}

test('a single garden wall carries two separate attic ends, within each true wing and original crest',()=>{
  for(const sign of [-1,1])for(const lane of ['shikumen','court','timber'])for(const block of [0,256,512]){
    const {w,roof}=row(sign),a={...style,lane,block},original=structuredClone(roof)
    const t=tile(),layout=tile(BatchLayout)
    laneEnds(a,w,roof,t)
    laneEnds(a,w,roof,layout)
    assert.deepEqual(roof,original)
    const vents=[0,0]
    for(const k of ['base','near']){
      assert.equal(t[k].n,layout[k].n)
      for(const [x,h,z,tex] of vertices(t[k])){
        const along=-dot([x,z],w.u),d=dot([x,z],w.out)
        assert.ok(along>.059&&along<15.941&&Math.abs(along-10)>.059)
        assert.ok(d>.011&&d<.241)
        const wing=along<10?0:1
        assert.ok(h>w.top+.009&&h<w.top+roof.parts[wing].rise+.114)
        if(tex===T.louver)vents[wing]++
      }
    }
    assert.deepEqual(vents,[4,4])
  }
})

test('wide stepped brick ends have district courses of one, two or three rising shoulders',()=>{
  for(const [span,block,count] of [[9.6,256,1],[9.6,0,2],[12,512,3]]){
    const {w,roof}=row(1,false,span),t=tile()
    laneEnds({...style,block},w,roof,t)
    const tips=new Set()
    for(const [x,h,z,tex] of vertices(t.base)){
      if(tex!==T.greyTile||-dot([x,z],w.u)>span*.5||h>w.top+roof.rise-.02)continue
      tips.add(h)
    }
    // Each raised outer edge and the level length below it.
    assert.equal(tips.size,count*2)
  }
})

test('the true rectangular or octagonal vent fits between jambs and under the lintel, even at a shallow pitch',()=>{
  for(const depth of [4.33,6.11,10.75])for(const lane of ['timber','shikumen'])for(const cold of [false,true]){
    for(const metal of [false,true]){
      const {w,roof}=row(-1,false,depth,depth<5?'1.56':undefined),t=tile()
      roof.finish=metal?{skin:T.seam}:{skin:T.greyTile,ridge:true,cold}
      laneEnds({...style,lane},w,roof,t)
      assert.ok(t.base.n>0)
      const {rise}=roof,r=Math.min(.474,rise*.273)
      const lo=metal?rise*.27:rise*.406-r*(cold?.734:1)
      const hi=metal?lo+.546:rise*.406+r*(cold?.659:1)
      for(const [x,h,z,tex] of [...vertices(t.base),...vertices(t.near)]){
        assert.notEqual(tex,T.louver,'existing vent must not be doubled')
        if(Math.abs(-dot([x,z],w.u)-depth*.5)<.665)assert.ok(h<w.top+lo||h>w.top+hi)
      }
    }
  }
})

test('party walls, partial returns, hips, front treatments and unsupported slopes are never filled',()=>{
  const {w,roof}=row(-1,false)
  for(const [wall,plan,a] of [
    [{front:true},{}],[{open:false},{}],[{gap:.68},{}],[{facing:-1},{},{lane:'timber'}],
    [{},{},{lane:'village'}],[{},{inset:2}],[{},{pyramid:true}],[{},{rise:1.51}],
    [{},{fireWalls:[{p:roof.ps[0].slice()}]}],[{},{main:{}}],[{},{shell:{}}],[{},{utility:{}}],
    [{},{finish:null}],[{len:w.len-.41},{}],[{q:(x,d=0)=>w.q(x,d+.17)},{}]
  ]){
    const t=tile(BatchLayout)
    laneEnds({...style,...a},{...w,...wall},{...roof,...plan},t)
    assert.equal(t.base.n+t.near.n,0)
  }
})

test('both stepped roof ends and timber braces keep street endpoints at each skyline range',()=>{
  for(const sign of [-1,1])for(const lane of ['shikumen','timber']){
    const {w,f,roof}=row(sign),a={...style,lane},t=tile()
    laneWall(t,f,a,w)
    const near=vertices(t.base)
    for(const range of [324,627,1019]){
      const origin=add(p,w.out,range),delta=sub(origin,p),v=[],indices=[]
      districtOutline(f,a,w.y,w.dy*2,2,origin,(x,h,z)=>v.push([x+delta[0],h,z+delta[1]])-1,indices,[f],roof)
      assert.ok(indices.every(i=>i>=0&&i<v.length))
      const seen=new Set()
      for(const [x,h,z] of v){
        if(h<w.top+.28||dot([x,z],w.out)<.01)continue
        seen.add(-dot([x,z],w.u)>10)
        assert.ok(near.some(([a,b,c])=>Math.hypot(a-x,b-h,c-z)<.0001))
      }
      assert.equal(seen.size,2)
    }
  }
})
