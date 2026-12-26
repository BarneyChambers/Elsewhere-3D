import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {flat,input,world} from './fixture.mjs'
import {dist,facing} from '../src/geo.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {restAngle} from '../src/cycles/balance.js'
import {letGo} from '../src/cycles/parking.js'
import {hitch,makeCaravan,socket} from '../src/caravan.js'
import {RoadEffects} from '../src/road-effects.js'
import {View} from '../src/renderer.js'
import {contactLimit,frameLanding,groundRate,roadBed,roadHits} from '../src/road-plume.js'

// Exercise the actual car, loading, tip and impact steps. Do not simulate a
// hit by writing the cabin feedback event, which lighter bikes do not set.
function stage({key='superbike',speed=22,wet=0,snow=0,surface='asphalt',down=false,quality=2,settings={}}={}){
  const order=buildOrder('Bike probe',key),d=flat()
  const bike={...orderVehicle(order,'bike/'+order.stamp),p:[0,speed<0?10:-10],yaw:0,y:0}
  if(down)bike.tip=restAngle(coachPlan(bike),1)
  d.cycles=[bike]
  d.features.push({kind:'line',tags:{highway:'primary',width:12},roadSurface:surface,p:[[0,-55],[0,55]]})
  const g=world({mode:'explore'},d)
  const a=g.vehicles.v={id:'v',p:[0,0],v:speed,yaw:0,u:facing(0),model:0,hp:100,fuel:80,y:0}
  g.wet=wet;g.packSnow=snow;g.driving=a.id;g.reindex()
  const view={origin:[0,0],scene:new Scene(),quality,settings,uniforms:{windVelocity:{value:{x:1.2,y:-2.3}}}}
  const fx=new RoadEffects(view),b=g.vehicles[bike.id]
  const run=(n,hz=60)=>{
    const seen=new Set()
    for(let i=0;i<n;i++){
      g.update(1/hz,input);g.wet=wet;g.packSnow=snow
      fx.draw(view,g)
      for(const d of fx.drops)seen.add(d)
    }
    return [...seen]
  }
  return {g,a,b,view,fx,run}
}
const burst=(all,event)=>all.filter(d=>d.t===event.time&&dist(d.p,event.p)<.001)
const spark=d=>d.shape===3
const near=(a,b,tol=.001)=>assert(Math.abs(a-b)<tol,a+' ≈ '+b)

test('a real shunt produces one bumper strike and one low peg impact before the rebound and slide',()=>{
  const counts=[]
  for(const hz of [30,60,120]){
    const {g,fx,b,run}=stage()
    const all=run(2*hz,hz),hits=roadHits(g)
    assert.deepEqual(hits.map(c=>c.kind),['strike','land'])
    assert(!g.carImpact)
    const [hit,land]=hits
    near(hit.p[0],0);near(hit.p[1],-9,.04)
    // The front wheel turns to the side on this square rear hit.
    near(land.p[0],1.60,.03);near(land.p[1],-16.60,.1)
    assert(burst(all,hit).some(spark)&&burst(all,land).some(spark))
    assert(land.time>hit.time&&land.time<fx.marks[0].t)
    assert(fx.marks.every(m=>m.cut&&m.kind===0&&dist(m.a.p,m.b.p)<1))
    assert.equal(fx.tracks.geometry.attributes.ink.getW(0),4)
    near(b.p[0],2.80,.04);near(b.p[1],-22.87,.04);near(b.hp,79.31,.1)
    assert(!b.rolling&&!b.fall)
    counts.push(all.filter(spark).length)
  }
  assert(Math.max(...counts)<=Math.min(...counts)*1.12)
})

test('a momentarily stationary peg above the road cannot scrape it during the bounce',()=>{
  const {b,fx,run}=stage()
  run(88,120)
  assert(b.fall?.hit&&Math.abs(b.fall.speed)<.28)
  assert(!fx.slides.has(b))
  run(14,120)
  assert(!b.fall&&fx.slides.has(b))
})

