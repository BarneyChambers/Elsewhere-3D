import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector2,Vector4} from 'three'
import {flat,world} from './fixture.mjs'
import {makeAnimal,species} from '../src/habitats.js'
import {add,dist,heading,sub,SIZE,HALF} from '../src/geo.js'
import {animalLimit,startle} from '../src/wildlife.js'
import {animalPrints,samplePrints,printLimit} from '../src/wild-sign-tracks.js'
import {wildPatches,wildPicks} from '../src/wild-signs.js'
import {browseNote,groundReading} from '../src/wild-sign-guide.js'
import {throughGlasses} from '../src/observations.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {Traces} from '../src/traces.js'

function field(d=flat()){
  const g=world({mode:'explore'},d)
  g.p=d.origin.slice();g.y=0;g.clock=700
  g.wildlife.refresh=100
  g.rain=g.snow=g.wet=g.packSnow=0
  return g
}
function follow(g,kind='roe-deer',p=add(g.p,[0,-.3]),id=1){
  const a=makeAnimal(kind,p,g.space.height(p),id)
  a.yaw=0
  g.wildlife.animals.push(a)
  return a
}
function view(g){
  return {origin:g.p.slice(),quality:0,scene:new Scene(),player:{root:{visible:false}},
    uniforms:{snow:{value:0},windVelocity:{value:new Vector2()},wakes:{value:Array.from({length:9},()=>new Vector4())}}}
}
function step(g,dt=.1){
  g.time+=dt;g.clock+=dt
  return samplePrints(g)
}

test('eight terrestrial species impress distinct split toes, paw pads and bounds into one rebased batch',()=>{
  const g=field(flat(112400,-111111)),worldView=view(g),fx=new Traces(worldView)
  for(const [i,kind] of Object.keys(species).entries())follow(g,kind,add(g.p,[i-4,0]),i+1)
  g.wildlife.animals[1].alert=2
  fx.draw(worldView,g)
  assert.equal(fx.marks.visible,false)
  for(const a of g.wildlife.animals)a.p=add(a.p,[0,-1.9])
  g.time+=.2;fx.draw(worldView,g)
  const marks=animalPrints(g)
  assert.equal(marks.length,8)
  assert.ok(marks.every(f=>Math.abs(f.angle)<.0001&&f.vz<0&&f.ux>0&&f.fresh===1))
  assert.equal(marks.find(f=>f.kind==='mountain-hare').running,true)
  assert(!marks.some(f=>f.kind==='bat'||f.kind==='hooded-crow'))
  assert.deepEqual(new Set(marks.map(f=>f.shape)),new Set([1,2,3]))
  const {attributes,drawRange}=fx.marks.geometry
  assert.equal(drawRange.count,48)
  for(let i=0;i<drawRange.count;i++){
    const n=Math.floor(Math.abs(attributes.stamp.getZ(i)))
    assert.equal(n,marks[Math.floor(i/6)].shape)
    assert.ok(Math.abs(attributes.position.getX(i))<6)
    assert.ok(Math.abs(attributes.position.getZ(i))<3)
  }
  const x=attributes.position.getX(0)
  worldView.origin[0]+=128
  fx.draw(worldView,g)
  assert.ok(Math.abs(attributes.position.getX(0)-x+128)<.001)
  assert.equal(g.tracks.length,0)
  assert.equal(g.sightings['roe-deer'],undefined)
})

test('rain erodes impressions permanently, snow holds them longer, and travel or a time reversal leaves no stale trail',()=>{
  for(const surface of ['rain','snow','earth']){
    const g=field(),a=follow(g)
    if(surface==='snow')g.packSnow=1
    samplePrints(g)
    a.p=add(a.p,[0,-1])
    const marks=step(g)
    assert.equal(marks.length,1)
    if(surface==='rain')g.rain=1
    step(g,11)
    if(surface==='rain'){
      assert.deepEqual(animalPrints(g),[])
      g.rain=0;step(g,1)
      assert.deepEqual(animalPrints(g),[])
    }else{
      step(g,53)
      assert.equal(marks.length,surface==='snow'?1:0)
      step(g,240)
      assert.deepEqual(marks,[])
    }
  }
  const g=field(),a=follow(g)
  samplePrints(g)
  a.p=add(a.p,[2,0]);step(g)
  assert.equal(animalPrints(g).length,1)
  g.clock-=1
  assert.deepEqual(samplePrints(g),[])
  a.p=add(a.p,[1,0]);step(g)
  assert.equal(animalPrints(g).length,1)
  g.wildlife.reset()
  assert.deepEqual(animalPrints(g),[])
})

test('an animal crossing hard paving, standing still, flying, sliding or teleporting cannot paint false tracks',()=>{
  const g=field(),a=follow(g)
  samplePrints(g)
  const road={feature:{tags:{highway:'residential'}},d:1}
  g.space.road=()=>road
  a.p=add(a.p,[0,-1])
  assert.equal(step(g).length,0)
  road.feature.roadSurface='dirt'
  assert.equal(step(g).length,0)
  a.p=add(a.p,[0,-13])
  assert.equal(step(g).length,0)
  a.p=add(a.p,[0,-1])
  assert.equal(step(g).length,1)
  a.air=3;a.p=add(a.p,[0,-1])
  assert.equal(step(g).length,1)
  a.air=0;a.down=true;a.p=add(a.p,[0,-1])
  assert.equal(step(g).length,1)
  const photo=Object.assign(Object.create(g),{photo:{game:g},time:g.time+40})
  assert.equal(samplePrints(photo)[0].fresh,animalPrints(g)[0].fresh)
  g.space.remove('0:0')
  assert.deepEqual(step(g),[])
})

