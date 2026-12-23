import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,dir,dist,dot,lerp,normal,rect,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const origin=[18932137.2479,4322583.7936],u=dir(.4129),v=normal(u),y=136.22956
const regional={city:{lang:'zh',key:181}}
function yard(i,len=15.56){
  return {id:'p2/4529/1034~p2/4530/1035/farm'+i+(i%2?'/barn':'/store'),
    tags:{building:i%2?'barn':'shed'},p:rect(origin,u,len,8.36)}
}

test('yard finishes leave houses, equipped venues, other languages and authored roofs alone',()=>{
  const f=yard(2),fallback=g=>civicBuilding({},g,regional,{})
  assert(fallback(f))
  assert(!fallback({...f,id:'p1/1/2/factory/barn'}))
  assert(!fallback({...f,tags:{building:'farm'}}))
  assert(!fallback({...f,tags:{...f.tags,name:'Enamel works'}}))
  assert(!fallback({...f,holes:[f.p]}))
  assert(!civicBuilding({},f,regional,{utility:{}}))
  assert(!civicBuilding({},f,regional,{rise:1.74}))
  assert(!civicBuilding({},f,regional,{},{model:{id:'business'}}))
  assert(!civicBuilding({},f,{city:{lang:'ja'}},{}))
})

test('loading roofs and stepped gable walls carry the same silhouette without covering the usable roof',()=>{
  const heights=new Set()
  for(let i=0;i<14;i++){
    const hall=civicBuilding({},yard(i),regional,{}),room={roofObstacles:[[origin,u,1.175,.85]]}
    const draw=Type=>{
      const tile={base:new Type(origin),near:new Type(origin)}
      buildVenue(tile,hall,y,()=>assert.fail('another obstacle on the slab'),room)
      return tile
    }
    const tile=draw(Batch),layout=draw(BatchLayout)
    assert.deepEqual(room,{roofObstacles:[[origin,u,1.175,.85]]})
    const detail=[],far=[],indices=[]
    for(const key of ['base','near']){
      const {data,indices}=tile[key].bake()
      assert.equal(data.length,layout[key].n*STRIDE)
      assert.equal(indices.length,layout[key].indices.length)
      assert(data.every(Number.isFinite))
      for(let j=0;j<data.length;j+=STRIDE){
        const p=[data[j],data[j+2]],h=data[j+1]-y
        assert(Math.abs(dot(p,u))>hall.w*.5-.064||Math.abs(dot(p,v))>hall.d*.5-.064)
        if(key==='base')detail.push([p[0],h,p[1]])
        assert(h> -1.08)
      }
    }
    venueSkyline(hall,y,origin,(x,h,z)=>far.push([x,h-y,z])-1,indices)
    assert(indices.every(i=>i>=0&&i<far.length))
    const matches=(a,b)=>a.every(p=>b.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<.00002))
    assert(matches(detail,far)&&matches(far,detail))
    heights.add(Math.round(100*Math.max(...detail.map(p=>p[1]))))
  }
  assert.equal(heights.size,3)
})

test('vent screens, jambs and posted sheets fit a narrow pier without masking windows or the door',()=>{
  for(const len of [9.356,15.566,20.419,33.49]){
    const f=yard(Math.floor(len),len),hall=civicBuilding({},f,regional,{})
    const mid=len*.5,cols=Math.floor(len/4.5),q=basis([0,0],[1,0]),labels=[]
    const tile={base:new Batch(),near:new Batch(),label(...args){labels.push(args)}}
    const windows=Array.from({length:cols},(_,k)=>({x:len*(k+.5)/cols,w:2.3,h:.94,base:.81}))
      .filter(o=>Math.abs(o.x-mid)>2.1)
    const wall={len,mid,cols,q,u:[1,0],y:0,top:3.42,dw:1.42,front:true,windows,flip:1}
    const door={id:f.id}
    hall.notice()
    hall.front(tile,f,hall,wall,'',door)
    assert.deepEqual(door,{id:f.id})
    assert.equal(labels[0][5],'疏散通知')
    const free=windows.map(o=>new Box3(new Vector3(o.x-1.147,.813,0),new Vector3(o.x+1.147,1.747,.316)))
    free.push(new Box3(new Vector3(mid-.707,.007,-.06),new Vector3(mid+.707,2.364,1.21)))
    for(const mesh of [tile.base,tile.near]){
      const {data,indices}=mesh.bake()
      for(let j=0;j<indices.length;j+=3){
        const p=k=>new Vector3().fromArray(data,indices[j+k]*STRIDE)
        const tri=new Triangle(p(0),p(1),p(2))
        assert(free.every(b=>!b.intersectsTriangle(tri)))
      }
    }
  }
})

test('the original shed door still reaches the counter and opens back onto the driveway',()=>{
  const d=new Land(new World('Salt-1XQQGTC',{cacheScale:.08})).generate(36344,-150204,0,'explore')
  const id='p0/87/-360~p1/296/-1225/farm60/shed',room=d.rooms.find(r=>r.id===id),door=d.doors.find(r=>r.id===id)
  assert.equal(room.type,'tools')
  assert.equal(room.roofObstacles.length,1)
  assert.equal(room.walls.flatMap(w=>w.holes).filter(o=>!o.door).length,8)
  const space=new Space()
  space.add(d)
  assert(space.solid(door.p,room.y,.34,1.74))
  space.open.add(id)
  const q=(x,z)=>add(add(door.p,door.u,x),door.out,-z)
  const route=[q(0,-2.07),door.p,q(0,1.127),q(-2.2368,2.61)]
  assert(dist(route.at(-1),room.fittings.find(f=>f.type==='counter').p)<1.8)
  const both=route.concat(route.slice(0,-1).reverse())
  let p=both[0],h=space.ground(p,room.y)
  for(let j=1;j<both.length;j++){
    const a=both[j-1],b=both[j],n=Math.ceil(dist(a,b)/.116)
    for(let i=1;i<=n;i++){
      const next=lerp(a,b,i/n)
      p=space.move(p,sub(next,p),h,.34,1.74)
      assert(dist(p,next)<.017)
      h=space.ground(p,h)
    }
  }
})
