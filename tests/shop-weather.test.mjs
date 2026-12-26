import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,MeshBasicMaterial,Scene,Vector4} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {add,dist,tile} from '../src/geo.js'
import {Batch,T} from '../src/mesh.js'
import {sectorGeometry} from '../src/sector-culling.js'
import {LampPool} from '../src/local-lights.js'
import {LampHalos} from '../src/weather.js'
import {shopPower} from '../src/shop-light.js'
import {Awnings} from '../src/awning.js'
import {View} from '../src/renderer.js'
import {flat} from './fixture.mjs'

const near=(a,b)=>assert(Math.abs(a-b)<.00002,a+' ≠ '+b)
const bank=()=>({value:Array.from({length:6},()=>new Vector4())})

test('Northwick recovers the actual shop bulbs and cloth hem with delayed sector detail',()=>{
  const land=new Land(new World('Halcyon'))
  const d=land.generate(0,0,0,'coarse')
  const {doors}=structuredClone(d)
  const store=doors.find(f=>f.name==='Crowick Stores')
  const {shopLamp:l,awning:a}=store
  assert.equal(l.depth,a.depth)
  assert(!doors.find(f=>f.name==='Fleetworth Market').awning)
  assert(!doors.find(f=>f.name==='Greenbrook & Co').shopLamp)
  assert(!d.lights.some(l=>l.kind==='fascia'),'do not change the gameplay light list')
  const detail=land.generate(0,0,0,'near')
  const mesh=sectorGeometry(structuredClone(detail,{transfer:[detail.data.buffer]}),true)
  const {position,surfaceData}=mesh.attributes
  assert(surfaceData.data.array instanceof Float32Array)
  assert.deepEqual(d.detailLayout,[position.count,mesh.index.count])
  const bulbs=[],hem=[]
  for(let i=0;i<position.count;i++){
    const m=surfaceData.getX(i),y=position.getY(i)
    if(m===T.shopLamp&&Math.abs(y-l.y)<.00002)bulbs.push([position.getX(i),position.getZ(i)])
    if(m===T.cloth&&Math.abs(y-a.y)<.00002)hem.push([position.getX(i),position.getZ(i)])
  }
  for(const k of [-1,1]){
    const bulb=add(l.p,store.u,k*l.gap)
    assert(bulbs.some(p=>Math.abs(dist(p,bulb)-.106)<.00002))
    const corner=add(a.p,store.u,k*a.span*.5)
    assert(hem.some(p=>dist(p,corner)<.00002))
  }
  mesh.dispose()
})

test('one shop circuit uses one slot and two spare halo points, never a reserved harbour light',()=>{
  const p=[10,-3],l={kind:'fascia',p,y:4.11,out:[.6,.8],gap:2.65,depth:1.16}
  const g={mode:'survival',rules:{power:1},p,y:1,time:2,clock:1439}
  const u={day:{value:0},shopPower:{value:shopPower(g,0,0)},lampBounds:bank(),pools:bank(),paintLight:bank()}
  const pool=new LampPool(),halos=new LampHalos(u)
  const {position,marine}=halos.geometry.attributes
  const sync=(origin,lights=[])=>{
    g.time+=1/60
    pool.write(u,[l],g,origin)
    halos.sync([{group:{visible:true},d:{lights}}],g.p,origin,pool)
  }
  sync([0,0])
  assert.equal(u.pools.value[0].w,1)
  assert(u.pools.value.slice(1).every(v=>!v.w))
  assert.deepEqual(u.lampBounds.value[0].toArray(),[.6,.8,2.65,1.16])
  assert.equal(halos.geometry.drawRange.count,2)
  sync([128,-128])
  assert.equal(u.pools.value[0].x,-118)
  for(let i=0;i<2;i++){
    const sign=2*i-1
    near(position.getX(i)+128,p[0]+sign*.8*l.gap)
    near(position.getZ(i)-128,p[1]-sign*.6*l.gap)
    assert(marine.getX(i)<0)
  }
  const busy=Array.from({length:63},(_,i)=>({kind:'lamp',p:[i,0],y:4}))
  busy.push({kind:'lamp',marine:true,p:[202,0],y:19})
  sync([0,0],busy)
  assert.equal(halos.geometry.drawRange.count,64)
  assert.equal(marine.getX(63),1)
  assert.equal(shopPower(g,1,0),0)
  assert.equal(shopPower(g,0,1),0)
  assert(shopPower(g,.55,0)>.25&&shopPower(g,.55,0)<.75)
  g.clock++
  u.shopPower.value=shopPower(g,0,0)
  sync([0,0])
  assert.equal(u.pools.value[0].w,0,'the outage also extinguishes a fading source')
  assert.equal(halos.visible,false)
  halos.geometry.dispose()
  halos.material.dispose()
})

