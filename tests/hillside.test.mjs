import test from 'node:test'
import assert from 'node:assert/strict'
import {stairGait} from '../src/treads.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {roomBatch} from '../src/interior.js'
import {Space} from '../src/space.js'
import {tile,centerBox,centroid,dist,basis} from '../src/geo.js'
import {inspect} from '../src/inspection.js'
import {STRIDE,T} from '../src/mesh.js'

test('the Yorkbridge garden path connects the final riser to the seat and survives detail streaming',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const f=w.query(centerBox([836887,588966.9],64),19).find(f=>f.split&&f.tags['addr:housenumber']==='64'&&f.tags['addr:street']==='Yorkbridge Road')
  const {u,origin,garden,head,endPlot,gardenId}=f.split,q=basis(origin,u)
  const [i,j]=centroid(f.p).map(tile),d=land.generate(i,j,0)
  const coarse=land.generate(i,j,0,'coarse'),close=land.generate(i,j,0,'near')
  assert.deepEqual(close,d.near)
  assert.deepEqual(coarse.detailLayout,[d.near.data.length/STRIDE,d.near.indices.length])
  assert.deepEqual(coarse.containers,d.containers)
  assert(d.containers.some(c=>c.id===gardenId+'/herbs'))
  const space=new Space()
  space.add(d)
  const rooms=d.rooms.filter(r=>r.propertyId===f.id)
  assert.equal(rooms.length,2)
  for(const room of rooms)assert.deepEqual(room.shelter?.p,f.p)
  for(let z=head+.1;z<endPlot-1.4;z+=.17){
    const p=q(0,z)
    if(!space.get(p))space.add(land.generate(...p.map(tile),0))
    assert(!space.solid(p,garden,.33))
    assert(Math.abs(space.ground(p,garden)-garden)<.025)
  }
  // Sample the actual dressing in the walkable strip, in house space.
  const faces=new Set(),data=close.data
  let first=Infinity,last=-Infinity,legs=0
  for(let k=0;k<data.length;k+=STRIDE){
    const x=d.origin[0]+data[k]-origin[0],z=d.origin[1]+data[k+2]-origin[1]
    const along=z*u[0]-x*u[1],across=Math.abs(x*u[0]+z*u[1])
    // The decorative iron fence material cuts holes in solid supports.
    if(Math.abs(across-.79)<.05&&Math.abs(along-endPlot+.72)<.25&&Math.abs(data[k+1]-garden)<.025){
      assert.equal(data[k+8],T.metal)
      legs++
    }
    if(data[k+8]!==T.slab||data[k+4]<.99||Math.abs(data[k+1]-garden)>.025)continue
    if(across>.779||along<head-.03||along>endPlot)continue
    first=Math.min(first,along);last=Math.max(last,along);faces.add(data[k+9])
  }
  assert(legs>=4)
  assert(first<head+.06&&last>endPlot-1.2&&faces.size>=3)
})

test('a split home keeps its clothes cache below the sill and its appliances on the floor',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const f=w.query(centerBox([836887,588966.9],64),19).find(f=>f.split&&f.tags['addr:housenumber']==='64'&&f.tags['addr:street']==='Yorkbridge Road')
  const d=land.generate(...centroid(f.p).map(tile),0)
  const room=d.rooms.find(r=>r.propertyId===f.id&&r.id!==f.id)
  const chest=room.fittings.find(c=>c.type==='wardrobe'),fridge=room.fittings.find(c=>c.type==='fridge')
  const cache=d.containers.find(c=>c.id===room.id+'/interior/7')
  assert(chest.h>.6&&chest.h<.74&&!chest.model)
  assert.deepEqual(cache.p,chest.p)
  assert(Math.abs(cache.y-room.y-chest.h)<.001)
  assert.equal(cache.fitting,'wardrobe')
  const walls=d.solids.filter(s=>s.entity===cache.id)
  assert.equal(walls.length,4)
  assert(walls.every(s=>s.h===chest.h))
  assert.equal(room.finish.tex,T.fir)
  const {data}=roomBatch(room)
  let knots=0
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]!==T.rug)continue
    assert(data[i+6]>=0&&data[i+6]<=1&&data[i+7]>=0&&data[i+7]<=1)
    knots++
  }
  assert(knots>=12)
  for(const f of [fridge,chest]){
    let bottom=Infinity,top=0
    for(let i=0;i<data.length;i+=STRIDE){
      const x=data[i]+room.center[0]-f.p[0],z=data[i+2]+room.center[1]-f.p[1]
      const [a,b]=f.u
      if(Math.abs(x*a+z*b)>f.w*.5+.01||Math.abs(z*a-x*b)>f.d*.5+.01)continue
      if(data[i+8]!==T.wood&&data[i+8]!==T.metal)continue
      const y=data[i+1]-room.y
      if(y>f.h+.005)continue
      bottom=Math.min(bottom,y)
      top=Math.max(top,y)
    }
    assert(Math.abs(bottom)<.001,f.type+' plinth')
    assert(Math.abs(top-f.h)<.001,f.type+' height')
  }
})

