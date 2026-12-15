import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DataUtils} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {world,advance,flat} from './fixture.mjs'
import {add,facing,normal} from '../src/geo.js'
import {animalBody} from '../src/cattle.js'
import {makeCaravan} from '../src/caravan.js'
import {animalFalls} from '../src/cattle-pose.js'
import {encounters,makeAnimal,species} from '../src/habitats.js'
import {VehicleHull} from '../src/vehicle-contact.js'
import {sweepAnimal} from '../src/wildlife-contact.js'
import {pose,readAnimal} from '../src/wildlife-view.js'
import {vicinity,takeNearby} from '../src/vicinity.js'

function car(g,speed=19,yaw=0,p=[0,0]){
  const v={id:'ride',type:'car',model:0,yaw,u:facing(yaw),p,y:0,v:speed,hp:100,fuel:95}
  g.vehicles[v.id]=v;g.driving=v.id;g.camYaw=g.yaw=yaw;g.y=0
  g.p=p.slice();g.speed=Math.abs(speed);g.reindex()
  return v
}
function road(kind,{speed=19,yaw=0,side=0,offset=4,y=0,tile=flat()}={}){
  const g=world({mode:'explore'},tile),v=car(g,speed,yaw)
  const p=add(add(g.p,v.u,offset*(Math.sign(speed)||1)),normal(v.u),side)
  const a=makeAnimal(kind,p,y,42)
  Object.assign(a,{size:1,yaw,sense:5,timer:5,air:y})
  g.wildlife.animals.push(a);g.wildlife.refresh=60
  const sounds=[]
  g.sound=name=>sounds.push(name)
  return {g,v,a,sounds}
}

test('either bumper can cross an animal between frames and a sideways muzzle extends the footprint',()=>{
  for(const speed of [23,-14]){
    const {v,a}=road('roe-deer',{speed,yaw:.873})
    const start=new VehicleHull(v,null,.016)
    v.p=add(v.p,v.u,8*Math.sign(speed))
    const hull=new VehicleHull(v,start,8/Math.abs(speed))
    const hit=sweepAnimal(hull,a)
    assert(hit.t>0&&hit.t<1&&hit.speed>13)
    a.y=3
    assert.equal(sweepAnimal(hull,a),undefined)
    a.y=0
    a.p=add(a.p,normal(v.u),hull.width+.58)
    assert.equal(sweepAnimal(hull,a),undefined)
    a.yaw-=Math.PI/2
    assert(sweepAnimal(hull,a))
    a.p=add(a.p,normal(v.u),.2)
    assert.equal(sweepAnimal(hull,a),undefined)
    assert(sweepAnimal(hull,a,add(a.p,normal(v.u),-2)))
  }
})