test('light frames, grounded bikes, sidecars and a reversing trailer keep distinct contact geometry',()=>{
  const pedal=stage({key:'citybike'}),all=pedal.run(100)
  const [hit,land]=roadHits(pedal.g)
  assert(hit.pedal&&hit.intensity<.4&&land.intensity<.2)
  assert(!burst(all,hit).some(spark)&&!burst(all,land).some(spark))
  const fallen=stage({down:true})
  fallen.run(110)
  assert.deepEqual(roadHits(fallen.g).map(c=>c.kind),['strike'])
  assert(fallen.fx.marks.some(m=>m.cut))
  const {g,b,fx,run}=stage({key:'sidecar'}),events=run(60)
  assert(!b.tip&&!b.fall&&b.rolling)
  assert.deepEqual(roadHits(g).map(c=>c.kind),['strike'])
  assert(g.carImpact&&events.some(spark)&&!burst(events,g.carImpact).length)
  assert(fx.marks.length>12&&fx.marks.every(m=>!m.cut))
  const [back,outer]=fx.loose.get(b).wheels
  near(dist(back.p,outer.p),Math.hypot(coachPlan(b).sideZ+.396,.308))
  const rig=stage({key:'citybike',speed:-8})
  rig.a.tow='t'
  const trailer=rig.g.caravans.t=makeCaravan(rig.a,'t')
  rig.g.reindex()
  const spray=rig.run(39),hits=roadHits(rig.g)
  assert.equal(hits.length,1);assert.equal(hits[0].source,trailer.id)
  near(hits[0].p[1],9.11,.1)
  assert(burst(spray,hits[0]).length&&dist(hitch(rig.a),socket(trailer))<.00001)
})

test('a landing and the sliding support respond to the wet road, powder, gravel and mud',()=>{
  for(const [options,name,shape,mist,kind] of [
    [{wet:1},'asphalt',1,true,0],[{snow:1},'snow',1,true,2],
    [{surface:'gravel'},'gravel',2,true,1],[{surface:'gravel',wet:1},'mud',2,false,1]
  ]){
    const {g,fx,run}=stage(options),all=run(100)
    const land=roadHits(g)[1],debris=burst(all,land)
    assert.equal(roadBed(g,land.p,land.level).name,name)
    assert(!all.some(spark))
    assert(debris.some(d=>d.shape===shape&&d.driftX>0&&d.driftZ<0))
    assert.equal(debris.some(d=>d.shape===0),mist)
    const cuts=fx.marks.filter(m=>m.cut)
    assert(cuts.length>1&&cuts.every(m=>m.kind===kind))
    assert(cuts.some(m=>m.t>land.time))
    const ink=fx.tracks.geometry.attributes.ink
    assert.equal(ink.getW(fx.marks.indexOf(cuts[0])*6),kind+4)
  }
})

test('a stationary fall presses one mark into snow even without movement effects',()=>{
  const {g,b,run,fx}=stage({speed:0,snow:1,settings:{motion:false}})
  g.driving=null;letGo(g,b,0,3)
  assert.equal(run(120).length,0)
  assert.equal(roadHits(g).length,1);assert.equal(fx.marks.length,1)
  const [mark]=fx.marks,[land]=roadHits(g)
  assert(mark.cut&&mark.kind===2&&mark.t===land.time)
  near((mark.a.p[0]+mark.b.p[0])*.5,land.p[0])
})

