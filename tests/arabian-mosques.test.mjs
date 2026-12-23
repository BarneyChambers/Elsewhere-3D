import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {buildingVisits} from '../src/venues/visits.js'
import {venueSite,overviewVenue} from '../src/venues/sites.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {mosqueWall} from '../src/venues/arabian-prayer-fronts.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {venueDoor} from '../src/venues/doors.js'
import {mosqueModel} from '../src/venues/arabian-mosques.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {doorHandle,doorHeight} from '../src/interaction.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {streetFeatures} from '../src/street-lots.js'
import {cityRoof} from '../src/city-roofs.js'
import {add,centerBox,centroid,dot,normal,sub,tile} from '../src/geo.js'

const halls=['friday','square-minaret']

for(const id of halls)test(id+' keeps its actual entrance, prayer hall and roof reservations at both distances',()=>{
  const {point,parcel,seed}=buildingVisits.get('building-'+id)
  const world=new World(seed,{cacheScale:.12}),box=centerBox(point,104)
  const fs=streetFeatures(world,box),f=fs.find(g=>g.id===parcel)
  const p=centroid(f.p),s=new Land(world).generate(...p.map(tile),0)
  const door=s.doors.find(d=>d.id===parcel),room=s.rooms.find(r=>r.id===parcel)
  assert.equal(room.venue,id)
  assert(room.mats.length&&room.fittings.some(o=>o.type==='prayerNiche'))
  assert.deepEqual(door.p,fs.find(g=>g.id===parcel+'/door').p[0])
  assert.equal(door.venueLeaf,id)
  const space=new Space()
  space.add(s)
  assert(space.solid(door.p,door.y,.27))
  space.open.add(parcel)
  const inside=space.move(add(door.p,door.out,1.112),door.out.map(x=>-2*x),door.y,.27)
  assert.equal(space.room(inside,door.y)?.id,parcel)

  const plan=cityRoof(f,p,null,2),other=venueSite(f,plan)
  const visit=civicBuilding(world,f,null,plan,other)
  const g=streetFeatures(world,box,16).find(o=>o.id===parcel)
  const farPlan=cityRoof(g,p,null,2),venue=overviewVenue(g,farPlan,null,null,world.s,true)
  const skyline=civicBuilding(world,g,null,farPlan,venue)
  assert(!civicBuilding(world,f,{city:{lang:'ur'}},plan,other))
  assert(!other.model.mosque)
  assert.deepEqual(visit.model.mosque,skyline.model.mosque)
  const feet=[],legacy=[],far=[],idx=[]
  const mesh={base:new Batch(p),near:new Batch(p)}
  buildVenue(mesh,visit,room.top,(...a)=>feet.push(a))
  buildVenue({base:new BatchLayout(),near:new BatchLayout()},other,room.top,(...a)=>legacy.push(a))
  assert.deepEqual(feet,legacy)
  venueSkyline(skyline,room.top,p,(...pt)=>far.push(pt)-1,idx)
  assert(far.length<1000&&far.some(pt=>pt[4]===79))
  assert(idx.every(i=>i>=0&&i<far.length))
  assert(mesh.base.n+mesh.near.n<5600)
  const vertices=new Set()
  for(const batch of [mesh.base,mesh.near]){
    const {data}=batch.bake()
    assert(data.every(Number.isFinite))
    for(let i=0;i<data.length;i+=STRIDE){
      // The shader clips arch and railing relief to a single vertical
      // course. Use the repeating screen material for taller grilles.
      if(data[i+8]===T.fret||data[i+8]===T.arch)assert(data[i+7]<=1)
      vertices.add(data.slice(i,i+3).join(','))
    }
  }
  for(const [x,y,z] of far){
    assert(vertices.has([x,y,z].map(Math.fround).join(',')))
    assert(feet.some(([c,u,w,d])=>{
      const v=sub([x+p[0],z+p[1]],c)
      return Math.abs(dot(v,u))<=w*.5+.001&&Math.abs(dot(v,normal(u)))<=d*.5+.001
    }))
  }
})

test('the inlaid prayer doors meet the hand on both sides of the swinging leaf',()=>{
  const door={a:[0,0],u:[1,0],out:[0,1],w:1.42,y:0}
  for(const id of halls){
    const {data}=venueDoor(id,door.w),points=[]
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z]=data.subarray(i,i+3)
      assert(x>=-.001&&x<=door.w+.001&&y>=-.001&&y<=doorHeight+.001&&Math.abs(z)<.141)
      if(data[i+8]===T.brass)points.push([x,y,z])
    }
    for(const side of [-1,1]){
      const {p:[x,z],y}=doorHandle(door,0,side)
      assert(points.some(([a,h,b])=>Math.hypot(a-x,b-z,h-y)<.034))
    }
  }
})

