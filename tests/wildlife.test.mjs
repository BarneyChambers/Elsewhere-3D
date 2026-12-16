import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {world,advance,flat} from './fixture.mjs'
import {facing,dist,unit} from '../src/geo.js'
import {encounters,makeAnimal,populate,species} from '../src/habitats.js'
import {animalLimit} from '../src/wildlife.js'
import {pose,readAnimal,WildlifeView} from '../src/wildlife-view.js'
import {animalPin,inLens,throughGlasses,speciesOrder,restoreSightings,noteAnimal} from '../src/observations.js'
import {careHistory,offer,finishCare} from '../src/livestock.js'
import {validateSurvivor} from '../src/survivor-save.js'

function field(seed=1){
  return {...flat(),seed,env:{biome:'forest',temperature:.66},lights:[],roads:[]}
}
function meadow(){
  const g=world({mode:'explore'})
  g.clock=655
  return g
}
function add(g,kind,p,id=5,group=id){
  const a=makeAnimal(kind,p,0,id,group)
  g.wildlife.animals.push(a)
  return a
}
function run(g,n,hz=60){
  for(let i=0;i<Math.round(n*hz);i++){
    g.time+=1/hz
    g.wildlife.update(g,1/hz)
  }
}

test('the opening view waits for one rig per nearby species without stepping the herd',async t=>{
  const g=meadow()
  g.p=[0,0];g.y=0
  add(g,'sheep',[0,4])
  add(g,'sheep',[3,4],6)
  add(g,'dairy-cow',[229,0],7)
  add(g,'red-fox',[0,230],8)
  const view=new WildlifeView(),requested=[]
  let release
  const pending=new Promise(resolve=>{release=resolve})
  t.mock.method(view,'request',(_v,key)=>{requested.push(key);return pending})
  const before=g.wildlife.animals.map(a=>a.phase)
  let finished=false
  const first=view.prepare({},g).then(()=>{finished=true})
  await Promise.resolve()
  assert.deepEqual(requested,['sheep','dairy-cow'])
  assert(!finished)
  release()
  await first
  assert(finished)
  assert.deepEqual(g.wildlife.animals.map(a=>a.phase),before)
  g.y=260
  requested.length=0
  await view.prepare({},g)
  assert.deepEqual(requested,[])
})

test('arrival streams wildlife once and waits for the regular refresh interval',t=>{
  const g=meadow()
  const scan=t.mock.method(g.wildlife,'stream')
  g.wildlife.stream(g)
  assert.equal(g.wildlife.time,0)
  g.wildlife.update(g,1/60)
  assert.equal(scan.mock.callCount(),1)
  run(g,.4)
  assert.equal(scan.mock.callCount(),2)
})

test('all ten rigs share valid vertex and animation data across both detail levels',()=>{
  assert.equal(speciesOrder.length,10)
  for(const kind of speciesOrder){
    const buffer=readFileSync('assets/wildlife/'+kind+'.bin')
    const {meshes,poses,clips,jpeg}=readAnimal(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength))
    const {width,height,data}=poses.image
    assert.deepEqual([...jpeg.slice(0,3)],[255,216,255])
    assert.equal(data.length,width*height*4)
    assert(data.every(x=>(x&0x7c00)!==0x7c00))
    assert(meshes[1].index.count<meshes[0].index.count)
    const near=meshes[0].attributes
    for(const m of meshes){
      assert.equal(m.attributes.position,near.position)
      assert(m.index.array.every(i=>i<near.position.count))
      assert.equal(m.attributes.crossPose.count,animalLimit)
    }
    const joints=near.rigJoints
    assert(joints.array.every((x,k)=>k%3===2?x>=0&&x<=1:x>=0&&x<width/4))
    const a=makeAnimal(kind,[4000000.24,140000.8],2,9)
    assert(clips[a.action]&&clips[species[kind].feed])
    for(const [name,clip] of Object.entries(clips)){
      assert(clip.duration>0&&clip.start+clip.frames<height)
      a.action=name;a.phase=clip.duration*.966
      const e=pose(a,clips,[4000000,140000]).elements
      assert(e.every(Number.isFinite))
      assert(e[3]>=clip.start&&e[3]+1<=clip.start+clip.frames)
      assert(Math.abs(e[12]-.24)<1e-6&&Math.abs(e[14]-.8)<1e-6)
      // +Z on the imported rig must face the actual direction of travel.
      assert(dist(unit([e[8],e[10]]),facing(a.yaw))<1e-6)
    }
  }
})

