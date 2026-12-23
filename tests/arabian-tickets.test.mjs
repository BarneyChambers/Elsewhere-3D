import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {add,dot,normal,sub,tile} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {waystations} from '../src/venues/waystations.js'
import {assertNearReplay} from './mesh-replay.mjs'

const p=[-18371204.703,18913215.766],u=[-.6,.8],v=normal(u),y=255.779
const model=waystations.find(m=>m.id==='tickets'),city={lang:'ar'}
const f={id:'p0/-344/354/station/buildings/tickets',tags:{building:'train_station'}}
const site={p,u,v,model,w:model.w,d:model.d,rise:0}
const hall=civicBuilding({},f,{city},{},site)

function sample(Mesh=Batch){
  return {base:new Mesh(p),near:new Mesh(p),district:city,labels:[],
    h:a=>y+.061*dot(sub(a,p),u)-.166,label(...args){this.labels.push(args)}}
}

function roof(venue){
  const t=sample(),room={},reserved=[],sky=[],indices=[]
  buildVenue(t,venue,y,(...a)=>reserved.push(a),room)
  venueSkyline(venue,y,p,(...a)=>sky.push(a)-1,indices)
  assert(sky.every(q=>q.every(Number.isFinite)))
  assert(indices.every(i=>Number.isInteger(i)&&i>=0&&i<sky.length))
  return {t,room,reserved,sky}
}

test('an open lantern above the four dials keeps the clock footprint, ridge and terminal height',()=>{
  const old=roof(site),local=roof(hall)
  assert.equal(civicBuilding({},f,{city:{lang:'en'}},{},site),undefined)
  assert.equal(civicBuilding({},f,{city},{},{...site,model:waystations[0]}),undefined)
  assert.equal(hall.model.title,model.title)
  assert.deepEqual(local.room.roof,old.room.roof)
  assert.deepEqual(local.reserved,old.reserved)
  assert.equal(local.reserved.length,1)
  const peak=r=>Math.max(...r.sky.map(pt=>pt[1]))
  assert.equal(peak(local),peak(old))
  assert(local.sky.length<=240)
  const lamps=local.sky.filter(q=>q[4]===79)
  assert.equal(lamps.length,16)
  const dials=new Set(),z=-site.d*.243
  const {data,indices}=local.t.base.bake()
  assert(data.every(Number.isFinite)&&indices.every(i=>i<local.t.base.n))
  for(let i=0;i<data.length;i+=STRIDE){
    const point=[data[i],data[i+2]],x=dot(point,u),r=dot(point,v)-z,h=data[i+1]-y
    if(data[i+8]===T.enamel&&Math.abs(h-3.229)<.964){
      if(Math.abs(Math.abs(x)-1.599)<.001)dials.add('x'+Math.sign(x))
      if(Math.abs(Math.abs(r)-1.549)<.001)dials.add('z'+Math.sign(r))
    }
    if(h>4.788)assert(Math.abs(x)<1.631&&Math.abs(r)<1.591&&h<7.089)
    if(data[i+8]===T.tube){
      const j=lamps.findIndex(([a,b,c])=>Math.hypot(a-point[0],b-data[i+1],c-point[1])<.001)
      assert(j>=0)
      lamps.splice(j,1)
    }
  }
  assert.equal(lamps.length,0)
  assert.equal(dials.size,4)
})

test('the frieze frames the lit ticket sign and clears both close window jambs and the full entry',()=>{
  for(const flip of [-1,1])for(const front of [true,false]){
    const q=(x,d=0)=>add(add(p,u,x),v,flip*d)
    const len=front?13:8.7,mid=len*.5,cols=front?4:3,dw=1.42
    const windows=Array.from({length:cols},(_,i)=>({x:(i+.5)*len/cols,
      base:y+.81,w:front&&(i===1||i===2)?1.346:1.678,h:1.7}))
    const wall={q,u,flip,y,len,cols,dw,mid,front,windows,top:y+3.42}
    const t=sample(),layout=sample(BatchLayout)
    let depth
    for(const batch of [t,layout]){
      const door={id:f.id,out:v.map(x=>x*flip)}
      hall.front(batch,f,hall,wall,'Ticket office',door)
      assert.equal(batch.labels.length,front?1:0)
      if(!front)continue
      const [pt,,bottom,w,h,text,,side,style,reserved]=batch.labels[0]
      assert.deepEqual([w,h,text,side],[2.77,.522,'شباك التذاكر',flip])
      assert(style.rtl&&style.glow&&reserved)
      assert.equal(bottom,y+2.576)
      assert.equal(door.awning.depth,2.114)
      assert.notEqual(door.awning.left,door.awning.right)
      assert.equal(door.shopLamp.gap,1.451)
      depth=dot(sub(pt,p),v)*flip
    }
    const box=(x,b,w,h,d,D)=>new Box3(new Vector3(x-w*.5+.001,b+.001,d),new Vector3(x+w*.5-.001,b+h-.001,D))
    const clear=windows.map(o=>box(o.x,o.base,o.w,o.h,-.05,.32))
    if(front)clear.push(box(mid,y,dw,2.37,-.121,2.5),box(mid,y+2.576,2.77,.522,depth,3.1))
    for(const layer of ['base','near']){
      const {indices,data}=t[layer].bake(),points=[]
      assert.equal(t[layer].n,layout[layer].n)
      assert.equal(indices.length,layout[layer].indices.length)
      assert(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const vec=[data[i],data[i+2]]
        points.push(new Vector3(dot(vec,u),data[i+1],dot(vec,v)*flip))
        if(data[i+8]===T.fret)assert(data[i+7]>=0&&data[i+7]<=1)
      }
      for(let i=0;i<indices.length;i+=3){
        const triangle=new Triangle(points[indices[i]],points[indices[i+1]],points[indices[i+2]])
        for(const gap of clear)assert(!gap.intersectsTriangle(triangle),layer+' obscures an opening or the ticket sign')
      }
    }
  }
})

test('a passenger in برج الواحة can cross the sector edge from the platform into the actual ticket hall',()=>{
  const land=new Land(new World('Halcyon',{cacheScale:.08})),space=new Space()
  const i=-143525,j=147760
  const hall=land.generate(i,j,0,'explore'),platform=land.generate(i,j-1,0,'explore')
  space.add(hall);space.add(platform)
  const door=hall.doors.find(d=>d.id===f.id),room=hall.rooms.find(r=>r.id===f.id)
  assert.equal(room.venue,'tickets')
  assert.equal(door.venueLeaf,'tickets')
  assert(room.fittings.some(o=>o.machine==='tickets')&&room.fittings.some(o=>o.departures))
  assert(room.fittings.some(o=>o.teller))
  assert.equal(room.roofObstacles.length,1)
  assert.equal(hall.labels.filter(l=>l.text==='شباك التذاكر'&&l.style?.rtl).length,1)
  assert(platform.fixtures.some(o=>o.id==='p0/-344/354/station/platform'&&o.service==='Rail'))
  assert(space.solid(door.p,door.y,.275))
  space.open.add(f.id)
  assert(!space.solid(door.p,door.y,.275))
  const start=add(door.p,door.out,.71),inner=space.move(start,door.out.map(x=>x*-1.53),door.y,.275)
  assert.deepEqual(start.map(tile),[i,j-1])
  assert.deepEqual(inner.map(tile),[i,j])
  assert.equal(space.room(inner,door.y)?.id,f.id)
  assertNearReplay(land,i,j,hall.near)
})
