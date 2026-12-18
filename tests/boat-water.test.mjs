import test from 'node:test'
import assert from 'node:assert/strict'
import {GRID,HALF,SIZE,bounds,tile} from '../src/geo.js'
import {World} from '../Elsewhere/src/world.js'
import {surveyWater} from '../Elsewhere/src/boat-water.js'
import {Land,transferList} from '../src/tiles.js'
import {packColumn,surveyedColumn} from '../src/waterscapes.js'
import {depthAt} from '../src/swim.js'
import {Space} from '../src/space.js'
import {boatWater,boatFootprint,boatClearance,boatLanding} from '../src/boat-water.js'

const grid=n=>new Float32Array((GRID+1)**2).fill(n)
const plan={
  length:7,beam:2,draft:.52,height:1.72,
  footprint:[[-1,-2.2],[0,-3.5],[1,-2.2],[1,3.5],[-1,3.5]],
  boarding:[[-.84,.15,0],[.84,.15,0]]
}
function cell(i=0,depth=8){
  const x=i*SIZE
  const p=[[x-HALF,-HALF],[x+HALF,-HALF],[x+HALF,HALF],[x-HALF,HALF]]
  const area={id:'ocean',kind:'area',tags:{water:'sea'},p,box:bounds(p)}
  return {key:i+':0',origin:[x,0],heights:grid(0),seafloor:grid(-depth),
    shore:new Uint8Array(SIZE**2).fill(1),features:[area],solids:[],wrecks:[],rooms:[],surfaces:[]}
}
function load(...cells){
  const space=new Space()
  for(const d of cells)space.add(d)
  return space
}
function line(a,b,y,h,r=.08){return {a,b,y,h,r}}

test('marine depth, dry ground and an unloaded bow remain distinguishable across the seam',()=>{
  const a=cell(),space=load(a)
  assert.deepEqual(boatWater(space,[9,0]),{kind:'sea',level:0,depth:8})
  const check=()=>boatClearance(space,[61,0],Math.PI/2,plan)
  assert.deepEqual(check(),{ok:false,reason:'unloaded',missing:[128,0]})
  const b=cell(1)
  b.features=[];delete b.seafloor
  space.add(b)
  assert.equal(check().reason,'dry')
  space.add(cell(1,.5))
  assert.equal(check().reason,'shallow')
  space.add(cell(1))
  assert.equal(check().ok,true)
  space.remove('1:0')
  assert.equal(check().reason,'unloaded')
  assert.equal(boatWater(space,[65,0]),null)
})

test('bed extrema inside a rotated hull include submerged vertices and the diagonal between them',()=>{
  const a=cell()
  const at=(x,z)=>(z/2+32)*65+x/2+32
  a.seafloor[at(2,2)]=-.23
  const space=load(a)
  assert.equal(boatClearance(space,[1,1],-Math.PI/4,plan).reason,'shallow')
  assert.equal(boatClearance(space,[-4,-3],0,plan).ok,true)
  const b=cell()
  b.seafloor[at(0,2)]=b.seafloor[at(2,0)]=-.44
  const narrow={...plan,footprint:[[-.26,-2.1],[.26,-2.1],[.26,2.1],[-.26,2.1]]}
  space.add(b)
  assert.equal(boatClearance(space,[.5,.5],-Math.PI/4,narrow).reason,'shallow')
  const bow=boatFootprint([12,7],Math.PI/2,plan)[1]
  assert.deepEqual(bow,[15.5,7])
})

test('the signed column below a bridge is independent of the walking deck and includes soffit clearance',()=>{
  const d=cell()
  d.features=[]
  d.heights=grid(21);d.riverDepth=grid(2);d.riverFlow=new Uint8Array(d.heights.length)
  const path=[[-20,0],[20,0]]
  d.crossings=[{id:'bridge',p:path,r:3,box:[-20,-3,20,3],overWater:true,
    slab:.48,structure:{path,heights:[25.5,25.5]}}]
  const space=load(d)
  assert.equal(space.height([0,0]),25.5)
  assert.deepEqual(boatWater(space,[0,0]),{kind:'river',level:23,depth:2})
  assert.equal(boatClearance(space,[0,0],0,plan).ok,true)
  assert.equal(boatClearance(space,[0,0],0,{...plan,height:2.01}).reason,'bridge')
  d.riverDepth.fill(-.31)
  assert.equal(boatWater(space,[0,0]),null)
  d.riverDepth.fill(1.5)
  delete d.riverFlow
  assert.equal(boatWater(space,[0,0]).kind,'lake')
  d.heights[(32+1)*65+32]+=1.3
  assert.equal(boatClearance(space,[0,0],0,plan).reason,'drop')
})