test('the actual support decides shelter, hydrant reach, open water and the local throw slope',()=>{
  const g=world(),p=[11,8],d=g.space.get(p)
  g.wet=g.packSnow=1;g.time=5
  d.env={biome:'forest'};d.garrison={lots:[{type:'hangar',p,u:[1,0]}]}
  const dry=roadBed(g,p,0)
  assert(dry.covered&&!dry.wet&&dry.name==='asphalt')
  const f={p,y:.17,at:0,clock:g.clock}
  g.leaks.add(f)
  assert(roadBed(g,p,0).wet===1&&!roadBed(g,[13,8],0).wet)
  f.y=4.17;assert(!roadBed(g,p,0).wet)
  f.y=.17;g.clock+=56;assert(!roadBed(g,p,0).wet)
  const lake=flat()
  lake.features.push({kind:'area',tags:{natural:'water'},box:[-20,-20,20,20],
    p:[[-20,-20],[-20,20],[20,20],[20,-20],[-20,-20]]})
  const water=world({},lake)
  water.packSnow=1
  const wet=roadBed(water,[1,1],0)
  assert(wet.flooded&&wet.wet===1&&wet.name!=='snow')
  const {a,fx,view}=stage()
  water.vehicles.v=a;water.driving=a.id;water.speed=22;a.slip=.98
  for(let i=0;i<10;i++){water.time+=1/60;a.p[1]-=.42;fx.draw(view,water)}
  assert(!fx.marks.length&&fx.drops.some(d=>d.shape===1&&d.streak))
  assert(fx.drops.every(d=>d.shape<=1))
  const slope={get:()=>true,height:([x])=>x*.19}
  near(groundRate(slope,[0,0],0,[4,0],4),.76)
  slope.height=()=>8
  assert.equal(groundRate(slope,[0,0],0,[4,0],4),0)
})

test('a spark skips once, a droplet stops at the deck and a chip settles without further drift',()=>{
  const {g,fx,view}=stage()
  g.driving=null;fx.draw(view,g)
  for(const shape of [3,1,2])fx.puff(g,[0,0],.115,[2,0],.82,.8,.032,[1,.5,.2],.94,shape,0,.12)
  const [spark]=fx.drops
  g.time=spark.t+spark.flight+.02;fx.draw(view,g)
  assert.deepEqual(fx.drops.map(p=>p.shape),[3,2])
  const {position,profile}=fx.spray.geometry.attributes
  assert(position.getY(0)>.015&&profile.getW(0)>0)
  near(position.getY(1),.015)
  const x=position.getX(1),z=position.getZ(1)
  g.time+=.19;fx.draw(view,g)
  assert.deepEqual(fx.drops.map(p=>p.shape),[2])
  near(position.getX(0),x);near(position.getZ(0),z)
  g.time+=1;fx.draw(view,g)
  assert(!fx.spray.visible)
})

test('a sliding support follows the crossfall and breaks its groove across an airborne gap',()=>{
  const {g,b,view,fx}=stage({down:true,snow:1})
  g.driving=null;g.rolling.set(b.id,b);b.v=18;b.rolling=true
  g.space.height=p=>.19*p[0]
  const step=()=>{g.time+=1/60;b.p[1]-=.36;fx.draw(view,g)}
  step();step()
  const {left,right}=fx.marks[0].b
  near(right[1]-left[1],.19*(right[0]-left[0]))
  assert(right[1]-left[1]>.026)
  b.airborne=true;step();b.airborne=false;step()
  assert.equal(fx.marks.length,1)
  step();assert.equal(fx.marks.length,2)
})

test('photo rebasing, sleep, backward time and travel cannot replay or leak contact bursts',()=>{
  for(const change of ['sleep','rewind','travel']){
    const {g,fx,view,run}=stage()
    run(56)
    assert(fx.spray.visible&&fx.tracks.visible)
    const saved=JSON.stringify(g.snapshot()),n=fx.drops.length
    const position=fx.spray.geometry.attributes.position,x=position.getX(0)
    fx.draw(view,g);view.origin[0]=128
    fx.draw(view,{p:g.p,photo:{game:g}})
    near(position.getX(0),x-128)
    assert.equal(fx.drops.length,n);assert.equal(JSON.stringify(g.snapshot()),saved)
    if(change==='sleep')g.clock+=125
    else if(change==='rewind')g.time-=.4
    else{
      g.relocate({town:'Field',centre:[0,0],p:[0,0]})
      assert.equal(roadHits(g),undefined)
    }
    fx.draw(view,g);fx.draw(view,g)
    assert.equal(fx.drops.length+fx.marks.length,0)
    assert(!fx.tracks.visible&&!fx.spray.visible)
  }
})

