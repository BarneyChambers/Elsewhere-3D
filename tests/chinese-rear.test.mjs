import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {streetFeatures} from '../src/street-lots.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {basis,centerBox,dir,dist,dot,normal,sub} from '../src/geo.js'
import {rearYard,paveYard,serviceGallery,yardStone} from '../src/chinese-rear-plan.js'
import {rearWall} from '../src/chinese-rear.js'

const origin=[-17146173.163,5666872.631],u=dir(.586),q=basis(origin,u)
const design={plan:'court'}
function feature(sign,district='lilong'){
  const p=[[-9,-7],[9,-7],[9,6.16],[5.5,6.16],[5.5,0],[-5.5,0],[-5.5,4.51],[-9,4.51]]
  return {id:'house',p:p.map(([x,z])=>q(x,sign*z)),
    tags:{building:'house','elsewhere:fabric':'1','elsewhere:district':'zh/'+district+'/row'}}
}

function painted(yard,offset){
  const points=[]
  let x=offset[0],z=offset[1],angle=0
  const ctx={
    save(){},restore(){},
    translate(a,b){x+=a;z+=b},
    rotate(t){angle+=t},
    fillRect(a,b,w,d){
      assert.ok(w>0&&Math.abs(d)>.012)
      const position=basis([x,z],dir(angle))
      for(const i of [.002,.5,.998])for(const j of [.002,.5,.998]){
        const p=position(a+i*w,b+j*d)
        assert.ok(yardStone(yard,p),'paint outside the weed exclusion')
        points.push(p)
      }
    }
  }
  paveYard(ctx,yard,offset,(_,shade)=>shade,3)
  return points
}

test('asymmetric housing yards stop at the short return, keep planted beds and meet across sectors',()=>{
  for(const district of ['lilong','quay','workUnits'])for(const sign of [1,-1]){
    const f=feature(sign,district),yard=rearYard(f,design)
    assert.ok(yard)
    assert.ok(yardStone(yard,q(0,.491*sign)))
    assert.ok(yardStone(yard,q(yard.jog,3.97*sign)))
    assert.ok(!yardStone(yard,q(3.67,3.71*sign)))
    assert.ok(!yardStone(yard,q(5.312,4.93*sign)))
    const a=painted(yard,q(56,25)),b=painted(yard,q(-72,25))
    assert.ok(a.length>90)
    for(let i=0;i<a.length;i++)assert.ok(dist(a[i],b[i])<.00001)
  }
  const f=feature(1)
  assert.ok(!rearYard(f,{plan:'ring'}))
  assert.ok(!rearYard({...f,holes:[[q(0,1)]]},design))
  assert.ok(!rearYard(feature(1,'exchange'),design))
  f.p[3]=q(5.13,5.72)
  assert.ok(!rearYard(f,design))
})

test('the real two-wing Nanshui house has an inset service apron within its uneven garden',()=>{
  const w=new World('Halcyon',{cacheScale:.08})
  const rows=streetFeatures(w,centerBox([-6497926.839,-11024084.915],29),19)
  const f=rows.find(r=>r.id==='p1/-414/-702/b1nq3uf/lot3-2')
  const yard=rearYard(f)
  assert.ok(yard.half>5.6)
  assert.ok(yard.d>4.34&&yard.d<4.54)
  assert.ok(!yardStone(yard,f.p[3])&&!yardStone(yard,f.p[6]))
  assert.ok(painted(yard,[-6497920,-11024128]).length>99)
})

function back(len,levels,wide){
  const cols=Math.floor(len/2.7),step=len/cols,windows=[],dy=3.3,y=68.165
  for(let level=0;level<levels;level++)for(let k=0;k<cols;k++)
    windows.push({x:step*(k+.5),k,level,w:wide?Math.min(step-.5,2.5):1.278,h:1.7,base:y+level*dy+.81})
  return {u,q,index:4,y,len,dy,cols,levels,windows,open:true,gap:2.15}
}

function clear(mesh,w){
  const {data,indices}=mesh.bake()
  assert.ok(data.every(Number.isFinite))
  const point=i=>{
    const k=indices[i]*STRIDE,p=[data[k],data[k+2]]
    return {x:dot(p,u),y:data[k+1],depth:dot(p,normal(u))}
  }
  for(let i=0;i<indices.length;i+=3){
    const pts=[point(i),point(i+1),point(i+2)]
    for(const {x,y,depth} of pts){
      assert.ok(x>0&&x<w.len)
      assert.ok(depth>=-.001&&depth<w.gap)
      if(y<w.y+2.2)assert.ok(depth<.301,'a ground fitting extends into the walking aisle')
    }
    for(const cut of w.windows){
      assert.ok(pts.every(p=>p.x<=cut.x-cut.w*.5)||pts.every(p=>p.x>=cut.x+cut.w*.5)||
        pts.every(p=>p.y<=cut.base)||pts.every(p=>p.y>=cut.base+cut.h),'a fitting crosses a window')
    }
  }
}

test('drying racks, lamp shades, carved frames and sill gardens leave the glass cuts and aisle clear',()=>{
  for(const [len,levels,wide] of [[11.229,2,false],[6.04,3,true],[4.879,1,false],[3.29,1,true]]){
    const w=back(len,levels,wide)
    for(const a of [{lane:'shikumen',seed:49},{quay:'lime',seed:18}]){
      const build=Type=>{
        const t={base:new Type(origin),near:new Type(origin)}
        rearWall(t,{...a,ink:0x482b1a,roof:0x454341},w)
        return t
      }
      const tile=build(Batch),layout=build(BatchLayout)
      assert.ok(tile.near.n>0)
      for(const k of ['base','near']){
        assert.equal(tile[k].n,layout[k].n)
        assert.equal(tile[k].indices.length,layout[k].indices.length)
        clear(tile[k],w)
      }
      if(levels>1){
        const g=serviceGallery(a,w)
        assert.ok(g&&g.d<1)
        const {data}=tile.near.bake()
        assert.ok(data.some((x,i)=>i%STRIDE===8&&x===T.cloth))
      }
    }
  }
})

test('existing river galleries, tenants and narrow aprons have priority over the drying rack',()=>{
  const a={quay:'timber',seed:1882},w=back(7.6,2,false)
  for(const change of [{front:true},{river:true},{store:true},{dock:true},{open:false},{index:3},{gap:.918}]){
    assert.equal(serviceGallery(a,{...w,...change}),undefined)
  }
  assert.equal(serviceGallery({seed:36},w),undefined)
})