test('front door, split rooms, rear landing and raised garden form one walk across sector seams',()=>{
  const w=new World('barney'),land=new Land(w),space=new Space()
  const fs=w.query(centerBox([224226,2485907],640),19)
  const homes=fs.filter(f=>f.split)
  assert.ok(homes.length>=6)
  let seams=0
  for(const home of homes){
    const s=home.split,q=basis(s.origin,s.u)
    for(const p of [s.origin,centroid(home.p),q(0,s.endPlot)])if(!space.get(p)){
      const d=land.generate(...p.map(tile),0)
      assert.ok(d.base.data.every(Number.isFinite))
      assert.ok(d.near.data.every(Number.isFinite))
      space.add(d)
    }
    if(space.get(s.origin)!==space.get(q(0,s.endPlot)))seams++
    const rooms=Array.from(space.sectors.values()).flatMap(d=>d.rooms).filter(r=>r.propertyId===home.id)
    assert.equal(rooms.length,2)
    assert.ok(rooms.every(r=>!r.garage))
    assert.ok(!space.get(s.origin).drives?.some(d=>d.id===home.id+'/garage-drive'))
    for(const r of rooms)assert.ok(roomBatch(r).data.every(Number.isFinite))
    assert.equal(space.room(q(0,1)).y,s.front)
    assert.equal(space.room(q(0,s.depth-1)).y,s.rear)
    for(const [d,h,id] of [[0,s.front,home.id],[s.depth,s.rear,home.id+'/rear']]){
      assert.ok(space.solid(q(0,d),h,.33))
      space.open.add(id)
      assert.equal(space.solid(q(0,d),h,.33),false)
    }
    for(const [a,b,steps,outdoor] of [[s.start,s.end,s.count,false],[s.foot,s.head,18-s.count,true]]){
      for(const direction of [1,-1]){
        const p=q(0,(a+b)*.5),y=space.ground(p)
        const yaw=Math.atan2(-s.u[1]*direction,-s.u[0]*direction)
        const gait=stairGait({space,p,y,yaw})
        assert.ok(gait,home.id+' fails to follow the '+(outdoor?'garden':'inside')+' steps')
        assert.equal(gait.s.steps,steps)
        assert.equal(gait.travel,direction)
        assert.ok(Math.abs(gait.width*steps-(b-a))<.0001)
        assert.equal(gait.s.indoor,!outdoor)
        assert.equal(stairGait({space,p,y:y+3.3,yaw}),undefined)
      }
    }
    for(const direction of [1,-1]){
      const pathEnd=(s.head+s.endPlot)*.5
      const start=direction>0?-.45:pathEnd
      let p=q(0,start),y=space.ground(p)
      for(let d=start;d>=-.45&&d<=pathEnd;d+=direction*.083){
        const target=q(0,d)
        p=space.move(p,[target[0]-p[0],target[1]-p[1]],y,.33,1.74)
        assert.ok(dist(p,target)<.001,home.id+' blocked at '+d)
        const level=space.ground(p,y)
        assert.ok(Math.abs(level-y)<.084,home.id+' jump at '+d)
        y=level
      }
      assert.ok(Math.abs(y-(direction>0?s.garden:s.front))<.02)
    }
    assert.ok(space.solid(q(0,s.endPlot),s.garden,.33))
    assert.ok(space.nearby(q(0,s.endPlot),'containers',14).some(f=>f.id===s.gardenId+'/herbs'))
    assert.equal(land.relief.height(...s.origin),w.groundAt(...s.origin))
  }
  assert.ok(seams>0)
  assert.equal(inspect(w,centroid(homes[0].p)).lot.split.garden,homes[0].split.garden)
})