test('arched screens follow local grade and clear the glass, off-centre door and neighbour',()=>{
  const f={id:'mosque',tags:{name:'مسجد السلام'}}
  for(const id of halls)for(const y of [-11,447,2081])for(const [len,gap,offset] of [[12.3,.37,-.44],[24.49,.66,.68],[31,1.72,0]]){
    const site={model:mosqueModel({id},{key:25},251)}
    const dy=3.3,cols=Math.floor(len/2.7),mid=len*.5+offset,dw=1.42,windows=[]
    for(let level=0;level<2;level++)for(let k=0;k<cols;k++){
      const x=(k+.5)*len/cols,w=1.22+((k+level)%5)*.115
      if(!level&&Math.abs(x-mid)<(w+dw)*.5+.24)continue
      windows.push({x,w,h:1.7,k,level,base:y+level*dy+.81})
    }
    const cuts=[...windows,{x:mid,w:dw,h:doorHeight,base:y}]
    const wall={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],flip:1,y,top:y+2*dy,front:true,levels:2,dy,len,cols,mid,dw,windows}
    const blocks=[{kind:'area',id:'adjacent',tags:{building:'house'},box:[0,gap,len,gap+1],p:[[0,gap],[len,gap],[len,gap+1],[0,gap+1]]}]
    const labels=[],mesh={base:new Batch(),near:new Batch(),blocks,label:(...a)=>labels.push(a)}
    const layout={base:new BatchLayout(),near:new BatchLayout(),blocks,label(){}}
    for(const t of [layout,mesh])mosqueWall(t,f,site,wall)
    if(!offset)assert(labels.some(([p,,,,,str])=>p[0]===mid&&str===f.tags.name))
    for(const name of ['base','near']){
      assert.equal(layout[name].n,mesh[name].n)
      assert.equal(layout[name].indices.length,mesh[name].indices.length)
      const {data,indices}=mesh[name].bake()
      assert(data.length&&data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.fret)assert(data[i+7]<=1)
      for(let i=0;i<indices.length;i+=3){
        const j=indices[i]*STRIDE,k=indices[i+1]*STRIDE,l=indices[i+2]*STRIDE
        const left=Math.min(data[j],data[k],data[l]),right=Math.max(data[j],data[k],data[l])
        const low=Math.min(data[j+1],data[k+1],data[l+1]),high=Math.max(data[j+1],data[k+1],data[l+1])
        assert(low>=y-.002&&high<=wall.top+2.32)
        assert(left>=-.001&&right<=len+.001&&Math.max(data[j+2],data[k+2],data[l+2])<gap)
        assert(!cuts.some(o=>left<o.x+o.w*.5-.003&&right>o.x-o.w*.5+.003&&low<o.base+o.h-.003&&high>o.base+.003))
      }
    }
  }
})

test('a traditional single dome keeps both load-bearing porch posts and the old rooftop exclusion',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12})
  const id='p0/146/-366/b1ld6xwx~aababbab/main',p=[7814968,-19561316]
  const fs=streetFeatures(world,centerBox(p,48)),f=fs.find(o=>o.id===id)
  const plan=cityRoof(f,centroid(f.p),null,2),drum=plan.main
  assert.equal(drum.type,'dome')
  assert(!venueSite(f,plan))
  assert(!civicBuilding(world,{...f,tags:{...f.tags,'roof:material':'metal'}},null,plan))
  const hall=civicBuilding(world,f,null,plan)
  assert.equal(plan.reservation,drum)
  assert(!plan.main&&hall.porch)
  const s=new Land(world).generate(...p.map(tile),0)
  const door=s.doors.find(d=>d.id===id),room=s.rooms.find(r=>r.id===id)
  assert(!room.venue)
  assert.deepEqual(room.roofObstacles,[[drum.p,drum.u,1.05*drum.r,1.05*drum.r]])
  const posts=s.solids.filter(o=>Math.abs(dot(sub(o.a,door.p),door.out)-1.324)<.001&&Math.abs(dot(sub(o.a,door.p),door.u))<5)
  assert.equal(posts.length,2)
  assert(posts.every(o=>Math.abs(o.r-.186*1.401)<.001))
  const space=new Space()
  space.add(s)
  space.open.add(id)
  const start=add(door.p,door.out,1.81)
  const end=space.move(start,door.out.map(v=>-2.6*v),door.y,.31)
  assert.equal(space.room(end,door.y)?.id,id)
  const far=[]
  venueSkyline(hall,room.top,p,(...v)=>far.push(v)-1,[])
  assert(far.length&&far.length<250)
  for(const [x,,z] of far)assert(Math.hypot(x+p[0]-drum.p[0],z+p[1]-drum.p[1])<1.05*drum.r)
})