test('an advancing tide washes away hoof prints and does not return them on the ebb',()=>{
  const d=flat()
  d.bands=Uint8Array.from({length:SIZE*SIZE},(_,i)=>i%SIZE<HALF-8?1:53)
  d.shore=new Uint8Array(d.bands.length);d.stages=[53]
  const g=field(d),a=follow(g)
  g.clock=184;samplePrints(g)
  a.p=add(a.p,[0,-1])
  assert.equal(step(g).length,1)
  g.clock=187
  assert.ok(g.space.water(a.p))
  assert.equal(step(g).length,0)
  g.clock=620
  assert(!g.space.water(a.p))
  assert.equal(step(g).length,0)
})

test('the animal budget and the original 42 human soles both fit at capacity',()=>{
  const g=field(),v=view(g),fx=new Traces(v)
  for(let i=0;i<animalLimit;i++)follow(g,'roe-deer',add(g.p,[i%8,Math.floor(i/8)]),i+1)
  g.packSnow=1;v.quality=2
  for(let i=0;i<60;i++)g.footfall(g.p)
  for(let i=0;i<45;i++){
    for(const a of g.wildlife.animals)a.p=add(a.p,[0,i%2?1:-1])
    g.time+=.2;fx.draw(v,g)
  }
  const geo=fx.marks.geometry
  assert.equal(g.tracks.length,42)
  assert.equal(animalPrints(g).length,printLimit)
  assert.equal(geo.drawRange.count,(42+printLimit)*6)
  assert.equal(geo.drawRange.count,geo.attributes.stamp.count)
  assert.ok(geo.attributes.position.array.every(Number.isFinite))
  assert.ok(geo.attributes.stamp.array.every(Number.isFinite))
})

test('a real roe deer follows a nearby stand even after a personal pick, then breaks off when startled',()=>{
  const d=flat()
  d.env={biome:'grass',temperature:.55,moisture:.63}
  d.fieldwork={materials:{clay:2}}
  const g=field(d),f=wildPatches(g,g.p,45).find(a=>['flowers','leaves'].includes(a.crop)&&Math.abs(a.p[1])<34)
  assert.ok(f)
  const deer=follow(g,'roe-deer',add(f.p,[0,3.4]))
  g.p=add(f.p,[0,19]);g.crouch=true
  g.tradeskills={day:g.day,known:[],squares:[f.key]}
  assert.deepEqual(wildPatches(g,g.p,45),[])
  deer.timer=0;deer.size=1;deer.r=(a=0,b=1)=>a+.5*(b-a)
  samplePrints(g)
  g.wildlife.update(g,.1);step(g)
  assert.deepEqual(deer.browse,f.p)
  for(let i=0;i<27;i++){g.wildlife.update(g,.1);step(g)}
  assert.ok(dist(f.p,deer.p)<1.4)
  assert.equal(deer.action,'graze')
  const trail=animalPrints(g)
  assert.ok(trail.length>1)
  assert.ok(trail.every(mark=>Math.abs(mark.angle)<.02))
  g.p=add(trail[0].p,[0,1]);g.camYaw=0
  assert.match(groundReading(g,true),/Fresh roe deer prints · Moving north/)
  assert.deepEqual(g.sightings,{})
  startle(g,deer,g.p)
  g.wildlife.update(g,.1)
  assert.equal(deer.gait,2)
  assert.equal(deer.browse,null)
  assert.deepEqual(g.tradeskills.squares,[f.key])
})

test('the lens identifies a visible feeding patch without awarding a sighting or exposing a hidden site',()=>{
  const d=flat()
  d.env={biome:'grass',temperature:.55,moisture:.63}
  d.fieldwork={materials:{clay:2}}
  const g=field(d),f=wildPatches(g,g.p,40).find(f=>['flowers','leaves'].includes(f.crop))
  const a=follow(g,'roe-deer',add(f.p,[1,0]))
  g.p=add(a.p,[0,15]);g.camYaw=0
  g.glasses=4;g.pitch=Math.atan2(1.594-species[a.kind].focus*a.size,15)
  a.action='graze'
  const read=()=>browseNote(g,throughGlasses(g))
  assert.ok(read().includes('Beside '+wildPicks[f.crop].name.toLowerCase()))
  g.camYaw=Math.PI
  assert.equal(read(),'')
  g.camYaw=0
  a.alert=2
  assert.equal(read(),'')
  a.alert=0;g.tradeskills={day:g.day,known:[],squares:[f.key]}
  assert.equal(read(),'')
  g.tradeskills=undefined
  const [x,z]=f.p
  g.space.index(d,[{a:[x-.5,z+1.2],b:[x+.4,z+1.2],y:0,h:3,r:.05}])
  assert.equal(throughGlasses(g)?.a,a)
  assert.equal(read(),'')
  assert.deepEqual(g.sightings,{})
})

test('a dedicated client reads the observed stride without receiving a trail or revealing live animal positions',()=>{
  const server=field(),client=field(),tx={},rx={}
  for(const g of [server,client])g.readyAtSpawn()
  client.serverReplica=true
  const fox=follow(server,'red-fox')
  const sync=()=>applyFrame(client,JSON.parse(JSON.stringify(makeFrame(server,tx))),rx)
  sync();samplePrints(client)
  fox.p=add(fox.p,[1,0]);fox.alert=2
  server.time+=.2;server.clock+=.2
  sync();step(client)
  const prints=animalPrints(client)
  assert.equal(prints.length,1)
  assert.ok(Math.abs(prints[0].angle-Math.PI*.5)<.001)
  client.camYaw=heading(sub(prints[0].p,client.p));client.crouch=true
  assert.match(groundReading(client,true),/red fox prints · Fled east/)
  assert.equal(animalPrints(server).length,0)
  assert.deepEqual(server.sightings,{})
})
