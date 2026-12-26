import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,MeshBasicMaterial} from 'three'
import {Land} from '../src/tiles.js'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {flat,world,input,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {planVault} from '../src/traversal.js'
import {VehicleHull} from '../src/vehicle-contact.js'
import {geometry} from '../src/actors.js'
import {syncBreaks,RoadDebris} from '../src/road-debris.js'
import {tile,add,normal,sub,unit,heading,middle,dist2} from '../src/geo.js'

const panel=(kind,x=0,z=-4)=>({a:[x-1.2,z],b:[x+1.2,z],r:.066,y:0,h:.9,fence:.9,
  span:kind?[kind,0xb75233,0,6,0,0]:undefined})
function run(kind='picket',speed=16,model=0,rate=60){
  const wall=panel(kind)
  const tile=flat(0,0,[wall,panel(kind,2.4),panel(kind,-2.4)])
  const g=world({mode:'explore'},tile)
  const v={id:'car',p:[0,0],y:0,yaw:0,u:[0,-1],v:speed,model,hp:100,fuel:95,modified:true}
  g.vehicles.car=v;g.driving=v.id;g.reindex()
  const sounds=[]
  g.sound=id=>sounds.push(id)
  advance(g,1,input,rate)
  return {g,v,wall,tile,sounds}
}
test('wood and hedges give way to a moving car, while a tap and a wall stay solid',()=>{
  for(const kind of ['picket','rail','hedge']){
    const slow=run(kind,2.24)
    assert(!slow.wall.snapped&&slow.v.p[1]>-2)
    for(const rate of [20,60,144])for(let model=0;model<10;model++){
      const {g,v,wall,sounds}=run(kind,16,model,rate)
      assert(wall.snapped&&g.breaks.size===1)
      assert.equal(sounds.filter(id=>id===(kind==='hedge'?'brush':'snapFence')).length,1)
      assert(v.hp>94&&v.hp<100&&v.v<16&&v.v>10&&v.p[1]<-11)
      assert(!g.space.solid([0,-4],0,.35))
      assert(g.space.solid([1.9,-4],0,.35))
    }
  }
  const hard=run(null)
  assert(hard.v.hp<90&&hard.v.p[1]>-2&&!hard.wall.snapped&&hard.sounds.includes('crash'))
})

test('vehicle mass and side contact affect whether a span is torn free',()=>{
  const light=run('rail',3.97,9),heavy=run('rail',3.97,2)
  assert(!light.wall.snapped&&heavy.wall.snapped)
  const s=panel('picket'),g=world({mode:'explore'},flat(0,0,[s]))
  g.vehicles.car={id:'car',p:[0,0],y:0,yaw:Math.PI*.5,u:[1,0],v:.01,lateral:-14,model:3,hp:100,fuel:53}
  g.driving='car';g.reindex()
  advance(g,.5)
  assert(s.snapped&&g.vehicles.car.p[1]<-4.25)
})

test('an opening survives an Elsewhere export and allows a pursuer through without a climb',async()=>{
  const {g}=run(),progress=g.snapshot()
  const payload=await saveWorld(new World(g.seed),{progress,camera:{x:0,y:0,z:17}})
  await readWorldSave(payload)
  const saved=JSON.parse(payload).world.progress
  const t=flat(0,0,[panel('picket'),panel('picket',2.4)])
  const b=world({saved},t)
  assert.equal(b.breaks.size,1)
  assert(t.solids[0].snapped&&!t.solids[1].snapped)
  b.driving=null;b.vehicles={};b.reindex();b.p=[0,-6.2]
  assert(!planVault(b.space,[0,-3.37],0,[0,-1]))
  const z=infected('visitor',[0,0],5,true)
  b.enemies=[z];b.mode='horde'
  // This seed starts with its back to the opening. Require the
  // original crossing deadline and a real turn before the strike.
  let launch=0
  for(let i=1;i<=172;i++){
    b.update(1/60,input)
    assert(!z.vault)
    if(z.attack===1)launch=i
    if(i===138)assert(z.p[1]<-4.5)
    if(b.health<100){
      assert(launch&&i-launch===24)
      break
    }
  }
  assert(z.p[1]<-4.5&&b.health<100)
  b.unload(t.key)
  const fresh=flat(0,0,[panel('picket')])
  b.integrate(fresh)
  assert(!b.space.solid([0,-4],0,.3))
  assert.equal(fresh.breakage[0].at,-Infinity)
})

test('streamed fence damage updates only the matching triangles in the two shared mesh batches',()=>{
  const p=[-3720927.93215,8773160.30612]
  const land=new Land(new World('Hollow-18PWFT0'))
  const d=land.generate(...p.map(tile),0)
  const s=d.solids.find(s=>s.span&&dist2(middle(s.a,s.b),p)<.001)
  assert.equal(s.span[0],'rail')
  assert(s.span[3]>0&&s.span[5]>0,'the real garden span has triangles in both batches')
  const t={d,base:{geometry:geometry(d.base)},near:{geometry:geometry(d.near)}}
  const indices=[d.base.indices.slice(),d.near.indices.slice()]
  const g=world({mode:'explore'},d)
  const a=normal(unit(sub(s.b,s.a))),start=add(p,a,-3.2)
  const v={id:'car',p:start,y:g.space.height(start),u:a,yaw:heading(a),v:16,model:0,hp:100,fuel:55}
  g.p=start;g.y=v.y;g.vehicles.car=v;g.driving=v.id;g.reindex()
  advance(g,.15)
  assert(s.snapped)
  syncBreaks(t)
  assert.equal(t.missing,d.breakage.length)
  for(const [i,target] of [t.base,t.near].entries()){
    for(const e of d.breakage){
      const a=e.s.span[2+i*2],n=e.s.span[3+i*2]
      indices[i].fill(0,a,a+n)
    }
    assert.deepEqual(indices[i],target.geometry.index.array)
  }
  const version=t.base.geometry.index.version
  syncBreaks(t)
  assert.equal(t.base.geometry.index.version,version)
})

test('the close debris pool is bounded, rebases and clears the roof of the moving car',()=>{
  const {g,v,tile}=run()
  const debris=new RoadDebris({scene:new Scene(),mat:new MeshBasicMaterial()})
  const e=tile.breakage[0]
  for(const ms of [0,80,160,200,280,360,440,560,690]){
    g.time=e.at+ms/1000
    v.p=[0,-1.79-ms*.014]
    debris.sync(g,[0,0])
    const car=new VehicleHull(v,null,0),m=debris.mesh
    assert(m.visible&&m.count>0&&m.count<=296)
    for(let i=0;i<m.count;i++){
      const a=m.instanceMatrix.array.subarray(16*i,16*i+16)
      assert(a.every(Number.isFinite))
      if(a[13]>.14)assert(!car.project({x:a[12],y:a[13],z:a[14]},.007,1,false))
    }
  }
  const before=debris.mesh.instanceMatrix.array[12]
  debris.sync(g,[100,0])
  assert(Math.abs(debris.mesh.instanceMatrix.array[12]+100-before)<.0001)
  g.p=[128,0];debris.sync(g,[128,0])
  assert(!debris.mesh.visible)
})
