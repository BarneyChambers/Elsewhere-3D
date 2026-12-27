import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Ray,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {add,basis,dist,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {roofHeight} from '../src/roof-height.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {ticketBuilding,waystationFront,waystations} from '../src/venues/waystations.js'

const p=[21076244.16,8758249.3],u=[.6,.8]
const model=waystations.find(m=>m.id==='tickets')
const site={p,u,v:normal(u),w:model.w,d:model.d,model,rise:0}
const building={id:'station/buildings/tickets',tags:{building:model.type}}
const city={lang:'ru'}
const hall=civicBuilding({},building,{city},{},site)

function draw(site,C=Batch){
  const tile={base:new C(p),near:new C(p)},reserved=[],room={}
  buildVenue(tile,site,19,(...a)=>reserved.push(a),room)
  return {...tile,reserved,room}
}
test('the station clock keeps its real roof, reserved base and matching eight-sided cap at both distances',()=>{
  assert.equal(hall.model.id,'tickets')
  assert.equal(hall.finish.tex,T.brick)
  assert.equal(ticketBuilding(site,{lang:'sv'}),undefined)
  const stock=draw(site),local=draw(hall),layout=draw(hall,BatchLayout)
  assert.deepEqual(local.room,stock.room)
  assert.deepEqual(local.reserved,stock.reserved)
  for(const key of ['base','near']){
    const {data,indices}=local[key].bake()
    assert(data.every(Number.isFinite))
    assert.equal(data.length,layout[key].n*STRIDE)
    assert.equal(indices.length,layout[key].indices.length)
  }
  const far=[],indices=[]
  venueSkyline(hall,19,p,(...v)=>far.push(v)-1,indices)
  assert(far.length<290&&indices.length&&indices.every(i=>i>=0&&i<far.length))
  assert(far.every(v=>v.every(Number.isFinite)))
  const key=(x,y,z)=>[x,y,z].map(Math.fround).join()
  const base=local.base.bake().data,seen=new Set()
  for(let i=0;i<base.length;i+=STRIDE)seen.add(key(base[i],base[i+1],base[i+2]))
  const cap=far.filter(v=>v[1]>23.789)
  assert(cap.length>40&&cap.every(v=>seen.has(key(...v))))
  const highest=Math.max(...far.map(v=>v[1]))
  assert.equal(far.filter(v=>v[1]===highest).length,8)
  assert(far.some(v=>v[3]===hall.finish.c)&&far.some(v=>v[3]===hall.finish.roof))
})

test('the four clock dials have planar enamel faces and cylindrical rims',()=>{
  const {data,indices}=draw(hall).base.bake()
  const dials=new Set(),face=new Triangle(),n=new Vector3(),vertex=new Vector3()
  let caps=0,rims=0
  for(let i=0;i<indices.length;i+=3){
    const offsets=[0,1,2].map(j=>indices[i+j]*STRIDE)
    if(!offsets.every(k=>data[k+8]===T.enamel&&data[k+9]===0xeedeb5))continue
    face.set(...offsets.map(k=>new Vector3().fromArray(data,k)))
    face.getNormal(n)
    if(offsets.every(k=>n.dot(vertex.fromArray(data,k+3))>.9999)){
      dials.add([n.x,n.z].map(c=>c.toFixed(2)).join())
      caps++
    }else rims++
  }
  assert.equal(dials.size,4)
  assert.equal(caps,4*18)
  assert.equal(rims,4*40)
})

test('Russian ticket hall trusses and masonry leave the sign, entrance and extra corner windows clear',()=>{
  const tile={district:city,base:new Batch(),near:new Batch(),h:([x,z])=>x*.06+z*.02}
  const wall={u:[1,0],q:basis([0,0],[1,0]),flip:1,y:0,top:3.42,mid:6.5,len:13,front:true,dw:1.42,
    windows:[1.625,4.875,8.125,11.375].map(x=>({x,w:Math.abs(x-6.5)<2?1.25:1.68,h:1.7,base:.81}))}
  const door={id:building.id},before={...door},labels=[]
  tile.label=(...args)=>labels.push(args)
  waystationFront({...tile,base:new Batch(),near:new Batch(),label(){}},model,wall,before)
  hall.front(tile,building,hall,wall,'Ticket office',door)
  assert.deepEqual(door,before)
  assert.equal(labels.length,1)
  const [[centre,,y,w,h,title]]=labels
  assert.equal(title,'БИЛЕТНАЯ КАССА')
  const openings=wall.windows.map(({x,w})=>new Box3(
    new Vector3(x-w/2+.003,.815,0),new Vector3(x+w/2-.003,2.505,.123)))
  openings.push(new Box3(new Vector3(5.795,.008,-.05),new Vector3(7.205,2.36,2.48)))
  const rays=[]
  for(const x of [1,6.5,12])for(const offset of [-.48,0,.48])for(const v of [.07,.93]){
    const eye=new Vector3(x,1.54,5.92),target=new Vector3(centre[0]+offset*w,y+h*v,centre[1])
    rays.push([new Ray(eye,target.clone().sub(eye).normalize()),eye.distanceTo(target)])
  }
  const hit=new Vector3()
  for(const batch of [tile.base,tile.near]){
    const {data,indices}=batch.bake()
    for(let i=0;i<indices.length;i+=3){
      const point=j=>new Vector3().fromArray(data,indices[i+j]*STRIDE)
      const t=new Triangle(point(0),point(1),point(2))
      assert(openings.every(box=>!box.intersectsTriangle(t)))
      for(const [ray,length] of rays)if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))
        assert(ray.origin.distanceTo(hit)>length-.001)
    }
  }
})

test('the Borovitsy ticket hall remains enterable and equipped with its walkable ticket-office roof',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.06}))
  const sector=[-66282,-95161,0,'explore'],tile=land.generate(...sector)
  const id='p0/-159/-228/station/buildings/tickets'
  const door=tile.doors.find(d=>d.id===id),room=tile.rooms.find(r=>r.id===id)
  assert.equal(door.venueLeaf,'tickets')
  assert.equal(room.name,'Ticket office')
  assert.equal(room.roofObstacles.length,1)
  assert(room.fittings.some(f=>f.machine==='tickets'))
  assert(Math.abs(roofHeight(room,room.center)-room.top-1.79)<.001)
  const words=['ЭВАКУАЦИЯ','ПО СИГНАЛУ ТРЕВОГИ','РАДИО  88,4 МГц']
  for(const word of words)assert.equal(tile.labels.filter(l=>l.text===word).length,1)
  assert(tile.labels.some(l=>l.text==='БИЛЕТНАЯ КАССА'))
  const space=new Space()
  space.add(tile)
  assert(space.solid(door.p,door.y))
  space.open.add(id)
  const a=add(door.p,door.out,1.46),b=add(door.p,door.out,-.85)
  assert(dist(space.move(a,sub(b,a),door.y),b)<.01)
  assert.deepEqual(land.generate(...sector,'near'),tile.near)
})
