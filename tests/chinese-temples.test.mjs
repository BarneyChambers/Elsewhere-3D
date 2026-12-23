import assert from 'node:assert/strict'
import test from 'node:test'
import {civicBuilding} from '../src/civic-buildings.js'
import {dot,normal,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {roofPlan} from '../src/roofline.js'
import {venueSite} from '../src/venues/sites.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'

const p=[-13976121.846,6415347.375],u=[-.6,.8]
const pagoda='p1/1/1/b18z8quh~aaba/main',porch='p0/-262/120/b1sczepq~bababbaab/main'
function temple(chinese,id=pagoda,scale=1){
  const f={id,p:rect(p,u,31*scale,13*scale),
    tags:{building:'temple',religion:'buddhist',amenity:'place_of_worship',name:'泉岗寺','building:levels':'2'}}
  const plan=roofPlan(f,p),venue=venueSite(f,plan)
  const regional={city:{lang:'zh',chinese}}
  const original=plan.main
  const hall=civicBuilding({s:113},f,regional,plan,venue)
  return {f,plan,hall,venue,original}
}

test('civic drawing keeps specialist sites, courts and other traditions on their original plan',()=>{
  const {f,venue}=temple('lane')
  const region={city:{lang:'zh',chinese:'lane'}}
  for(const g of [{...f,campus:{}},{...f,ghost:{}},{...f,wing:{}},{...f,propertyId:'x'},
    {...f,tags:{...f.tags,religion:'hindu'}},{...f,tags:{...f.tags,'roof:material':'copper'}},
    {...f,tags:{...f.tags,building:'commercial'}}]){
    const plan=roofPlan(f,p),main=plan.main
    assert.equal(civicBuilding({s:4},g,region,plan,venue),undefined)
    assert.equal(plan.main,main)
  }
  assert.equal(civicBuilding({s:4},f,{city:{lang:'ja'}},roofPlan(f,p),venue),undefined)
  const court={...f,holes:[rect(p,u,3,3)]}
  assert.equal(civicBuilding({s:4},court,region,roofPlan(court,p)),undefined)
})

test('the low bell pavilion, four-tier hall and octagonal tower share their local and distant silhouettes',()=>{
  const heights=[]
  for(const type of ['wharf','lane','avenue']){
    const {hall,venue,plan}=temple(type)
    const tile={base:new Batch(p),near:new Batch(p)},layout={base:new BatchLayout(p),near:new BatchLayout(p)}
    const feet=[],prior=[],far=[],indices=[],top=28
    assert.equal(venue.model.id,'pagoda')
    assert.equal(hall.rise,plan.rise)
    buildVenue({base:new Batch(p),near:new Batch(p)},venue,top,(...row)=>prior.push(row))
    buildVenue(tile,hall,top,(...row)=>feet.push(row))
    buildVenue(layout,hall,top,()=>{})
    assert.deepEqual(feet,prior)
    for(const key of ['base','near']){
      assert.equal(layout[key].n,tile[key].n)
      assert.equal(layout[key].indices.length,tile[key].indices.length)
    }
    venueSkyline(hall,top,p,(...v)=>far.push(v)-1,indices)
    const {data}=tile.base.bake()
    assert(data.every(Number.isFinite))
    assert(indices.every(i=>i>=0&&i<far.length))
    let high=0
    for(let i=0;i<data.length;i+=STRIDE)high=Math.max(high,data[i+1])
    const peak=far.reduce((a,b)=>a[1]>b[1]?a:b)
    assert(Math.abs(peak[1]-high)<.001)
    const offset=dot([peak[0],peak[2]],u)
    assert(type==='wharf'?Math.abs(offset)>1.7:Math.abs(offset)<.12)
    for(const [x,y,z] of far){
      if(y<=top+plan.rise+2)continue
      assert(Math.abs(dot([x,z],u))<feet[0][2]*.5)
      assert(Math.abs(dot([x,z],normal(u)))<feet[0][3]*.5)
    }
    heights.push(high)
  }
  assert(heights[1]-heights[0]>4)
  assert(heights[2]-heights[1]>4)
})

test('the alternate three-tier hall keeps its standing columns and smaller roof exclusion',()=>{
  const {hall,plan,original,venue}=temple('avenue',porch)
  assert(!venue)
  assert.equal(plan.reservation,original)
  assert(!plan.main)
  const points=[]
  venueSkyline(hall,0,p,(...v)=>points.push(v)-1,[])
  for(const [x,y,z] of points){
    if(y<=plan.rise+2)continue
    assert(Math.abs(dot([x,z],u))<original.r*1.05)
    assert(Math.abs(dot([x,z],normal(u)))<original.r*1.05)
  }
  const {solids}=frontage('avenue',porch)
  assert.equal(solids.length,2)
  assert.deepEqual(solids.map(s=>s[0]),[[5*(31/11),1.324],[6*(31/11),1.324]])
  for(const [a,b,base,h,,r] of solids){
    assert.deepEqual(a,b)
    assert.equal(h+base,2.607)
    assert.equal(r,.186*1.401)
  }
})

function frontage(type,id=pagoda,scale=1){
  const {f,hall}=temple(type,id,scale)
  const len=31*scale,cols=Math.floor(len/2.7),mid=len*.5,dw=1.42,dy=3.3
  const windows=[],labels=[],solids=[]
  for(let level=0;level<2;level++)for(let k=0;k<cols;k++){
    const x=(k+.5)*len/cols,w=1.68
    if(!level&&Math.abs(x-mid)<dw*.5+w*.5+.24)continue
    windows.push({x,w,base:level*dy+.81,h:1.7,level})
  }
  const wall={q:(x,z=0)=>[x,z],u:[1,0],mid,dw,dy,y:0,top:dy*2,len,front:true,cols,windows,flip:1}
  const tile={base:new Batch(),near:new Batch(),shadows:[],h:()=>0,
    solid:(...s)=>solids.push(s),label:(...a)=>labels.push(a)}
  hall.front(tile,f,hall,wall,f.tags.name,{})
  return {wall,solids,labels,meshes:[tile.base.bake(),tile.near.bake()]}
}

test('the carved frame, plaque, lanterns and their tassels clear every door and sash',()=>{
  for(const type of ['avenue','wharf','lane'])for(const scale of [1,.79]){
    const {wall,labels,meshes}=frontage(type,pagoda,scale)
    assert.equal(labels.length,1)
    assert.equal(labels[0][5],'泉岗寺')
    const cuts=[...wall.windows,{x:wall.mid,w:wall.dw,base:0,h:2.37}]
    for(const {data,indices} of meshes){
      assert(data.every(Number.isFinite))
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i]*STRIDE,b=indices[i+1]*STRIDE,c=indices[i+2]*STRIDE
        const left=Math.min(data[a],data[b],data[c]),right=Math.max(data[a],data[b],data[c])
        const low=Math.min(data[a+1],data[b+1],data[c+1]),high=Math.max(data[a+1],data[b+1],data[c+1])
        for(const v of cuts){
          if(left>=v.x+v.w*.5||right<=v.x-v.w*.5)continue
          assert(low>=v.base+v.h||high<=v.base)
        }
      }
    }
  }
})
