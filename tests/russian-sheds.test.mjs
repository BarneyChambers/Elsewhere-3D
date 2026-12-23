import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,dist,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {blockShed,gardenShed} from '../src/local-sheds.js'
import {gardenProps} from '../src/garden-props.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const stores=[
  ['p0/74/-25/budbxa7~ababbbba/shed','baltic',T.precast],
  ['p1/-283/613/b11hmphe~ababa/shed','oxide',T.brick],
  ['p2/-2751/3577/b1wz20q7~abb/shed','river',T.siding]
]
const world=new World('Salt-1XQQGTC')
const u=[1,0],p=[0,0],tags={building:'shed'}
const store=id=>({id,p:[[0,0],[7,0],[7,4],[0,4]],tags})
const blank=(C=Batch)=>({base:new C(),near:new C(),seed:4527,h:([x])=>x*.081-.453,label(){}})

test('only unassigned stores in the residential block plan take the local workshop finish',()=>{
  const f=store(stores[0][0]),plan={}
  const others=[{id:f.id.replace('budbxa7~ababbbba','farm9')},{tags:{...tags,name:'Store'}},
    {tags:{building:'garage'}},{tags:{...tags,'roof:colour':'red'}},{propertyId:'yard'},{port:true},
    {p:[[0,0],[7,0],[7,6],[0,6]]},{holes:[[[2,2],[3,2],[3,3]]]}]
  for(const other of others)assert.equal(blockShed(world,{...f,...other},plan),undefined)
  for(const roof of [{rise:.5},{shell:{}},{main:{}},{utility:{}}])assert.equal(blockShed(world,f,roof),undefined)
  assert.equal(blockShed(world,f,plan,{model:{}}),undefined)
  const elsewhere={s:1,languageAt:()=>({code:'de'}),terrainAt:()=>({})}
  assert.equal(blockShed(elsewhere,f,plan),undefined)
  assert.deepEqual(plan,{})
  assert.equal(gardenShed(blank(),{f:{tags:{building:'house'}}},p,u,0),false)
})

function vertices(batch){
  const {data}=batch.bake()
  assert(data.every(Number.isFinite))
  return Array.from({length:data.length/STRIDE},(_,i)=>[data[i*STRIDE],data[i*STRIDE+1],data[i*STRIDE+2]])
}

test('the wide cappings and stepped brick parapets meet the same deck at both distances',()=>{
  for(const [id,,skin] of stores){
    const plan={},site=blockShed(world,store(id),plan),tile=blank(),indices=[]
    assert.equal(site.finish.tex,skin)
    assert.equal(plan.finish.skin,T.seam)
    assert.equal(site.rise,0)
    buildVenue(tile,site,3.42,()=>assert.fail('changed reserved plant area'))
    const corners=new Set(vertices(tile.base).map(v=>v.join()))
    const far=[]
    venueSkyline(site,3.42,p,(x,y,z)=>far.push([x,y,z].map(Math.fround))-1,indices)
    assert(indices.length&&indices.every(i=>i>=0&&i<far.length))
    for(const v of far){
      assert(corners.has(v.join()))
      assert(v[1]>3.18&&v[1]<4)
      assert(v[0]<.5||v[0]>6.5||v[2]<.5||v[2]>3.5)
    }
  }
})

function clear(mesh,hole){
  const points=vertices(mesh),idx=mesh.indices
  for(let i=0;i<idx.length;i+=3){
    const corners=[points[idx[i]],points[idx[i+1]],points[idx[i+2]]]
    const x=corners.map(v=>v[0]),y=corners.map(v=>v[1])
    assert(Math.max(...x)<=hole.x-hole.w*.5+.001||Math.min(...x)>=hole.x+hole.w*.5-.001||
      Math.max(...y)<=hole.base+.001||Math.min(...y)>=hole.base+hole.h-.001)
  }
}

