import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,centroid,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {roofPlan} from '../src/roofline.js'
import {cityRoof} from '../src/city-roofs.js'
import {marketRoof,shopPediment} from '../src/arabian-market-roofs.js'
import {courtFinish} from '../src/arabian-bays.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[25869894.32,9102035.5],top=784.83
const a={quarter:{region:'ar',district:'souk',form:'market'},city:{hot:true},seed:135,block:17,
  c:0xc8ab84,trim:0xe5d5ad,ink:0x665248}
function shop(shape,hand){
  const u=dir(1.859),v=normal(u)
  const f=polygon('stall',[[0,0],[7.8,0],[7.8,12],[0,12]].map(([x,z])=>add(add(origin,u,x),v,z*hand)),
    {building:'retail','roof:shape':shape,'roof:height':'2.34'})
  const roof=roofPlan(f),w={...outsideWall(f,0,3),roof,top,pitched:!!roof.rise}
  return {f,w}
}

test('merchant arches sit on the cornice, clear the actual vent and leave the gutter free',()=>{
  for(const shape of ['gabled','hipped','half-hipped','gambrel'])for(const hand of [-1,1]){
    const {f,w}=shop(shape,hand),plan=shopPediment(a,w,f)
    assert.equal(plan.pair,shape!=='gabled')
    const draw=M=>{
      const tile={base:new M(origin),near:new M(origin)}
      marketRoof(a,w,f,courtFinish(a),tile)
      return tile
    }
    const tile=draw(Batch),layout=draw(BatchLayout),points=[]
    const far={point:(x,z,y,c)=>points.push([x,z,y,c])-1,face:(...face)=>assert.equal(face.length,4)}
    marketRoof(a,w,f,courtFinish(a),null,far)
    assert.equal(points.length,8)
    const upper=top+w.roof.rise*.27
    let seat=false
    for(const part of ['base','near']){
      const {data,indices}=tile[part].bake()
      assert.equal(layout[part].n,tile[part].n)
      assert(data.every(Number.isFinite)&&indices.every(k=>k>=0&&k<tile[part].n))
      const mesh=[]
      for(let k=0;k<data.length;k+=STRIDE){
        const v=[data[k],data[k+2]],x=dot(v,w.u),z=dot(v,w.out),y=data[k+1]
        assert(x>.18&&x<w.len-.18&&z>.245&&z<.55)
        assert(y>=top-.144&&y<top+w.roof.rise)
        if(z<.3){
          seat=true
          assert(y<top-.106)
        }
        mesh.push({x,y,z})
      }
      if(part==='base')for(const [u,v,t] of points){
        assert(mesh.some(({x,y,z})=>Math.abs(x-u)+Math.abs(y-t)+Math.abs(z-v)<.001))
      }
      if(shape==='gabled')for(let j=0;j<indices.length;j+=3){
        const tri=[mesh[indices[j]],mesh[indices[j+1]],mesh[indices[j+2]]]
        assert(tri.every(p=>p.x<=w.len/2-.471)||tri.every(p=>p.x>=w.len/2+.471)||
          tri.every(p=>p.y<upper)||tri.every(p=>p.y>upper+.546))
      }
    }
    assert(seat)
  }
})

test('flat terraces, reserved roofs, side walls and tight service passages keep their original profile',()=>{
  const {w,f}=shop('gabled',1),flat=shop('flat',1)
  assert(!shopPediment(a,flat.w,flat.f))
  for(const change of [{index:1},{levels:1},{gap:.866},{roof:{...w.roof,reservation:{}}}])
    assert(!shopPediment(a,{...w,...change},f))
  assert(!shopPediment({...a,quarter:{...a.quarter,form:'office'}},w,f))
})

const sites=[
  ['Halcyon',-143854,147642,'p0/-345/354/b1isdgqz~aabb/',['lot11-52','lot11-39']],
  ['Elsewhere',-122608,156870,'p1/-1000/1279/boie4yb~bbbb/',['lot3-16','lot1-17']]
]
for(const [seed,i,j,street,lots] of sites)test('the shop roof and lit entrance survive the flight survey in '+street,()=>{
  const world=new World(seed,{cacheScale:.064}),land=new Land(world),b=land.generate(i,j,0,'explore')
  const box=centerBox(add(b.origin,[64,64]),168),seen=new Map()
  const {data}=b.base
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom)
    for(const lot of lots){
      const id=street+lot,f=fs.find(g=>g.id===id),room=b.rooms.find(r=>r.id===id)
      const {height,levels}=massing(f),p=centroid(f.p),a=architecture(world,f,p)
      const roof=cityRoof(f,p,a,levels),door=b.doors.find(d=>d.id===id)
      assert.equal(door.shopLamp.kind,'fascia')
      assert(door.awning.depth>1)
      assert.equal(room.stairs.windows.length,levels)
      assert.equal(room.roof.shape,f.tags['roof:shape'])
      assert.equal(roof.rise,roofPlan(f).rise)
      const points=[],indices=[]
      districtOutline(f,a,room.y,height,levels,b.origin,(...p)=>points.push(p)-1,indices,fs,roof)
      assert(indices.every(k=>k>=0&&k<points.length))
      assert(points.length<=20&&points.some(p=>p[1]>room.top+.4))
      assert(points.every(p=>p[1]<room.top+roof.rise))
      if(seen.has(id))assert.deepEqual(points,seen.get(id))
      else for(const [x,y,z] of points){
        let found=false
        for(let k=0;k<data.length;k+=STRIDE){
          if(Math.abs(x-data[k])+Math.abs(y-data[k+1])+Math.abs(z-data[k+2])<.001){found=true;break}
        }
        assert(found,id+' missing a street corner at '+[x,y,z])
      }
      seen.set(id,points)
    }
  }
  assertNearReplay(land,i,j,b.near)
})
