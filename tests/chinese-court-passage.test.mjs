import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,dist,dot,middle,segDist2,sub,tile,unit} from '../src/geo.js'
import {STRIDE,T} from '../src/mesh.js'

// Sample the real facing, including the cap on the stone plinth. A cut
// in collision alone once left a course of bricks across the doorway.
function clearSill(mesh,origin,gate,u,v,y){
  const {data,indices}=mesh,target=sub(gate,origin)
  for(let i=0;i<indices.length;i+=3){
    const at=indices[i]*STRIDE,t=data[at+8]
    if(t!==T.ashlar&&t!==T.slab)continue
    if(data[at+1]>y+1||Math.abs(data[at+4])>.01)continue
    const h=[],x=[],z=[]
    for(let k=0;k<3;k++){
      const j=indices[i+k]*STRIDE,delta=[data[j]-target[0],data[j+2]-target[1]]
      h.push(data[j+1]-y)
      x.push(dot(delta,u))
      z.push(dot(delta,v))
    }
    if(Math.max(...h)<.04||Math.min(...h)>.57||Math.max(...z)<-.01||Math.min(...z)>.116)continue
    assert.ok(Math.min(...x)>.778||Math.max(...x)<-.778,'masonry crosses the walkable opening')
  }
}

function walk(land,d,id,approach){
  const room=d.rooms.find(r=>r.id===id)
  const [a,b,c,e]=room.holes[0],mid=middle(c,e)
  const u=unit(sub(c,e)),v=unit(sub(b,c))
  const q=(x,z)=>add(add(mid,u,x),v,z)
  const lintel=d.solids.find(s=>Math.abs(s.y-room.y-2.48)<.001&&
    segDist2(s.a,c,e)<.0001&&segDist2(s.b,c,e)<.0001)
  assert.ok(lintel)
  assert.ok(Math.abs(dist(lintel.a,lintel.b)-1.64)<.001)
  const gate=middle(lintel.a,lintel.b),x=dot(sub(gate,mid),u)
  assert.ok(Math.abs(x)>.51)
  for(const m of [d.base,d.near])clearSill(m,d.origin,gate,u,v,room.y)
  const space=new Space()
  space.add(d)
  // The work-unit stair is on a streaming seam.
  if(!space.get(gate))space.add(land.generate(...gate.map(tile),0,'explore'))
  const street=add(room.door,v,-.74)
  const path=[street,...approach(x).map(([x,z])=>q(x,z)),gate,q(x,.624),q(0,.624),middle(a,c)]
  const step=(p,dest)=>space.move(p,sub(dest,p),room.y,.34,1.74)
  assert.ok(dist(step(street,path[1]),path[1])>.9)
  space.open.add(id)
  for(const route of [path,path.slice().reverse()]){
    let p=route[0]
    for(const target of route.slice(1)){
      p=step(p,target)
      assert.ok(dist(p,target)<.001,'the player cannot complete the route')
    }
  }
  assert.ok(d.containers.some(c=>c.id===id+'/shelf'))
  assert.ok(d.fixtures.some(c=>c.id===id+'/interior/2/hob'))
  return room
}

test('the Beiping kitchen and locked bedrooms retain their positions and keys beside the court',()=>{
  const land=new Land(new World('Elsewhere',{cacheScale:.08})),d=land.generate(-2522,-6205,0,'explore')
  const id='p2/-77/-190/bchyu5d~a/lot9-7'
  const room=walk(land,d,id,x=>[[0,-6.24],[-.214,-6.24],[-.214,-1.552],[x,-1.552]])
  const kitchen=room.fittings.find(f=>f.type==='kitchen')
  const [,,c,e]=room.holes[0]
  assert.ok(segDist2(middle(c,e),kitchen.p,add(kitchen.p,kitchen.u,kitchen.w/2))<.29)
  assert.deepEqual(room.pockets.map(p=>p.id.slice(id.length)),[
    '/door/bedroom/-1244/743','/door/bathroom/-1023/793','/door/bedroom/-142/380'
  ])
  assert.ok(d.containers.some(c=>c.id===id+'/interior/6'))
})

test('both Huating houses keep their fixtures and allow a return trip around a basin and a dogleg stair',()=>{
  const land=new Land(new World('Halcyon',{cacheScale:.08})),d=land.generate(-177241,148531,0,'explore')
  const block='p0/-425/356/b14qk61w~aaababb/lot'
  const quay=walk(land,d,block+'1-0',x=>[[0,-4.962],[x,-4.962]])
  const timber=walk(land,d,block+'3-0',x=>[[0,-4.608],[1.255,-4.608],[1.255,-1.337],[x,-1.337]])
  assert.equal(quay.stairs.kind,'dogleg')
  const basin=d.containers.find(c=>c.id===timber.id+'/interior/washbasin/1')
  const [,,c,e]=timber.holes[0]
  assert.ok(dist(basin.p,middle(c,e))<.52)
  assert.ok(d.containers.some(c=>c.id===timber.id+'/interior/gunSafe/1'))
})

test('the work-unit house keeps its stair and a continuous court walk across the tile seam',()=>{
  const land=new Land(new World('Halcyon',{cacheScale:.08})),d=land.generate(-8621,-149474,0,'explore')
  const id='p1/-70/-1219/b1euqctr~ba/lot0-0'
  const room=walk(land,d,id,x=>[[0,-4.608],[2.423,-4.608],[2.423,-1.337],[x,-1.337]])
  assert.equal(room.stairs.kind,'well')
  assert.ok(d.containers.some(c=>c.id===id+'/interior/trunk/2'))
})