test('a chain collision emits at the struck bumper, keeping camera culling independent of damage and sound',()=>{
  const queue=yaw=>{
    const {g,b,fx,view,run}=stage({speed:30}),cars=[],calls=[]
    delete g.vehicles[b.id]
    g.sound=(id,p,k)=>{if(id==='crash')calls.push([id,p,k])}
    for(let i=0;i<3;i++){
      const id='parked'+i
      cars.push(g.vehicles[id]={id,p:[0,-10-i*8],yaw:0,u:facing(0),v:0,model:1,hp:100,fuel:80,y:0})
    }
    g.reindex()
    view.cam=new PerspectiveCamera(59,1.65,.065,115)
    view.cam.position.set(0,3,4);view.cam.rotation.set(-.14,yaw,0,'YXZ')
    view.cam.updateMatrixWorld()
    view.pos=View.prototype.pos;view.project=View.prototype.project
    const all=run(66),hits=roadHits(g)
    assert(hits.length>=2&&hits.every(c=>c.kind==='bump'))
    assert(cars.every(v=>v.hp<100&&fx.loose.has(v)))
    assert(fx.marks.length&&fx.marks.every(m=>!m.cut))
    for(const hit of hits){
      assert(calls.some(c=>dist(c[1],hit.p)<.001))
      assert.equal(burst(all,hit).length>0,yaw===0)
    }
    view.cam.rotation.set(-.14,0,0,'YXZ');view.cam.updateMatrixWorld()
    if(yaw)assert(!burst(run(1),hits.at(-1)).length)
    return {calls,hits,health:cars.map(v=>v.hp)}
  }
  const forward=queue(0)
  near(forward.hits[0].p[1],-15.72,.05)
  assert.deepEqual(queue(Math.PI/2),forward)
  assert.deepEqual(queue(Math.PI),forward)
})

test('overlapping contacts and hydrants stay within two depth-tested buffers at every detail setting',()=>{
  for(const [quality,cap,jet] of [[0,88,176],[1,148,352],[2,208,594]]){
    const {g,view,fx,b}=stage({quality})
    const plan=coachPlan(b),angle=restAngle(plan,1)
    g.driving=null;g.time=3
    for(const flag of ['serverReplica','benchmark']){
      g[flag]=true;frameLanding(g,b,plan,angle,8);g[flag]=false
      assert.equal(roadHits(g),undefined)
    }
    for(let j=7;j>=0;j--)g.leaks.add({p:[j+3,2],y:.17,clock:g.clock,at:0})
    for(let frame=0;frame<12;frame++){
      g.time+=1/120
      for(let i=0;i<40;i++)frameLanding(g,b,plan,angle,8)
      fx.draw(view,g)
      assert.equal(roadHits(g).length,contactLimit)
      assert(fx.drops.length<=cap&&fx.spray.geometry.drawRange.count<=cap+jet)
      assert.equal(fx.tracks.geometry.drawRange.count,96)
    }
    assert.equal(fx.drops.length,cap)
    assert.deepEqual(fx.jets.map(f=>f.p[0]),[3,4,5,6])
    assert.equal(view.scene.children.length,2)
    for(const mesh of view.scene.children){
      assert(mesh.material.depthTest&&!mesh.material.depthWrite)
      for(const a of Object.values(mesh.geometry.attributes))assert(a.array.every(Number.isFinite))
    }
    assert(fx.drops.some(spark))
    view.settings.flashMode=1;fx.draw(view,g)
    assert(!fx.drops.some(spark))
    view.settings.motion=false;fx.draw(view,g)
    assert(!fx.drops.length&&fx.spray.visible&&fx.spray.geometry.drawRange.count<=96)
    g.leaks.clear();fx.draw(view,g)
    assert(!fx.spray.visible&&!fx.tracks.visible)
  }
})