test('a portico lights the real lantern as its detail streams in, including on the threshold',()=>{
  const land=new Land(new World('Hollow-18PWFT0'))
  const grid=[tile(-3721093.24817),tile(8773031.48564)]
  const source=land.generate(...grid,0,'explore','coarse')
  const door=source.doors.find(f=>f.name==='578 Prince Road'),lamp=door.porch
  assert(lamp&&lamp.kind==='porch')
  assert.deepEqual(lamp.out,door.out)
  assert(!source.lights.some(l=>l.kind==='porch'),'no new gameplay sources')
  const detail=land.generate(...grid,0,'explore','near')
  const mesh=sectorGeometry(detail,true),{position,surfaceData}=mesh.attributes
  const heights=[]
  for(let i=0;i<position.count;i++){
    if(surfaceData.getX(i)!==T.light)continue
    const x=position.getX(i)+source.origin[0],z=position.getZ(i)+source.origin[1]
    if(dist(lamp.p,[x,z])<.105)heights.push(position.getY(i))
  }
  assert(heights.length>=12)
  assert(Math.abs((Math.min(...heights)+Math.max(...heights))*.5-lamp.y)<.001)
  mesh.dispose()

  const model=new BoxGeometry(),mat=new MeshBasicMaterial()
  const uniforms={drawLimit:{value:146},detailFade:{value:0},powder:{value:0},day:{value:0}}
  const view=Object.assign(Object.create(View.prototype),{
    scene:new Scene(),mat,doorGeo:Array(5).fill(model),entranceGeo:{},tiles:new Map(),openLeaves:[],
    quality:0,origin:source.origin,uniforms,awnings:new Awnings()
  })
  const empty=()=>new Batch().bake()
  const d={...flat(...grid),labels:[],lights:[],doors:[door],mask:new Uint8Array(4),
    base:empty(),glass:empty(),detailLayout:[0,0]}
  const g={p:door.p,time:0,space:{open:new Set()},doorTimers:{}}
  const visit=()=>{
    const lights=[]
    view.syncTiles(g,lights)
    return lights
  }
  view.addTile(d)
  assert.deepEqual(visit(),[])
  view.addDetail(d,empty(),0)
  assert.deepEqual(visit(),[lamp])
  g.room={id:door.id}
  assert.deepEqual(visit(),[lamp])
  g.room={id:'upstairs'}
  assert.deepEqual(visit(),[])
  g.room=null
  uniforms.day.value=1
  assert.deepEqual(visit(),[])
  mat.dispose();model.dispose()
})

test('one porch lantern reuses the last spare halo and fades across the road after a rebase',()=>{
  const lamp={kind:'porch',p:[128,128],y:19,out:[.6,.8]}
  const g={p:lamp.p,time:2,y:17}
  const u={day:{value:0},lampBounds:bank(),pools:bank(),paintLight:bank()}
  const pool=new LampPool(),halos=new LampHalos(u)
  const street=Array.from({length:63},()=>({kind:'lamp',p:lamp.p,y:23}))
  function draw(range){
    g.p=add(lamp.p,lamp.out,range)
    g.time+=1/60
    pool.write(u,[lamp],g,[128,0])
    halos.sync([{group:{visible:true},d:{lights:street}}],g.p,[128,0],pool)
    return u.pools.value[0].w
  }
  const power=draw(0)
  assert.deepEqual(u.lampBounds.value[0].toArray(),[.6,.8,0,0])
  assert.equal(halos.geometry.drawRange.count,64)
  const {position,marine}=halos.geometry.attributes
  near(position.getX(63),0);near(position.getY(63),18.979);near(position.getZ(63),128)
  near(marine.getX(63),-power)
  const dim=draw(19)
  assert(dim>0&&dim<power)
  assert.equal(draw(25),0)
  assert.equal(halos.geometry.drawRange.count,63)
  street.push({kind:'lamp',p:lamp.p,y:41,marine:true})
  draw(2)
  assert.equal(halos.geometry.drawRange.count,64)
  assert.equal(marine.getX(63),1)
  halos.geometry.dispose();halos.material.dispose()
})