test('all ten species react once on empty roads, with finite fall poses and a mass-dependent cost',()=>{
  const hp={},speed={}
  for(const kind of Object.keys(species)){
    const {g,v,a,sounds}=road(kind)
    advance(g,.3)
    assert.equal(g.enemies.length,0)
    assert(a.down,kind)
    assert.equal(g.livestock.hurt[42],animalBody[kind].health)
    assert.equal(sounds.filter(s=>s==='runover').length,1)
    assert.equal(g.drops.length,animalBody[kind].steak?1:0)
    assert(v.hp<100)
    hp[kind]=v.hp;speed[kind]=v.v
    const bytes=readFileSync('assets/wildlife/'+kind+'.bin')
    const model=readAnimal(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
    animalFalls(model,kind)
    const {poses,clips}=model,buffer=poses.image.data
    animalFalls(model,kind)
    assert.equal(poses.image.data,buffer)
    assert(buffer.every(x=>Number.isFinite(DataUtils.fromHalfFloat(x))))
    for(const action of ['fallLeft','fallRight']){
      assert(clips[action].once)
      const at=phase=>pose({...a,action,phase},clips,[0,0]).elements.slice()
      assert(at(.13).every(Number.isFinite))
      assert.deepEqual(at(2),at(10))
      assert.equal(at(2)[14],a.p[1])
    }
  }
  assert(hp.moose<hp['roe-deer']&&hp['roe-deer']<hp['mountain-hare'])
  assert(speed.moose<speed['roe-deer'])
})

test('retreat, stationary overlap, narrow pass, high flight and a solid barrier are misses',()=>{
  for(const opts of [{offset:-2.36},{speed:0,offset:2.37},{side:1.09},{y:3.8},
    {offset:2.64,tile:flat(0,0,[{a:[-6,-2.46],b:[6,-2.46],y:0,r:.04,h:3}])}]){
    const {g,v,a,sounds}=road(opts.y?'hooded-crow':'roe-deer',opts)
    advance(g,.36)
    assert(!a.down&&!g.livestock.hurt[a.id]&&!sounds.includes('runover'),JSON.stringify(opts))
    if(!opts.tile)assert.equal(v.hp,100)
  }
})

test('slow pressure moves a moose clear, a faster reverse alerts its herd without repeating damage',()=>{
  const nudge=road('moose',{offset:3.32,speed:1.4})
  advance(nudge.g,.26)
  assert(nudge.a.p[1]<-3.4&&nudge.a.alert)
  assert.equal(nudge.v.hp,100)
  assert(!nudge.g.livestock.hurt[nudge.a.id])
  const {g,a,sounds}=road('moose',{offset:4.1,speed:-9.5})
  const other=makeAnimal('moose',[6,5],0,43,a.group)
  other.sense=4;g.wildlife.animals.push(other)
  advance(g,.75)
  assert(!a.down&&a.alert&&other.alert)
  assert(g.livestock.hurt[a.id]>0&&!g.livestock.hurt[other.id])
  assert.equal(sounds.filter(s=>s==='runover').length,1)
  const h=world({mode:'explore',saved:JSON.parse(JSON.stringify(g.snapshot()))})
  assert.equal(h.livestock.hurt[a.id],g.livestock.hurt[a.id])
})

test('actual exploration driving at multiple step rates hits in reverse and forward',()=>{
  for(const speed of [16,-13])for(const rate of [30,60,120]){
    const {g,v,a}=road('pig',{speed,yaw:1.246})
    advance(g,.38,{},rate)
    assert(a.down&&v.hp<100)
    assert.equal(g.drops.filter(d=>d.kind==='carcass').length,1)
    assert.equal(g.stats.kills,0)
  }
})

test('a trailer and a rolling secondary car use their own footprints and affect the correct vehicle',()=>{
  const trailer=road('pig',{speed:-13,offset:8.41})
  const t=makeCaravan(trailer.v,'tow')
  t.v=-13;trailer.v.tow=t.id;trailer.g.caravans[t.id]=t
  trailer.g.wildlife.update(trailer.g,.03)
  assert(trailer.a.down&&trailer.v.hp<100)
  const {g,v,a}=road('pig',{speed:0,offset:12})
  const other={...v,id:'other',p:[0,-9.2],v:17,rolling:true}
  g.vehicles.other=other;g.rolling.set(other.id,other)
  g.wildlife.update(g,.03)
  assert(a.down&&other.hp<100)
  assert.equal(v.hp,100)
})

test('a full distant herd shares one hull per update and skips expensive world casts',t=>{
  const {g}=road('roe-deer',{offset:37})
  for(let i=0;i<31;i++){
    const a=makeAnimal('roe-deer',[17+i,19],0,80+i)
    a.sense=a.timer=3
    g.wildlife.animals.push(a)
  }
  const hull=t.mock.method(g.horde.contacts,'begin'),cast=t.mock.method(g.space,'cast')
  g.wildlife.update(g,1/60)
  assert.equal(hull.mock.callCount(),1)
  assert.equal(cast.mock.callCount(),0)
})

test('a streamed deer and its perishable loot survive a world save and cannot refill that day',async()=>{
  const d={...flat(),seed:1,env:{biome:'forest',temperature:.66},lights:[],roads:[]}
  while(!encounters(d,1,false).some(p=>p.kind==='roe-deer')&&d.seed<200)d.seed++
  const g=world({mode:'explore'},d)
  g.clock=720;g.wildlife.stream(g)
  const a=g.wildlife.animals.find(z=>z.kind==='roe-deer')
  assert(a)
  a.sense=1
  car(g,16,0,add(a.p,[0,4]))
  advance(g,.22)
  assert(a.down)
  const bytes=await saveWorld(new World(g.seed),{camera:{x:g.p[0],y:g.p[1],z:16},progress:g.snapshot()})
  const saved=(await readWorldSave(bytes)).progress
  const h=world({mode:'explore',saved},d)
  h.wildlife.stream(h)
  const after=h.wildlife.animals.filter(z=>z.id===a.id)
  assert.equal(after.length,1)
  assert(after[0].down&&after[0].kind==='roe-deer')
  assert.deepEqual(after[0].p,a.p)
  h.driving=null;h.p=add(a.p,[1,0]);h.bag={}
  const {f,bag}=vicinity(h).find(s=>s.f.animal?.id===a.id)
  assert.deepEqual(bag,{steak:1})
  assert(h.storedExpiry[f.id].steak>h.clock)
  assert.equal(takeNearby(h,f.id,'steak',1),1)
  assert.equal(takeNearby(h,f.id,'steak',1),0)
  h.wildlife.reset();h.wildlife.stream(h)
  assert(!h.wildlife.animals.some(z=>z.id===a.id))
})