test('seed, calendar, climate, land use and light select repeatable encounters',()=>{
  const found=new Set(),road={p:[[-46,0],[46,0]],tags:{highway:'residential'}}
  const polygon={kind:'area',tags:{landuse:'farmyard'},box:[-56,-56,56,56],p:[[-56,-56],[56,-56],[56,56],[-56,56]]}
  for(let k=1;k<171;k++){
    const d=field(k)
    if(k%3===0)d.features.push(polygon)
    if(k%3===1)d.env.biome='alpine'
    d.roads.push(road)
    for(const night of [false,true]){
      const groups=encounters(d,1,night)
      assert.deepEqual(groups,encounters(d,1,night))
      for(const {kind,p} of groups){
        assert(p.every(Number.isFinite))
        if(kind==='bat')assert(night)
        if(kind==='hooded-crow')assert(!night)
        if(kind==='reindeer')assert.equal(d.env.biome,'alpine')
        found.add(kind)
      }
    }
    d.env.ocean=true
    assert.deepEqual(encounters(d,1,false),[])
  }
  assert.deepEqual([...found].sort(),speciesOrder.toSorted())
})

test('population is capped, avoids walls, and revisiting a cached tile brings the herd back',()=>{
  const d=field(),g=world({mode:'explore'},d)
  g.clock=720
  while(!encounters(d,1,false).length)d.seed++
  const wild=g.wildlife
  wild.stream(g)
  const ids=wild.animals.map(a=>a.id)
  assert(ids.length>0)
  g.p=[444,0];wild.stream(g)
  assert.equal(wild.animals.length,0)
  g.p=[0,0];wild.stream(g)
  assert.deepEqual(wild.animals.map(a=>a.id),ids)
  for(let j=0;j<9;j++)for(let k=0;k<9;k++)
    populate(g.space,d,{kind:'sheep',n:3,p:[j*10-40,k*10-40],key:20+j*9+k},wild.animals,animalLimit)
  assert.equal(wild.animals.length,animalLimit)
  assert.equal(new Set(wild.animals.map(a=>a.id)).size,animalLimit)
  const blocked=world({},flat(0,0,[{a:[-15,0],b:[15,0],y:0,r:10,h:2}]))
  const list=[]
  populate(blocked.space,d,{kind:'moose',n:5,p:[0,0],key:11},list,animalLimit)
  assert.equal(list.length,0)
})

test('one alarm lifts a flock, actual wing calls follow it, then birds settle back on terrain',()=>{
  const g=meadow(),calls=[]
  g.sound=(...args)=>calls.push(args)
  const a=add(g,'hooded-crow',[0,7],1,17),b=add(g,'hooded-crow',[2,9],2,17)
  g.horde.noise={p:[0,5],radius:3,until:.3}
  run(g,1)
  for(const x of [a,b]){
    assert.equal(x.action,'fly')
    assert(x.air>2&&x.air<10)
    assert(calls.some(c=>c[0]==='wings'&&c[4]===x))
  }
  g.flight={}
  run(g,9)
  for(const x of [a,b]){
    assert(x.air<.01)
    assert.equal(x.y,0)
    assert.equal(x.bank,0)
    assert.notEqual(x.action,'fly')
  }
  assert.equal(calls.filter(c=>c[0]==='wings').length,2)
})

test('crouching, infected height and vehicle direction affect the flight response',()=>{
  const g=meadow(),a=add(g,'roe-deer',[0,-8])
  g.crouch=true
  g.enemies=[{hp:25,p:[0,-10],floorY:6}]
  run(g,.48)
  assert.equal(a.alert,0)
  g.enemies[0].floorY=0
  run(g,.42)
  assert(a.alert>0)
  const h=meadow()
  h.driving='test';h.speed=38;h.velocity=[0,-38]
  const l=add(h,'roe-deer',[-.7,-43],99),r=add(h,'roe-deer',[.7,-43],101)
  for(const x of [l,r])x.yaw=0
  run(h,.96)
  assert(l.p[0]<-2.6&&r.p[0]>2.6)
  assert.equal(l.action,'trot')
  assert.equal(r.action,'trot')
})

test('long mixed-herd run keeps bounds, positions, gait and joint sample times finite',()=>{
  const g=meadow()
  g.p=[-10,2]
  for(const [i,kind] of speciesOrder.entries()){
    const a=add(g,kind,[(i%4)*9-16,(i%3)*9-12],i+1)
    if(kind==='bat')a.air=a.y=5
  }
  g.wildlife.refresh=71
  for(let i=0;i<65;i++){
    g.p=[Math.sin(i)*48,Math.cos(i)*48]
    run(g,1,30)
    for(const a of g.wildlife.animals){
      assert([...a.p,a.y,a.phase,a.previous,a.blend,a.air,a.bank,a.pitch,a.yaw].every(Number.isFinite))
      assert(g.space.get(a.p))
      assert(a.air>=0&&a.air<=9.2)
    }
  }
})