test('runoff orders nearby edges by the closest point, tracking slope and handedness across a rebase',()=>{
  const awnings=new Awnings(),{eave,apron,edgeCount}=awnings.uniforms
  const x=-5305600,z=6544384
  const doors=Array.from({length:6},(_,i)=>({
    u:[-1,0],out:[0,1],awning:{p:[x+(i?0:5),z+i],depth:1.4,span:12,y:32,left:30,right:29.84}
  })).reverse()
  const run=(lines,q,origin)=>{
    awnings.begin(lines,q)
    for(const f of doors)awnings.offer(f,[x,z])
    awnings.write(origin)
    return edgeCount.value
  }
  assert.equal(run(3240,2,[x,z]),4)
  assert.deepEqual(eave.value[0].toArray(),[5,32,0,6])
  assert.deepEqual(apron.value[0].toArray(),[0,1.4,29.84,30])
  assert.equal(run(2185,1,[x+128,z]),2)
  assert.deepEqual(eave.value[0].toArray(),[-123,32,0,6])
  assert.equal(run(953,0,[x,z]),1)
  assert.equal(run(120,2,[x,z]),0)
  assert.equal(run(0,2,[x,z]),0)
  assert(!awnings.nearest.some(Boolean))
})

test('a shop with unloaded fittings neither lights the street nor sheds rain from missing fabric',()=>{
  const scene=new Scene(),mat=new MeshBasicMaterial(),model=new BoxGeometry()
  const uniforms={drawLimit:{value:146},detailFade:{value:0},powder:{value:0},shopPower:{value:1}}
  const view=Object.assign(Object.create(View.prototype),{
    scene,mat,doorGeo:[model,model,model],tiles:new Map(),openLeaves:[],quality:0,origin:[0,0],uniforms,awnings:new Awnings()
  })
  const door={id:'shop',p:[0,0],a:[-1,0],u:[1,0],out:[0,1],y:5,w:2,store:true,
    shopLamp:{kind:'fascia',p:[0,.63],out:[0,1],gap:2,y:8.24,depth:1},
    awning:{p:[0,1],y:7,depth:1,span:7,left:5,right:5}}
  const mesh=()=>new Batch().bake()
  const d={...flat(),labels:[],lights:[],doors:[door],mask:new Uint8Array(4),
    base:mesh(),glass:mesh(),detailLayout:[0,0]}
  const g={p:[0,1],time:0,space:{open:new Set()},doorTimers:{}}
  view.addTile(d)
  const sceneState=()=>{
    const lights=[]
    view.awnings.begin(953,0)
    view.syncTiles(g,lights)
    view.awnings.write([0,0])
    return [lights.length,view.awnings.count]
  }
  assert.deepEqual(sceneState(),[0,0])
  view.addDetail(d,mesh(),0)
  assert.deepEqual(sceneState(),[1,1])
  g.room={id:'flat'}
  assert.deepEqual(sceneState(),[0,1])
  g.room={id:'shop'}
  assert.deepEqual(sceneState(),[1,1])
  uniforms.shopPower.value=0
  assert.deepEqual(sceneState(),[0,1])
  const rain=view.makeWeather()
  assert.equal(rain.geometry.attributes.position.count,3456*2)
  assert.equal(rain.material.depthWrite,false)
  rain.geometry.dispose()
  rain.material.dispose()
  mat.dispose()
  model.dispose()
})
