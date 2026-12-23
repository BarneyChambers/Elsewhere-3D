import test from 'node:test'
import assert from 'node:assert/strict'
import {add,basis,dir,dot,polygon,sub} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {hipReturn} from '../src/chinese-hip-returns.js'
import {laneWall} from '../src/chinese-lanes.js'

const p=[10_710_548.59,-2_343_220.16],q=basis(p,dir(.713))
const style={lane:'shikumen',quarter:{region:'zh',district:'lilong',form:'walkup'},
  seed:37,block:0,variant:1,tex:T.brick,c:0x894f44,trim:0xddc8a2,roof:0x4b4945,ink:0x42312c,
  pattern:{crown:2,windows:3,entrance:0,columns:2}}
const tile=(Mesh=Batch)=>({base:new Mesh(p),near:new Mesh(p)})

function house(sign=1,folded=false,levels=4,skin=T.greyTile,depth=10){
  const yard=folded?[q(9,sign*depth),q(9,sign*(depth+6)),q(0,sign*(depth+6))]:[q(0,sign*depth)]
  const f=polygon('home',[p,q(15,0),q(15,sign*depth),...yard],
    {building:'apartments','roof:shape':'hipped'})
  const roof=roofPlan(f),dy=3.24,y=321.62
  roof.finish={skin,colour:0x34424b}
  const w={...outsideWall(f,f.p.length-1,levels,[f]),y,dy,top:y+levels*dy,home:true,
    front:false,open:true,facing:0,windows:[],holes:[],pitched:true,roof}
  for(let level=0;level<levels;level++)for(let k=0;k<w.cols;k++){
    w.windows.push({level,k,x:(k+.5)*w.len/w.cols,w:1.664,base:y+level*dy+.81,h:1.7})
  }
  return {f,w,roof}
}

function mesh(batch,w){
  const {data,indices}=batch.bake(),points=[]
  assert.ok(data.every(Number.isFinite))
  assert.ok(indices.every(i=>i>=0&&i<data.length/STRIDE))
  for(let i=0;i<data.length;i+=STRIDE){
    const p=[data[i],data[i+2]],h=data[i+1],tex=data[i+8]
    assert.ok(Math.hypot(data[i+3],data[i+4],data[i+5])>.99,'collapsed edge')
    if(tex===T.greyTile||tex===T.roof)assert.ok(data[i+4]>.35,'upper tile normal')
    points.push({x:w.len+dot(p,w.u),z:dot(p,w.out),h,tex})
  }
  const faces=[]
  for(let i=0;i<indices.length;i+=3)faces.push([points[indices[i]],points[indices[i+1]],points[indices[i+2]]])
  return {points,faces}
}

test('clay, slate and standing-seam hip returns fit either winding without shading across real glazing cuts',()=>{
  for(const sign of [-1,1])for(const lane of ['court','shikumen','timber'])for(const skin of [T.roof,T.greyTile,T.seam]){
    for(const folded of [false,true])for(const gap of [1.65,2.15]){
      const {w,roof}=house(sign,folded,folded?4:3,skin)
      w.gap=gap
      const a={...style,lane,block:folded?512:0,city:{frozen:sign<0}}
      const saved=structuredClone(roof),t=tile(),layout=tile(BatchLayout)
      assert.equal(hipReturn(a,w,roof,t),true)
      assert.equal(hipReturn(a,w,roof,layout),true)
      assert.deepEqual(roof,saved)
      for(const k of ['base','near']){
        assert.equal(t[k].n,layout[k].n)
        const {points,faces}=mesh(t[k],w)
        for(const {x,z,h} of points){
          assert.ok(x>=-.00001&&x<=w.len+.00001)
          assert.ok(z>=-.00001&&z<gap-1.098)
          assert.ok(h>w.top-w.dy-.421&&h<w.top+.684)
        }
        for(const face of faces){
          const x=face.map(p=>p.x),h=face.map(p=>p.h)
          for(const o of w.windows)assert.ok(Math.max(...x)<o.x-o.w*.5||Math.min(...x)>o.x+o.w*.5||
            Math.max(...h)<o.base||Math.min(...h)>o.base+o.h,'a crosspiece spans a window')
        }
      }
    }
  }
})