test('an unsurveyed canal charges draft against the bank and never treats a higher tide as a deep channel',()=>{
  const d=cell()
  d.features=[{id:'cut',kind:'line',tags:{waterway:'canal',width:12},p:[[-60,0],[60,0]]}]
  delete d.seafloor
  d.bands=new Uint8Array(SIZE**2)
  const space=load(d)
  const sounding=boatWater(space,[0,0])
  assert.ok(sounding.estimated&&sounding.depth>1.9&&sounding.depth<2)
  assert.equal(boatClearance(space,[0,0],Math.PI/2,plan).ok,true)
  assert.equal(boatClearance(space,[0,4],Math.PI/2,plan).reason,'shallow')
  d.bands.fill(6);d.wetLimit=4
  assert.equal(boatWater(space,[0,0]),null)
  d.wetLimit=8
  assert.equal(boatClearance(space,[0,0],0,plan).reason,'shallow')
})

test('an immersed post between probes, a crossing cable and an overhead span have different consequences',()=>{
  const d=cell()
  const check=()=>boatClearance(load(d),[0,0],0,plan)
  d.solids=[line([.44,1.1],[.44,1.1],-2,2.4,.01)]
  assert.equal(check().reason,'obstacle')
  d.solids=[line([-6,-2],[6,-2],.19,.24)]
  assert.equal(check().reason,'obstacle')
  d.solids=[line([-6,-2],[6,-2],2.6,1)]
  assert.equal(check().ok,true)
  d.solids=[line([-6,-2],[6,-2],-2,1)]
  assert.equal(check().ok,true)
})

test('a landing needs dry foot support and an unobstructed transfer through a real opening',()=>{
  const d=cell()
  d.features.push({id:'pier',kind:'line',tags:{man_made:'pier',width:3},p:[[3,-18],[3,18]]})
  const space=load(d)
  const landing=boatLanding(space,[0,0],0,plan)
  assert.equal(landing.side,1)
  assert.ok(landing.p[0]>=1.84&&landing.p[0]<2.65)
  assert.equal(space.water(landing.p),false)
  assert.equal(boatClearance(space,[0,0],0,plan).ok,true)
  assert.equal(boatClearance(space,[.7,0],0,plan).reason,'obstacle')
  assert.equal(boatLanding(space,[-10,0],0,plan),null)
  space.index(d,[line([1.5,-10],[1.5,10],0,1.04)])
  assert.equal(boatLanding(space,[0,0],0,plan),null)
})

test('a single drying metre or shoal between terrain vertices stops the whole hull',()=>{
  const d=cell(),i=65+65*SIZE
  d.bands=new Uint8Array(SIZE**2).fill(2)
  d.waterColumns=new Uint16Array(SIZE**2).fill(packColumn({water:'sea',depth:4}))
  const space=load(d),wide={...plan,beam:6,footprint:[[-3,-3],[3,-3],[3,3],[-3,3]]}
  const check=()=>boatClearance(space,[0,0],0,wide)
  assert.equal(check().depth,4)
  d.bands[i]=1
  assert.equal(check().reason,'dry')
  d.bands[i]=2
  d.waterColumns[i]=packColumn({water:'sea',depth:.491})
  assert.equal(check().reason,'shallow')
  assert.equal(depthAt(space,[1.5,1.5]),.475/.89)
  d.waterColumns[i]=packColumn({water:'sea',depth:.869})
  assert.equal(check().depth,.85)
})

test('surveyed columns transfer once, agree with swimming and keep the island shelf compact',()=>{
  const world=new World('Halcyon'),delta=new World('Delta-2')
  for(const [w,p,bytes] of [
    [delta,[-115949.5,135346.5],32768],
    [world,[-1979628.5,-815309.5],32768],
    [world,[-2016295.5,-854567.5],2],
    [world,[-568286.5,-2733338.5],0]
  ]){
    const d=new Land(w).generate(...p.map(tile),0,'coarse'),transfer=transferList(d)
    assert.equal(d.waterColumns?.byteLength??0,bytes)
    if(bytes)assert.equal(transfer.filter(b=>b===d.waterColumns.buffer).length,1)
    const copy=structuredClone(d,{transfer}),space=load(copy)
    if(bytes)assert.equal(d.waterColumns.byteLength,0)
    const reference=surveyWater(w,p),water=boatWater(space,p)
    assert.equal(water.kind,reference.kind)
    assert.equal(water.estimated,reference.estimated)
    if(bytes)assert.deepEqual(surveyedColumn(copy,p).depth,water.depth)
    assert.ok(Math.abs(water.level-reference.level)<.001)
    assert.ok(Math.abs(water.depth-reference.depth)<.025)
    assert.equal(depthAt(space,p),1)
  }
})

test('Northwick Road leaves the flowing channel open to low boats but excludes a tall mast',()=>{
  const p=[-1163.96,-852.8],yaw=-1.0849313577798865
  const d=new Land(new World('Halcyon')).generate(...p.map(tile),0,'coarse')
  const space=load(d),sounding=boatWater(space,p)
  assert.equal(space.water(p),false)
  assert.ok(sounding.depth>6&&space.height(p)>sounding.level+2)
  assert.equal(boatClearance(space,p,yaw,plan).ok,true)
  assert.equal(boatClearance(space,p,yaw,{...plan,height:7}).reason,'bridge')
})
