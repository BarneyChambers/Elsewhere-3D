import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Ray,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,dist,dot,lerp,normal,polygon,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {waystations} from '../src/venues/waystations.js'

const model=waystations.find(m=>m.id==='tickets'),u=[.8,.6],v=normal(u)
const city={lang:'zh'},id='station/buildings/tickets'
const gate={id,tags:{building:'train_station'}}
const positions=[[-7364944,-19688663],[11533480,2397331],[209365,21425642]]

function design(p){
  const site={p,u,v,w:13,d:8.7,rise:0,model}
  return {site,hall:civicBuilding({},gate,{city},{},site)}
}

function draw(site,C=Batch){
  const tile={base:new C(site.p),near:new C(site.p)},room={},reserved=[]
  buildVenue(tile,site,168,(...args)=>reserved.push(args),room)
  return {...tile,room,reserved}
}

test('three clock crowns persist across the skyline boundary without changing the roof walk or its reservation',()=>{
  const widths=new Set()
  for(const p of positions){
    const {site,hall}=design(p),a=draw(hall),layout=draw(hall,BatchLayout),original=draw(site)
    assert.equal(hall.model.id,'tickets')
    assert.deepEqual(a.room,original.room)
    assert.deepEqual(a.reserved,original.reserved)
    assert.equal(a.reserved.length,1)
    const near=[],far=[],indices=[]
    for(const band of ['base','near']){
      const mesh=a[band],{data,indices}=mesh.bake()
      assert.equal(layout[band].n,mesh.n)
      assert.equal(layout[band].indices.length,indices.length)
      assert(data.every(Number.isFinite)&&indices.every(i=>i<mesh.n))
      for(let i=0;i<data.length;i+=STRIDE)near.push([dot([data[i],data[i+2]],u),data[i+1]-168,data[i+8]])
    }
    venueSkyline(hall,168,p,(x,h,z)=>far.push([dot([x,z],u),h-168])-1,indices)
    assert(indices.every(i=>i>=0&&i<far.length)&&indices.length<1152)
    const crownWidth=pts=>Math.max(...pts.filter(a=>a[1]>4.991).map(a=>Math.abs(a[0])))
    const peak=pts=>Math.max(...pts.map(a=>a[1]))
    assert(near.some(a=>a[2]===T.greyTile&&a[1]>5))
    assert(peak(near)>6.8&&peak(near)<7.09)
    assert(Math.abs(peak(near)-peak(far))<.001)
    assert(Math.abs(crownWidth(near)-crownWidth(far))<.08)
    widths.add(Math.round(100*crownWidth(far)))
  }
  assert.equal(widths.size,3)
})

test('piers and lanterns stay clear of panes, the leaf and sight lines to the ticket sign',()=>{
  const {hall}=design(positions[0]),q=basis([0,0],[1,0]),labels=[]
  const footprint=polygon(id,rect(q(6.5,-4.35),[1,0],13,8.7),gate.tags)
  const stations=[{id:'elsewhere',tags:{name:'其他站'}},{id:'station',tags:{name:'江浦站'}}]
  const tile={base:new Batch(),near:new Batch(),district:city,ids:new Map([[id,footprint]]),stations,
    h:()=>0,label(...args){labels.push(args)}}
  const windows=[1.625,4.875,8.125,11.375].map(x=>({x,w:Math.abs(x-6.5)<2?1.282:1.68,h:1.7,base:.81}))
  const front={u:[1,0],q,len:13,cols:4,front:true,dw:1.42,mid:6.5,flip:1,y:0,top:3.42,windows}
  hall.front(tile,gate,hall,front,'Ticket office',{id})
  assert.deepEqual(labels.map(a=>a[5]),['江浦站','江浦站','售票处'])
  assert(labels.slice(0,2).every(a=>a[8].vertical&&a[9]))
  const voids=windows.map(({x,w})=>new Box3(new Vector3(x-w/2+.003,.813,0),new Vector3(x+w/2-.003,2.507,.121)))
  voids.push(new Box3(new Vector3(5.794,.009,-.06),new Vector3(7.206,2.36,2.49)))
  const [[x,z],,y,w,h]=labels.at(-1),rays=[],hit=new Vector3()
  for(const side of [-1,0,1])for(const dy of [.042,.928])for(const dx of [-.469,.469]){
    const eye=new Vector3(x+side*5.8,1.58,5.41),corner=new Vector3(x+dx*w,y+dy*h,z)
    rays.push([new Ray(eye,corner.clone().sub(eye).normalize()),eye.distanceTo(corner)])
  }
  for(const mesh of [tile.base,tile.near]){
    const {indices,data}=mesh.bake()
    for(let i=0;i<indices.length;i+=3){
      const p=j=>new Vector3().fromArray(data,indices[i+j]*STRIDE)
      const tri=new Triangle(p(0),p(1),p(2))
      assert(voids.every(box=>!box.intersectsTriangle(tri)),'a station fitting crosses an opening')
      for(const [ray,d] of rays)if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))assert(ray.origin.distanceTo(hit)>=d-.001)
    }
  }
})

test('walk from the forecourt to the actual control panel and back at Jiangpu and Changchuan',()=>{
  const cases=[
    ['Salt-1XQQGTC',[-57539,-153818],'p0/-138/-369','江浦站',[[-3.216,3.139],[-3.618,3.541],[-3.618,4.546],[-3.417,4.948]],1.023],
    ['Halcyon',[-54346,-70528],'p0/-130/-169','常川站',[[.804,3.139],[.804,5.35],[.402,5.953],[-.804,5.551],[-.804,4.546]],.801]
  ]
  for(const [seed,sector,town,station,turns,reach] of cases){
    const d=new Land(new World(seed)).generate(...sector,0,'explore'),space=new Space()
    const key=town+'/'+id,door=d.doors.find(a=>a.id===key),room=d.rooms.find(a=>a.id===key)
    assert.equal(door.venueLeaf,'tickets')
    for(const text of [station,'售票处'])assert(d.labels.some(a=>a.text===text))
    const desk=room.fittings.find(a=>a.machine==='tickets'),face=add(desk.p,normal(desk.u),reach)
    const q=(x,z)=>add(add(door.p,normal(door.out),x),door.out,-z)
    const path=[q(0,-3.175),door.p,q(0,1.33),...turns.map(a=>q(...a)),face]
    const both=path.concat(path.slice(0,-1).reverse())
    space.add(d)
    assert(space.solid(door.p,door.y))
    space.open.add(key)
    let p=path[0],h=space.ground(p)
    for(let i=1;i<both.length;i++){
      const a=both[i-1],b=both[i],n=Math.ceil(dist(a,b)/.114)
      for(let j=1;j<=n;j++){
        const target=lerp(a,b,j/n)
        p=space.move(p,[target[0]-p[0],target[1]-p[1]],h,.34,1.74)
        assert(dist(p,target)<.01,'blocked at '+p)
        h=space.ground(p,h)
      }
    }
  }
})