test('the lens respects walls and range, records one reward per species and preserves photo credit',()=>{
  const g=meadow(),a=add(g,'roe-deer',[0,-14])
  g.glasses=4;g.camYaw=0;g.pitch=.07;g.mood=42
  const seen=throughGlasses(g)
  assert.equal(seen?.a,a)
  assert(!inLens(g,g.p,1.6,[0,0,1],18))
  assert(!inLens(g,[0,185],1.6,[0,0,-1],18))
  const wall=world({},flat(0,0,[{a:[-6,-6],b:[6,-6],r:.2,y:0,h:3}]))
  wall.wildlife.animals.push(a)
  assert(!inLens(wall,[0,0],1.4,[0,0,-1],18))
  noteAnimal(g,seen,true);noteAnimal(g,seen)
  assert.equal(g.mood,49)
  assert(g.sightings[a.kind].photo)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const restored=world({mode:'explore',saved})
  assert.deepEqual(animalPin(restored,a.kind),[0,-14])
  const pin=animalPin(restored,a.kind);pin[0]=58
  assert.deepEqual(animalPin(restored,a.kind),[0,-14])
  assert.deepEqual(restoreSightings({moose:{p:[Infinity,1]},bat:{day:-1},unknown:{}}),{})
})

test('farm rewards are atomic, need food, and survive save and load once per animal each day',()=>{
  for(const [kind,key,n] of [['dairy-cow','milk',1],['pig','mushroom',2],['sheep','thread',2]]){
    const g=meadow(),a=add(g,kind,[0,-2])
    g.bag={}
    assert.equal(offer(g,a),null)
    g.bag.greens=2
    if(kind==='dairy-cow')assert.equal(offer(g,a),null)
    g.bag.empty=1
    assert.equal(offer(g,a).feedTarget,a)
    a.alert=1;finishCare(g,a)
    assert.equal(g.bag.greens,2)
    a.alert=0;finishCare(g,a);finishCare(g,a)
    assert.equal(g.bag[key],n)
    assert.equal(g.bag.greens,1)
    assert.equal(g.sightings[kind].activity,'Fed by hand')
    const h=world({mode:'explore',saved:JSON.parse(JSON.stringify(g.snapshot()))})
    assert(h.livestock.ids[a.id])
    assert.equal(offer(h,a),null)
    h.clock+=1440
    assert.deepEqual(careHistory(h,h.livestock).ids,{})
    assert.deepEqual(careHistory(g,{day:g.day,ids:{broken:true,73:true}}).ids,{'73':true})
  }
})

test('a crouched approach can complete the in-world reach action, including the bottle exchange',()=>{
  const g=meadow(),a=add(g,'dairy-cow',[0,-2.36])
  g.crouch=true;g.bag={empty:1,carrot:1};a.timer=9
  advance(g,.27)
  assert.equal(g.prompt?.action,'feed')
  g.interact()
  assert(g.interaction)
  advance(g,1.7)
  assert.equal(g.bag.milk,1)
  assert(!g.bag.carrot&&!g.bag.empty)
  assert(g.livestock.ids[a.id])
})

test('a second reach waters a pasture once, with a reusable bottle and a single bonus for a returning herd',()=>{
  const g=meadow(),a=add(g,'dairy-cow',[0,-2.36])
  g.crouch=true;g.equip={};g.bag={empty:1,carrot:1,water:2};a.timer=9
  advance(g,.27)
  g.interact()
  advance(g,1.7)
  assert.match(g.prompt.label,/Water pasture/)
  g.interact()
  advance(g,1.7)
  assert.deepEqual(g.bag,{milk:1,water:1,empty:1})
  assert.equal(offer(g,a),null)
  assert.equal(g.livestock.pastures['0:0'],g.day)
  const saved=structuredClone(g.snapshot())
  const h=world({mode:'explore',saved:validateSurvivor(saved)})
  h.clock+=1440
  h.bag={greens:3,empty:4}
  const cow=add(h,'dairy-cow',[0,-2],91),other=add(h,'dairy-cow',[0,-2],92)
  finishCare(h,cow)
  assert.deepEqual(h.bag,{greens:2,empty:2,milk:2})
  finishCare(h,other)
  assert.deepEqual(h.bag,{greens:1,empty:1,milk:3})
  assert.deepEqual(h.livestock.pastures,{})
  for(const pastures of [{'0:0':-1},{bad:1},{'2:-4':'1'}]){
    saved.livestock.pastures=pastures
    assert.throws(()=>validateSurvivor(saved),/pasture care/)
  }
})

test('pasture care survives two dawns and is never spent on a different field or an interrupted action',()=>{
  for(const gap of [2,3]){
    const g=meadow(),sheep=add(g,'sheep',[0,-2])
    g.bag={apple:5,water:2}
    finishCare(g,sheep)
    const planned=offer(g,sheep).care
    sheep.alert=1
    finishCare(g,sheep,planned)
    assert.equal(g.bag.water,2)
    sheep.alert=0
    finishCare(g,sheep,planned)
    assert.equal(g.bag.water,1)
    g.clock+=gap*1440
    const other=add(g,'pig',[0,-2],27)
    other.sector='-1:0'
    finishCare(g,other)
    assert.equal(g.bag.mushroom,2)
    const cow=add(g,'dairy-cow',[0,-2],24)
    finishCare(g,cow)
    assert.equal(g.bag.milk,1,'one bottle still gives the standard reward')
    const pig=add(g,'pig',[0,-2],25)
    finishCare(g,pig)
    assert.equal(g.bag.mushroom,gap===2?5:4)
    assert.deepEqual(g.livestock.pastures,{})
  }
})
