import assert from 'node:assert/strict'
import test from 'node:test'
import {civicBuilding} from '../src/civic-buildings.js'
import {cityRoof} from '../src/city-roofs.js'
import {dot,normal,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {venueSite} from '../src/venues/sites.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'

const p=[16509113.1,6681713.5],u=[.8,.6]
const plots=[
  ['p0/309/125/b10di6h~abaabaaa/main','avenue',66.2,25.5,undefined],
  ['p0/309/125/bh6fy5v~aabaab/main','avenue',70.4,27.3,'ateliers'],
  ['p1/1322/-1311/b1vhy5ys~aabbb/main','wharf',73.7,28.5,'conservatoire'],
  ['p1/1/1/b1008yjv~abbbbb/main','lane',55.3,21.5,'observatory'],
  ['p0/1/27/b1xru965~abbbbbba/main','lane',28.7,13.5,'botanical'],
  ['p1/-729/635/bd44q0d~bbba/main','lane',81,43,'children'],
  ['p1/-22/-792/b1h11qo4~aabb/main','lane',81,48.1,'emergency']
]

function campus([id,chinese,w,d,model]){
  const hospital=model==='children'||model==='emergency'
  const levels=hospital?4:2
  const f={id,p:rect(p,u,w,d),tags:{building:hospital?'hospital':'school','building:levels':String(levels)}}
  const plan=cityRoof(f,p,null,levels)
  const venue=venueSite(f,plan)
  assert.equal(venue?.model.id,model)
  const regional={city:{lang:'zh',chinese},chinese}
  const hall=civicBuilding({s:181},f,regional,plan,venue)
  assert.equal(hall.id,model)
  return {f,hall,venue}
}

test('school clocks and hospital inscriptions stand outside the roof walk and preserve every specialist service',()=>{
  for(const row of plots){
    const {venue,hall}=campus(row)
    const tile={base:new Batch(p),near:new Batch(p)},layout={base:new BatchLayout(p),near:new BatchLayout(p)}
    const top=105,original=[],proposed=[],far=[],indices=[]
    const earlier={base:new Batch(p),near:new Batch(p)}
    if(venue)buildVenue(earlier,venue,top,(...args)=>original.push(args))
    buildVenue(tile,hall,top,(...args)=>proposed.push(args))
    buildVenue(layout,hall,top,()=>{})
    assert.deepEqual(proposed,original)
    for(const key of ['base','near']){
      assert.equal(tile[key].n,layout[key].n)
      assert.equal(tile[key].indices.length,layout[key].indices.length)
      const {data}=tile[key].bake()
      assert(data.every(Number.isFinite))
      for(let i=earlier[key].n*STRIDE;i<data.length;i+=STRIDE){
        const pos=[data[i],data[i+2]]
        assert(Math.abs(dot(pos,u))>=hall.w*.5-.001||Math.abs(dot(pos,normal(u)))>=hall.d*.5-.001,
          'a new roof detail occupies the roof deck')
      }
    }
    venueSkyline(hall,top,p,(...point)=>far.push(point)-1,indices)
    assert(indices.every(i=>i>=0&&i<far.length))
    const {data}=tile.base.bake()
    const clocks=[]
    for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.clock)clocks.push(dot([data[i],data[i+2]],u))
    const crest=far.filter(([x,,z])=>Math.abs(dot([x,z],normal(u)))>hall.d*.5+.019)
    assert(crest.some(([,y])=>y>top+2.5))
    if(hall.hospital)assert.equal(clocks.length,0)
    else{
      assert(clocks.length>=4)
      const x=clocks.reduce((a,b)=>a+b)/clocks.length
      assert(hall.id==='ateliers'?Math.abs(x)>4:Math.abs(x)<.01)
    }
  }
})

function frontage(row){
  const {f,hall}=campus(row)
  const len=hall.w,cols=Math.min(28,Math.floor(len/2.7)),step=len/cols,mid=len*.5,dw=1.42
  const {dy,levels,height:top,hospital}=hall
  const windows=[],door={},labels=[]
  const q=(x,z=0)=>[x,z]
  const wall={q,u:[1,0],mid,dw,levels,dy,top,len,cols,windows,flip:1,y:0,front:true}
  for(let level=0;level<levels;level++)for(let k=0;k<cols;k++){
    const x=(k+.5)*step,w=hospital?Math.min(step-.5,2.5):1.68
    if(!level&&Math.abs(x-mid)<dw*.5+w*.5+.24)continue
    windows.push({x,w,level,h:1.7,base:level*dy+.81})
  }
  const name=hospital?'明峰医院':'河岭小学'
  const ids=new Map([[f.id.replace(/\/main$/,'/use'),{tags:{name}}]])
  const tile={base:new Batch(),near:new Batch(),h:()=>0,ids,label:(...args)=>labels.push(args[5])}
  hall.front(tile,f,hall,wall,hall.id?name:'school',door)
  assert.equal(labels.filter(label=>label===name).length,1)
  if(hall.id){
    const depth=hall.id==='emergency'?2.43:hall.id==='botanical'?2.19:1.83
    assert.deepEqual(door.awning,{p:q(mid,depth),y:2.629,depth,span:6.15,left:0,right:0})
  }else assert(!door.awning)
  if(hospital)assert(labels.includes(hall.id==='children'?'儿科入口':'急诊入口'))
  return {cuts:[...windows,{x:mid,w:dw,base:0,h:2.37}],meshes:[tile.base.bake(),tile.near.bake()]}
}

test('classroom fins and ward frames follow the real glazing and leave every working entrance clear',()=>{
  for(const row of plots){
    const {cuts,meshes}=frontage(row)
    for(const {data,indices} of meshes){
      assert(data.every(Number.isFinite))
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i]*STRIDE,b=indices[i+1]*STRIDE,c=indices[i+2]*STRIDE
        const l=Math.min(data[a],data[b],data[c]),r=Math.max(data[a],data[b],data[c])
        const low=Math.min(data[a+1],data[b+1],data[c+1]),high=Math.max(data[a+1],data[b+1],data[c+1])
        for(const v of cuts){
          if(r<=v.x-v.w*.5||l>=v.x+v.w*.5)continue
          assert(high<=v.base||low>=v.base+v.h,'overlap on '+row[0])
        }
      }
    }
  }
})