// Project onto a specific triangle of the underside, including either
// side of its diagonal at a swept corner.
function onSheet(p,[a,b,c]){
  const area=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
  const d=area(a,b,c)
  if(Math.abs(d)<.00001)return false
  const u=area(p,b,c)/d,v=area(a,p,c)/d,w=1-u-v
  return Math.min(u,v,w)>-.00001&&Math.abs(p.h-a.h*u-b.h*v-c.h*w)<.0001
}

test('both edges of every corbel seat against the actual triangles of the folded soffit',()=>{
  for(const sign of [-1,1])for(const span of [5.4,7.89,12.36])for(const block of [0,256,512]){
    const {w,roof}=house(sign,false,4,T.greyTile,span),t=tile()
    assert.ok(hipReturn({...style,lane:'timber',block},w,roof,t))
    const {points,faces}=mesh(t.base,w),near=mesh(t.near,w).points
    const d=Math.max(...points.map(p=>p.z))
    const tips=near.filter(p=>Math.abs(p.z-d*.738)<.00001||Math.abs(p.z-d*.541)<.00001)
    assert.ok(tips.length>=8,'must include both eave and secondary ledge')
    for(const p of tips)assert.ok(faces.some(f=>f[0].tex===T.wood&&onSheet(p,f)),'unseated knee')
  }
})

test('the hipped end defers to tight gaps, older awnings, porches, partial wings and protected roofs',()=>{
  const {w,roof}=house()
  for(const [wall,plan,extra] of [
    [{front:true},{}],[{open:false},{}],[{gap:1.623},{}],[{levels:1},{}],[{plaza:true},{}],
    [{windows:[{base:w.top-2.2,h:2}]},{}],
    [{bay:true},{}],[{dock:true},{}],[{facing:-1},{},{lane:'timber'}],[{},{},{lane:'village'}],
    [{},{main:{}}],[{},{utility:{}}],[{},{fireWalls:[{}]}],[{},{shell:{}}],[{},{pyramid:true}],
    [{},{finish:null}],[{},{inset:0}],[{},{rise:.83}],[{len:w.len-.23},{}],[{q:(x,d=0)=>w.q(x,d+.06)},{}],
    [{},{parts:[roof,roof]}]
  ]){
    const t=tile(BatchLayout)
    assert.equal(hipReturn({...style,...extra},{...w,...wall},{...roof,...plan},t),false)
    assert.equal(t.base.n+t.near.n,0)
  }
  for(const {w,roof} of [house(1,false,2),house(-1,false,4),house(1,true,3)]){
    w.store=w.levels===4
    if(w.levels===3)w.windows.push({base:w.top-w.dy-.144,h:1.633,w:1.3,x:1.7})
    const t=tile()
    assert.ok(hipReturn(style,w,roof,t))
    for(const b of [t.base,t.near])assert.ok(mesh(b,w).points.every(v=>v.h>w.top-.8))
  }
})

test('both raised outer rolls match the street mesh through three panorama distances and an origin shift',()=>{
  for(const sign of [-1,1])for(const folded of [true,false])for(const lane of ['shikumen','timber']){
    const {w,f,roof}=house(sign,folded),a={...style,lane},t=tile()
    laneWall(t,f,a,w)
    const tips=mesh(t.base,w).points.filter(v=>v.h>w.top+.24&&v.z>.69)
    assert.ok(tips.length>0)
    for(const range of [326,679,1043]){
      const origin=add(p,w.out,range),delta=sub(origin,p),v=[],indices=[]
      districtOutline(f,a,w.y,w.dy*w.levels,w.levels,origin,(x,h,z)=>{
        const pos=[x+delta[0],z+delta[1]]
        return v.push({x:w.len+dot(pos,w.u),h,z:dot(pos,w.out)})-1
      },indices,[f],roof)
      assert.ok(indices.every(i=>i>=0&&i<v.length))
      for(const t of tips)assert.ok(v.some(s=>Math.hypot(t.x-s.x,t.h-s.h,t.z-s.z)<.0001),'missing corner')
    }
  }
})
