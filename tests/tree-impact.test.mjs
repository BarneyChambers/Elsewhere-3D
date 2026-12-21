import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {tree} from '../src/flora.js'
import {Land} from '../src/tiles.js'
import {Flow} from '../src/horde.js'
import {geometry} from '../src/actors.js'
import {Batch,T,STRIDE} from '../src/mesh.js'
import {add,centerBox,dist2,dot,heading,point,tile} from '../src/geo.js'
import {bendTrees} from '../src/tree-impact.js'
import {flat,world,advance} from './fixture.mjs'

function grove({h=8,mode='bare',slope=0,cross=0,wall=false}={}){
  const d=Object.assign(flat(),{seed:8301,box:centerBox([0,0],64),fs:[],blocks:[],shadows:[],
    env:{biome:'grassland',temperature:.4},base:new Batch(),near:new Batch(),h:p=>-p[1]*slope+p[0]*cross,
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}})
  const side=Math.sqrt(d.heights.length)
  for(let i=0;i<d.heights.length;i++)d.heights[i]=d.h([-64+128*(i%side)/(side-1),-64+128*Math.floor(i/side)/(side-1)])
  for(const band of [d.base,d.near])band.box([17,1],0,1,1,1,0x634835,T.wood)
  tree(d,[0,-4],'stem',h,mode,true)
  tree(d,[14,-1],'other',7,'pine',true)
  if(wall)d.solid([-2,-9],[2,-9],0,5,null,.08)
  delete d.h;delete d.solid;delete d.roadSpace
  return structuredClone({...d,base:d.base.bake(),near:d.near.bake()})
}
function run(speed,{model=1,rate=60,seconds=2,...options}={}){
  const d=grove(options),g=world({mode:'explore'},d),s=d.solids[0]
  const v=g.vehicles.car={id:'car',type:'car',p:[0,0],v:speed,u:[0,-1],model,hp:100,fuel:86,modified:true,yaw:0,y:0}
  g.driving='car';g.reindex()
  const sounds=[],nav=g.navVersion
  g.sound=id=>sounds.push(id)
  advance(g,seconds,{},rate)
  return {g,d,s,v,sounds,nav}
}
const mesh=d=>({d,base:{geometry:geometry(d.base)},near:{geometry:geometry(d.near)}})

test('a crash fells a slender trunk once, opens the route, and leaves mature trees and parking taps solid',()=>{
  for(const rate of [20,60,144]){
    const {g,d,s,v,nav,sounds}=run(17,{rate})
    assert(s.snapped&&g.breaks.size===1&&g.carImpact.tree)
    assert(v.p[1]<-15&&v.v>6&&v.v<17&&v.hp>90&&v.hp<100)
    assert.equal(g.navVersion,nav+1)
    assert(!g.tipping.size&&!g.space.solid(s.a,s.y,.31))
    assert.equal(sounds.filter(id=>id==='snapFence').length,1)
    assert.equal(sounds.filter(id=>id==='brush').length,1)
    const flow=new Flow()
    flow.raster(g)
    assert.equal(flow.wall[flow.index(s.a)],0)
    assert.equal(flow.wall[flow.index(d.solids[1].a)],1)
  }
  for(const {g,s,v} of [run(2.4),run(26,{h:16})]){
    assert(!s.snapped&&!g.breaks.size&&v.p[1]>-2)
    assert(g.space.solid(s.a,s.y,.3,1.68,v.id))
  }
})

test('diameter and vehicle mass change break resistance and condition loss',()=>{
  const sapling=run(17,{h:4}),large=run(17,{h:12})
  assert(large.s.snapped&&sapling.s.snapped&&sapling.v.hp>large.v.hp&&sapling.v.v>large.v.v)
  assert(!run(6,{model:9}).s.snapped&&run(6,{model:2}).s.snapped)
  assert(run(17,{model:9}).v.hp<run(17,{model:2}).v.hp)
})

test('the root clears the cab, and a blocked fall deflects to clear ground',()=>{
  const {s,d}=run(17),l=s.tree,t=mesh(d)
  bendTrees(t,l.fall.at+.2)
  for(let i=l.base;i<l.base+16;i++)assert(Math.abs(d.base.data[i*STRIDE])>.87)
  assert(dot(l.fall.u,[0,-1])>.99)
  const blocked=run(17,{wall:true}),b=blocked.s.tree.fall
  assert(Math.abs(b.u[0])>.15&&b.u[1]<-.5)
  const root=add(s.a,[b.dx,b.dz])
  assert.equal(blocked.g.space.cast(root,.35,add(root,b.u,l.h),.35,s.r),1)
})

test('root, branches, fronds and crown settle on slopes without moving the next tree or ground cover',()=>{
  for(const mode of ['bare','green','pine','palm','date','umbrella','cypress']){
    const {g,d,s}=run(17,{mode,slope:mode==='pine'?-.11:.095,cross:.07})
    const t=mesh(d),l=s.tree,b=l.fall,base=d.base.data.slice(),near=d.near.data.slice()
    bendTrees(t,b.at+b.life*.53)
    const swinging=d.base.data.slice()
    assert.notDeepEqual(base,swinging)
    bendTrees(t,b.at+b.life*1.2)
    assert(!b.complete&&b.main&&b.detail)
    bendTrees(t,b.at+b.life*2)
    assert(b.complete&&!b.main&&!b.detail)
    assert.notDeepEqual(d.base.data,swinging)
    let leaves=0,reach=0
    for(const [name,old,start,count] of [['base',base,l.base,l.n],['near',near,l.near,l.m]]){
      const ar=d[name].data,first=start*STRIDE,end=(start+count)*STRIDE
      assert.deepEqual(ar.slice(0,first),old.slice(0,first))
      assert.deepEqual(ar.slice(end),old.slice(end))
      for(let i=first;i<end;i+=STRIDE){
        const p=[ar[i],ar[i+2]],height=ar[i+1]-g.space.height(p)
        assert(height>-.002&&height<l.h*.58,mode+' clearance '+height)
        reach=Math.max(reach,s.a[1]-p[1])
        if(old[i+8]===T.leaf||old[i+8]===T.frond){
          assert.equal(ar[i+8],old[i+8]+.25)
          leaves++
        }
      }
    }
    assert(reach>l.h*.83)
    assert.equal(leaves>0,mode!=='bare')
    const data=t.base.geometry.attributes.position.data,version=data.version
    bendTrees(t,b.at+90)
    assert.equal(data.version,version)
  }
})

