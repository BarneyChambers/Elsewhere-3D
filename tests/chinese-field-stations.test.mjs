import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,dist,lerp,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {fieldStore,stations} from '../src/venues/field-stations.js'
import {farms} from '../src/venues/farms.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const equipment=[...stations,...stations.filter(m=>m.id==='sawmill'||m.id==='weather-station').map(fieldStore)]
const city={lang:'zh',key:537}
function design(model){
  const p=[4653936.831,-19226842.811],u=[.8,.6],v=normal(u)
  const f={id:'p2/1/1~p2/2/1/farm18/'+(model.storageFor?'store':model.field?'shed':'barn'),
    tags:{building:model.field?'shed':'barn'}}
  const site={model,p,u,v,w:17.61,d:10.836,rise:0}
  return {site,hall:civicBuilding({},f,{city},{},site),f}
}

test('field roofs preserve greenhouse valleys, rotor clearances and paired equipment stores',()=>{
  const draw=(site,C=Batch)=>{
    const tile={base:new C(site.p),near:new C(site.p)},room={},reservations=[]
    buildVenue(tile,site,132,(...args)=>reservations.push(args),room)
    return {...tile,room,reservations}
  }
  for(const model of equipment){
    const {site,hall}=design(model)
    const original=draw(site),local=draw(hall),layout=draw(hall,BatchLayout)
    assert.equal(hall.model.id,model.id)
    assert.equal(hall.model.storageFor,model.storageFor)
    assert.deepEqual(local.room,original.room)
    assert.deepEqual(local.reservations,original.reservations)
    if(model.storageFor)assert.equal(local.reservations.length,0)
    let peak=0
    for(const band of ['base','near']){
      const {data,indices}=local[band].bake()
      assert.equal(layout[band].n,data.length/STRIDE)
      assert.equal(layout[band].indices.length,indices.length)
      assert(data.every(Number.isFinite))
      for(let i=1;i<data.length;i+=STRIDE)peak=Math.max(peak,data[i]-132)
    }
    const points=[],indices=[]
    venueSkyline(hall,132,site.p,(x,y,z)=>points.push([x,y-132,z])-1,indices)
    assert(points.flat().every(Number.isFinite))
    assert(indices.every(i=>i>=0&&i<points.length))
    assert(Math.abs(Math.max(...points.map(p=>p[1]))-peak)<.117,model.title)
    if(model.storageFor==='weather-station')assert(peak<.031)
  }
})

test('narrow workshop piers fit a posted sheet beside glazing, separate from the entry and its placard',()=>{
  const names=new Set()
  for(const model of [...equipment,farms.find(m=>m.id==='mill')]){
    const {f,hall}=design(model),q=basis([0,0],[1,0]),labels=[],door={}
    const tile={base:new Batch(),near:new Batch(),h:()=>-.084,label(...a){labels.push(a)}}
    const len=model.field?9.112776:18.466,cols=model.field?2:4,mid=len*.5
    const windows=Array.from({length:cols},(_,k)=>({x:(k+.5)*len/cols,w:2.3,base:.81,h:.94,level:0}))
    const w={q,u:[1,0],flip:1,len,mid,y:0,top:3.42,dw:1.42,front:true,levels:1,dy:3.42,cols,windows}
    hall.notice(tile,q,w.u,1,mid-1.32,.844)
    hall.front(tile,f,hall,w,model.title,door)
    const [sign,paper]=labels
    assert.equal(paper[5],'疏散通知')
    assert.equal(sign[0][1]>door.awning.depth,true)
    assert.match(sign[5],/^\p{Script=Han}+$/u)
    names.add(sign[5])
    assert(windows.every(a=>Math.abs(a.x-paper[0][0])>a.w*.5+paper[3]*.5+.063))
    const free=windows.map(a=>new Box3(new Vector3(a.x-1.147,.813,.004),new Vector3(a.x+1.147,1.747,.194)))
    free.push(new Box3(new Vector3(mid-.707,.009,-.057),new Vector3(mid+.707,2.361,1.872)))
    for(const mesh of [tile.base,tile.near]){
      const {data,indices}=mesh.bake()
      for(let i=0;i<indices.length;i+=3){
        const point=j=>new Vector3().fromArray(data,indices[i+j]*STRIDE)
        const tri=new Triangle(point(0),point(1),point(2))
        assert(free.every(box=>!box.intersectsTriangle(tri)),model.title)
      }
    }
  }
  assert.equal(names.size,equipment.length+1)
  assert(names.has('木料库')&&names.has('器材库'))
})

test('the solar shed retains its original switchgear, label-independent door and working approach',()=>{
  const land=new Land(new World('Elsewhere',{cacheScale:.08})),space=new Space()
  const d=land.generate(61956,43867,0,'explore'),id='p2/1897/1343~p2/1897/1344/farm4/shed'
  const door=d.doors.find(v=>v.id===id),room=d.rooms.find(v=>v.id===id)
  assert.equal(room.venue,'solar-power')
  assert.equal(door.venueLeaf,room.venue)
  assert.equal(room.name,'Solar power house')
  assert(d.labels.some(a=>a.text==='光伏发电站'))
  assert(!d.labels.some(a=>a.text===room.name))
  const machine=room.fittings.find(m=>m.machine===room.venue)
  const q=(x,z)=>add(add(door.p,door.u,x),door.out,-z)
  const route=[q(0,-2.07),door.p,q(0,1.127),q(.2369,4.7591)]
  assert(dist(route.at(-1),machine.p)<1.117)
  space.add(d)
  assert(space.solid(door.p,door.y))
  space.open.add(id)
  const both=route.concat(route.slice(0,-1).reverse())
  let p=route[0],h=space.ground(p,room.y)
  for(let i=1;i<both.length;i++){
    const a=both[i-1],b=both[i],n=Math.ceil(dist(a,b)/.116)
    for(let j=1;j<=n;j++){
      const next=lerp(a,b,j/n)
      p=space.move(p,sub(next,p),h,.34,1.74)
      assert(dist(p,next)<.016)
      h=space.ground(p,h)
    }
  }
})