test('braces, lintels and zinc hoods leave the door and all three real windows unobstructed',()=>{
  for(const [id,leaf] of stores){
    const f=store(id),site=blockShed(world,f,{})
    for(const [index,len] of [7,4,7,4].entries()){
      const front=index===0,mid=len*.5,dw=1.42
      const hole=front?{x:mid,w:dw,base:0,h:2.37}:{x:mid,w:2.3,level:0,base:.81,h:.94}
      const wall={q:(x,d=0)=>[x,d],u,index,len,mid,front,dw,y:0,top:3.42,windows:front?[]:[hole]}
      const tile=blank(),door={id,tags,w:dw}
      site.front(tile,f,site,wall,'',door)
      clear(tile.base,hole)
      clear(tile.near,hole)
      if(!front)assert.equal(door.shedLeaf,undefined)
      else{
        assert.equal(districtLeaf(door),leaf)
        assert(gateLeaf(leaf).data.every(Number.isFinite))
        assert.equal(districtLeaf({...door,farmLeaf:'wind-power'}),undefined)
      }
    }
  }
})

test('the hip, lean-to and cottage gable fit their original search and collision bounds',()=>{
  const [w,h,d]=gardenProps.shed,peaks=new Set()
  for(const q of ['estate/slab','perimeter/mansion','timber/cottage']){
    const g={f:{tags:{'elsewhere:district':'ru/'+q}},id:'lot',r:()=>assert.fail('changed plot sequence')}
    const tile=blank(),layout=blank(BatchLayout)
    for(const target of [tile,layout])assert(gardenShed(target,g,p,u,0))
    for(const key of ['base','near']){
      assert.equal(tile[key].n,layout[key].n)
      assert.equal(tile[key].indices.length,layout[key].indices.length)
      const corners=vertices(tile[key])
      if(key==='base')peaks.add(Math.max(...corners.map(v=>v[1])))
      assert(corners.length>0&&corners.length<350)
      assert(corners.every(([x,y,z])=>Math.abs(x)<=w*.5&&Math.abs(z)<=d*.5&&y>=0&&y<=h))
    }
  }
  assert.equal(peaks.size,3)
})

test('Малинка retains a lockable workshop with roof plant and an independent garden tool search',()=>{
  const land=new Land(world),space=new Space(),id=stores[0][0]
  const tile=land.generate(31003,-10536,0,'explore')
  assert.deepEqual(land.generate(31003,-10536,0,'explore','near'),tile.near)
  const d=tile.doors.find(o=>o.id===id),room=tile.rooms.find(o=>o.id===id)
  assert.equal(districtLeaf(d),'baltic')
  assert.equal(room.roofObstacles.length,1)
  assert.equal(room.walls.flatMap(w=>w.holes).filter(h=>h.slot!==undefined).length,3)
  assert.equal(tile.containers.filter(o=>o.room===id&&o.kind==='tools').length,3)
  assert(tile.labels.some(o=>o.text==='ИНВЕНТАРЬ'))
  space.add(tile)
  const start=add(d.p,d.out,1.18),end=add(d.p,d.out,-.84)
  assert(space.solid(d.p,d.y))
  space.open.add(id)
  assert(dist(space.move(start,sub(end,start),d.y),end)<.02)
  assert.equal(space.room(end,d.y)?.id,id)
  const tools=tile.containers.find(c=>c.id===id.slice(0,-5)+'/lot2-2/shed')
  const prop=tile.scenery.find(o=>o.key==='shed'&&dist(o.p,tools.p)<2)
  assert(prop.baked)
  assert.equal(tools.kind,'tools')
  assert.equal(tools.y,prop.y+1.18)
  assert(Math.abs(dist(prop.p,tools.p)-gardenProps.shed[2]*.52)<.001)
  assert.equal(tile.solids.filter(o=>o.garden&&o.y===prop.y&&o.h===gardenProps.shed[1]).length,4)
})