test('mid-fall exports, unloads and travel reproduce the same rest pose and suppress repeat impact effects',async()=>{
  const {g,d,s}=run(17,{seconds:.28}),t=mesh(d)
  bendTrees(t,g.time)
  assert(s.snapped&&g.tipping.size===1)
  const payload=await saveWorld(new World(g.seed),{progress:g.snapshot(),camera:{x:0,y:0,z:17}})
  await readWorldSave(payload)
  const saved=JSON.parse(payload).world.progress
  bendTrees(t,g.time+3)
  const check=(game,sector)=>{
    assert(!game.tipping.size&&sector.solids[0].snapped&&!sector.solids[1].snapped)
    assert(!game.space.solid(s.a,s.y,.3,1.76,'car'))
    bendTrees(mesh(sector),game.time)
    assert.deepEqual(sector.base.data,d.base.data)
    assert.deepEqual(sector.near.data,d.near.data)
  }
  const fresh=grove()
  check(world({saved},fresh),fresh)
  g.unload(d.key)
  const next=grove()
  g.integrate(next);check(g,next)
  g.relocate({town:'Range',centre:[0,0],p:[0,0]})
  const back=grove()
  g.integrate(back);check(g,back)
  saved.breaks[Object.keys(saved.breaks)[0]][4]=9000
  const bad=grove()
  world({saved},bad)
  assert(!bad.felled&&!bad.solids[0].snapped)
})

test('a mapped palm keeps its identity across generated sector detail changes at world coordinates',()=>{
  const p=[-16287446,-11107917],w=new World('Trees')
  w.query=()=>[point('mapped',p,{natural:'tree',height:'8'})]
  const land=new Land(w),sector=level=>land.generate(...p.map(tile),level)
  const d=sector(0),g=world({mode:'explore'},d),u=[0,-1],start=add(p,u,-3.3)
  g.y=g.space.height(start);g.p=start
  g.vehicles.car={id:'car',type:'car',p:start,y:g.y,v:15,u,model:1,hp:100,fuel:86,modified:true,yaw:heading(u)}
  g.driving='car';g.reindex()
  advance(g,.2)
  assert(d.solids.some(s=>s.snapped&&dist2(s.a,p)<.0001))
  g.unload(d.key)
  const next=sector(2)
  g.integrate(next)
  const s=next.solids.find(s=>s.tree&&dist2(s.a,p)<.0001)
  assert(s.snapped&&!g.tipping.size)
  bendTrees(mesh(next),g.time)
  assert(s.tree.fall.complete)
})

test('standing crowns fit the distant tree and keep low sprays above the ground',()=>{
  for(const mode of ['pine','green','cypress']){
    for(let seed=0;seed<32;seed++){
      const d={seed,box:centerBox([0,0],64),fs:[],blocks:[],shadows:[],solids:[],
        env:{biome:'grassland',temperature:.4},base:new Batch(),near:new Batch(),
        h:()=>0,solid(){this.solids.push({})},loot(){}}
      const h=6+seed%9
      assert.ok(tree(d,[0,0],'elm',h,mode))
      const {data,indices}=d.base.bake()
      assert.ok(indices.length/3<=(mode==='green'?211:267))
      assert.ok(d.near.indices.length/3<=(mode==='green'?326:422))
      let peak=0
      for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.leaf){
        peak=Math.max(peak,data[i+1])
        // Distant billboards are centred at half height with 12.5%
        // padding at each end. Reserve the lower trunk for bare bark.
        assert.ok(data[i+1]>.06*h,mode+' base '+data[i+1]/h)
      }
      assert.ok(peak>=.95*h&&peak<=1.125*h,mode+' height '+peak/h)
    }
  }
})

test('forest pines keep a clear understory and a bounded canopy in the static leaf batch',()=>{
  const profiles=new Set()
  for(let seed=0;seed<32;seed++){
    const d={seed,box:centerBox([0,0],64),fs:[],blocks:[],shadows:[],solids:[],
      env:{biome:'taiga'},base:new Batch(),near:new Batch(),
      h:()=>17,solid(){this.solids.push({})},loot(){}}
    const h=5.3+seed%11
    assert.ok(tree(d,[0,0],'stand',h,'pine',true))
    const {data}=d.base.bake()
    assert.equal(d.solids.length,1)
    let count=0,peak=0
    for(let k=0;k<data.length;k+=STRIDE)if(data[k+8]===T.leaf){
      const height=data[k+1]-17
      assert.ok(height>2.34)
      assert.ok(data[k+6]===-2||data[k+6]===-1)
      peak=Math.max(height,peak)
      count++
    }
    assert.ok(peak>=h&&peak<1.1*h)
    assert.ok(count>=232&&count<=368)
    assert.ok(d.base.n+d.near.n<=920)
    profiles.add(count)
  }
  assert.ok(profiles.size>5)
})
