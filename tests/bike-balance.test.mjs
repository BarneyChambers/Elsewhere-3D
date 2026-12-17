import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance,input,aimAt} from './fixture.mjs'
import {buildOrder,orderCode,orderVehicle} from '../src/coach/catalogue.js'
import {assemble} from '../src/coach/assembly.js'
import {joint} from '../src/coach/mesh.js'
import {coachPlan,footprint} from '../src/coach/plan.js'
import {cycles} from '../src/cycles/catalogue.js'
import {restAngle,tipPose} from '../src/cycles/balance.js'
import {letGo,fallStep} from '../src/cycles/parking.js'
import {mountBike} from '../src/cycles/mount.js'
import {exchange} from '../src/car-pair.js'
import {liftSequence} from '../tools/motor-pool/lift.js'
import {settleBike} from '../src/cycles/contact.js'
import {spawnCar} from '../src/exploration-cars.js'
import {tickBoard} from '../src/boarding.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {dist,normal,add,dot,sub} from '../src/geo.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {action,menuAction,packAction} from '../src/server-actions.js'
import {dress,equip} from '../src/wardrobe/wardrobe.js'
import {appearanceCode,visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {pose,PeerMotion} from '../src/coop-session.js'
import {PeerView} from '../src/peer-view.js'

const wire=value=>JSON.parse(JSON.stringify(value))
function bike(key,stance='side',seed='Light rain'){
  const g=world({mode:'explore'}),order=buildOrder(seed,key)
  const {v,error}=spawnCar(g,order.variant,order.scheme,orderCode(order),stance)
  assert(!error,error)
  g.updateContext()
  assert.equal(g.prompt?.item,v)
  return {g,v,p:coachPlan(v)}
}
function mount(g,v){
  g.interact()
  assert(g.board?.bike)
  tickBoard(g,input,7)
  assert.equal(g.driving,v.id)
  assert.equal(g.board,null)
}

test('parked bikes have a reproducible mix of supports and change the occupied side of the road',()=>{
  const count=[0,0,0]
  for(let i=0;i<64;i++){
    const make=()=>bike(i%2?'citybike':'superbike','mixed','stand-'+i)
    const {g,v,p}=make()
    assert.equal(make().v.tip,v.tip)
    count[1+Math.sign(v.tip||0)]++
    const deck=g.space.decks.get(v.id)
    assert.equal(deck.d,footprint(v).d)
    if(v.tip){
      const point=add(v.p,normal(v.u),Math.sign(v.tip)*.864)
      assert.ok(g.space.solid(point,v.y,.07))
      assert(!g.space.solid(add(v.p,normal(v.u),-Math.sign(v.tip)*.864),v.y,.07))
      assert(deck.h<p.top)
    }
  }
  assert(count.every(n=>n>=6),count.join(','))
  for(const key of ['sidecar','outfit']){
    const {g,v}=bike(key)
    assert(!v.tip)
    mount(g,v)
    g.interact()
    advance(g,2.3)
    assert(!v.tip&&!v.fall)
  }
})

test('both sides of every solo frame rest on actual geometry and input waits for a complete lift',()=>{
  for(const {key} of cycles){
    const {g,p,v}=bike(key)
    if(p.sidecar)continue
    const {solid,glass}=assemble(p,0)
    const {position:vertices,jointData:links}=solid.attributes
    for(const side of [-1,1]){
      const angle=restAngle(p,side)
      assert(Math.abs(angle)>1&&Math.abs(angle)<1.57)
      const {height,pitch}=tipPose(p,angle)
      let low=Infinity
      for(let i=0;i<vertices.count;i++){
        if(links.getW(i)===joint.stand)continue
        const r=vertices.getY(i)*Math.cos(angle)-vertices.getZ(i)*Math.sin(angle)
        low=Math.min(low,height+vertices.getX(i)*Math.sin(pitch)+r*Math.cos(pitch))
      }
      assert(Math.abs(low)<.047,key+' '+side+' '+low)
    }
    solid.dispose();glass?.dispose()
    const start=v.p.slice(),down=v.tip
    assert.match(g.prompt.label,/Pick up/)
    g.interact()
    assert(!g.driving&&g.board?.pickup)
    const b=g.board,k=b.pickup
    tickBoard(g,input,b.travel+k.bend)
    assert.equal(b.grasp,1)
    assert.equal(b.seated,0)
    assert(Math.abs(v.tip-down)<.001)
    advance(g,k.lift*.51,{w:true,run:true})
    assert(b.rise>0&&b.rise<1&&!g.driving)
    assert(Math.abs(v.tip)<Math.abs(down))
    assert.deepEqual(v.p,start)
    assert.equal(v.v,0)
    assert.equal(g.space.decks.get(v.id).offset,footprint(v).offset)
    tickBoard(g,input,k.lift*.52+k.time-k.lift-k.bend+.4)
    assert.equal(v.tip,0)
    assert(b.seated>0&&b.seated<1&&!g.driving)
    assert.equal(g.space.decks.get(v.id).d,2*p.w)
    tickBoard(g,input,.7)
    assert.equal(g.driving,v.id)
    assert.equal(v.tip,undefined)
    assert(!g.board)
    advance(g,.5,{w:true})
    assert(dist(v.p,start)>.08)
  }
})

test('ordinary dismount releases the frame away from the player, Shift E parks it upright',()=>{
  for(const key of ['mountain','superbike','chopper','scooter']){
    const {g,p,v}=bike(key,'stand')
    const sounds=[]
    g.sound=name=>sounds.push(name)
    mount(g,v)
    g.interact()
    assert(!g.driving&&v.fall?.delay)
    const spot=g.p.slice()
    advance(g,.49)
    assert(!v.tip)
    advance(g,.61)
    assert(v.tip&&v.fall)
    assert(Math.abs(v.tip)<1)
    assert(!g.canReachCar(v))
    advance(g,1.42)
    assert.equal(v.tip,restAngle(p,1))
    assert(!g.fallingBikes.size&&!v.fall)
    assert(!g.space.solid(spot,g.y))
    g.updateContext()
    assert.equal(g.prompt?.item,v)
    assert.equal(sounds.filter(s=>s=== (p.pedal?'cycleDrop':'bikeDrop')).length,1)
    aimAt(g,v.p,.52)
    mount(g,v)
    g.ready=true
    action(g,{cmd:'key',k:'KeyE',shift:true})
    advance(g,3.1)
    assert(!g.driving&&!v.tip&&!v.fall)
  }
})

test('letting go mid-lift leaves the fallen bike available for a second attempt at the bars',()=>{
  for(const key of ['superbike','chopper','cargo','mountain','citybike']){
    for(const side of [-1,1]){
      const {g,v,p}=bike(key,'stand','2')
      v.tip=restAngle(p,side)
      settleBike(g.space,v,p)
      g.reindex()
      g.interact()
      const b=g.board,k=b.pickup
      tickBoard(g,input,b.travel+k.bend+.43*k.lift)
      g.interact()
      assert(!g.board&&!g.driving&&v.fall)
      advance(g,2.3)
      assert(!v.fall)
      g.updateContext()
      assert.equal(g.prompt?.item?.id,v.id,key+' '+side)
      g.interact()
      assert(g.board?.pickup)
      tickBoard(g,input,7)
      assert.equal(g.driving,v.id)
    }
  }
})

test('letting go during the leg swing also releases an upright bike without seating a rider',()=>{
  for(const key of ['superbike','citybike']){
    const {g,v}=bike(key)
    g.interact()
    const b=g.board
    tickBoard(g,input,b.travel+b.pickup.time+.51*b.duration)
    assert.equal(v.tip,0)
    assert(!g.driving&&b.seated>0)
    g.interact()
    assert(!g.driving&&!g.board&&v.fall)
    advance(g,2.15)
    assert(v.tip&&!v.fall)
    assert(!g.space.solid(g.p,g.y))
    g.updateContext()
    assert.equal(g.prompt?.item?.id,v.id)
  }
})

test('a wall stops the drop and a steep verge cannot pull a frame through the road',()=>{
  const {g,v,p}=bike('naked','stand')
  const a=g.space
  g.p=[0,1]
  const clear=a.solid.bind(a)
  a.solid=q=>Math.abs(q[0])>.6
  letGo(g,v)
  assert(!v.fall)
  a.solid=q=>q[0]>.6
  letGo(g,v,0,2)
  assert.equal(v.fall.side,-1)
  a.solid=clear
  advance(g,1.82)
  assert(v.tip<0)
  a.height=q=>q[0]*.15
  const angle=v.tip
  settleBike(a,v,p)
  assert(Math.abs(v.bank-angle+Math.atan(.15))<.001)
  assert(Number.isFinite(v.ride))
})

test('the far side of a fallen frame can be reached around either wheel, never through a wall',()=>{
  for(const key of ['superbike','citybike']){
    const {g,v,p}=bike(key)
    g.p=add(add(v.p,v.u,-.54),normal(v.u),-Math.sign(v.tip)*.786)
    const x=q=>dot(sub(q,v.p),v.u)
    assert(mountBike(g,v).steps.some(s=>x(s.b)<-p.F))
    g.space.solid=q=>x(q)<-p.F
    const front=mountBike(g,v)
    assert(front.steps.some(s=>x(s.b)>p.F))
    assert(front.steps.every(s=>x(s.b)>=-p.F))
    g.space.solid=q=>Math.abs(x(q))>p.F
    assert.equal(mountBike(g,v),null)
    g.drive(v)
    assert(!g.board&&!g.driving&&v.tip)
  }
})

test('a narrow parking space can be left before turning to the handlebars',()=>{
  for(const key of ['citybike','superbike']){
    const {g,v,p}=bike(key)
    const x=q=>dot(sub(q,v.p),v.u)
    const z=q=>dot(sub(q,v.p),normal(v.u))
    // Two vehicles end just before the rear wheel of the fallen bike.
    g.space.solid=q=>x(q)<-p.F-.626&&Math.abs(z(q))>.381
    const b=mountBike(g,v)
    assert(b?.pickup)
    assert(b.steps.length>=3)
    assert(Math.abs(z(b.steps[0].b))<.381)
    assert(x(b.steps[0].b)<-p.F)
    mount(g,v)
  }
})

test('contact knocks over an unattended machine once without waking it as a rolling car',()=>{
  for(const key of ['bmx','superbike','sidecar']){
    const {g,v,p}=bike(key,'stand')
    const hit=speed=>exchange(g,{}, {inertia:1.6},{other:v,arm:0,lever:0,side:1,forward:0},speed,0)
    hit(.2)
    assert(!v.fall)
    hit(3.6)
    if(p.sidecar){assert(!v.fall);continue}
    assert.equal(v.fall.side,-1)
    const velocity=v.fall.speed
    hit(4.2)
    assert.equal(v.fall.speed,velocity)
    advance(g,2)
    assert(!v.fall&&!v.rolling&&!g.rolling.size)
    assert.equal(v.tip,restAngle(p,-1))
  }
})

test('the studio can scrub either way through the game physics and hands-off transition',()=>{
  const time=[]
  for(const key of ['roadcycle','roadking','outfit']){
    const {p}=bike(key)
    if(p.sidecar){assert(!liftSequence(p));continue}
    for(const side of [-1,1]){
      const seq=liftSequence(p,side)
      const rest=seq.sample(seq.drop+.26)
      assert.equal(rest.tip,restAngle(p,side))
      assert.equal(rest.phase,'At rest')
      const k=rest.board.pickup
      time.push(k.lift)
      const t=seq.start+k.bend+k.lift/2
      const lift=seq.sample(t)
      assert(Math.abs(lift.tip-rest.tip/2)<1e-6)
      assert.equal(lift.board.grasp,1)
      assert(!lift.board.seated&&!lift.roll)
      const mount=seq.sample(seq.end-.269)
      assert.equal(mount.tip,0*side)
      assert(mount.board.seated>0&&mount.board.seated<1)
      assert(seq.sample(seq.total).roll)
      assert.deepEqual(seq.sample(t),lift)
      assert(!seq.sample(0).tip)
    }
  }
  assert(time[2]>time[0]+.29)
})

test('fall rate, first impact, bounce and final rest agree at different refresh rates',()=>{
  for(const key of ['folding','cargo','chopper','electric']){
    const {p}=bike(key)
    const results=[30,60,144].map(rate=>{
      const v={fall:{speed:.3,delay:.117,side:-1},crank:.64}
      const impacts=[]
      let angle
      for(let i=0;i<2*rate&&v.fall;i++){
        fallStep(v,p,1/rate,speed=>impacts.push(speed))
        if(i+1===rate*.5)angle=v.tip
      }
      assert.equal(impacts.length,1)
      assert(!v.fall)
      return [angle,impacts[0],v.tip]
    })
    for(let k=0;k<3;k++){
      const values=results.map(row=>row[k])
      assert(Math.max(...values)-Math.min(...values)<.075)
    }
  }
})

test('falling saves retain momentum and interrupted lifts never save a phantom driver',()=>{
  const {g,v}=bike('cargo','stand')
  mount(g,v)
  g.interact()
  advance(g,1.32)
  const saved=validateSurvivor(wire(g.snapshot()))
  assert(saved.vehicles[v.id].fall.speed>0)
  const copy=world({saved:wire(saved)})
  copy.readyAtSpawn(true)
  const b=copy.vehicles[v.id]
  advance(copy,1.4)
  assert(b.tip&&!b.fall)
  const down=b.tip
  aimAt(copy,b.p,.36)
  copy.interact()
  const lift=copy.board
  advance(copy,lift.travel+lift.pickup.bend+.31)
  assert(Math.abs(b.tip)<Math.abs(down))
  const mid=validateSurvivor(wire(copy.snapshot()))
  assert.equal(mid.vehicles[v.id].tip,down)
  assert(!mid.driving)
  assert.deepEqual(mid.p,lift.p)
  assert.notEqual(b.tip,down)
  copy.interact()
  assert(!copy.board&&b.fall)
  advance(copy,1.4)
  assert.equal(b.tip,down)
  assert(!copy.driving)
  const bad=wire(saved)
  bad.vehicles[v.id].fall.side=0
  assert.throws(()=>validateSurvivor(bad),/bike fall/)
  mid.vehicles[v.id].tip=4
  assert.throws(()=>validateSurvivor(mid),/bike position/)
})

test('appearance, equipment and the bike survive a lift, checkpoint and multiplayer update together',()=>{
  const {g,v}=bike('citybike'),client=world({mode:'explore'})
  g.readyAtSpawn()
  const state=equip(dress(1,31),'stetson')
  assert(action(g,{cmd:'wardrobe',appearance:appearanceCode(state)}))
  assert(action(g,packAction('selectGun','fw045')))
  assert(action(g,{cmd:'optic',k:'fw045',optic:'scope'}))
  const walking=pose(g,false)
  assert(walking.appearance)
  assert.equal(walking.kit[5],'scope')
  g.interact()
  assert(g.board.pickup)
  tickBoard(g,input,g.board.travel+g.board.pickup.bend+.15)
  const peer=new PeerMotion()
  peer.add(wire({...pose(g,false,true),seq:1}),0)
  const lifting=peer.sample(112)
  assert(!lifting.kit&&lifting.car.board.pickup)
  assert.deepEqual(lifting.wardrobe,visibleWardrobe(g))
  applyFrame(client,wire(makeFrame(g)))
  assert.deepEqual(client.wardrobe,g.wardrobe)
  assert.deepEqual(client.gunOptics,g.gunOptics)
  assert.equal(client.loan,'fw045')
  tickBoard(g,input,7)
  assert.equal(g.driving,v.id)
  const saved=validateSurvivor(wire(g.snapshot()))
  const restored=world({saved})
  restored.readyAtSpawn(true)
  assert.deepEqual(restored.wardrobe,state)
  assert.deepEqual(restored.gunOptics,{fw045:'scope'})
  assert.equal(restored.loan,'fw045')
  assert.equal(restored.driving,v.id)
  assert.equal(coachPlan(restored.vehicles[v.id]).key,'citybike')
  assert(!pose(restored,false).kit)
  restored.interact()
  tickBoard(restored,input,7)
  const kit=pose(restored,false).kit
  assert.equal(kit[0],walking.kit[0])
  assert.equal(kit[5],walking.kit[5])
})

test('a peer sees a continuous lift, with a separate player position and a stationary bike',()=>{
  const g=world({mode:'explore'}),client=world({mode:'explore'})
  const order=buildOrder('rain','superbike')
  g.readyAtSpawn()
  const request=menuAction('motors','spawn',{catalog:true,preview:orderVehicle(order),model:order.variant,code:orderCode(order),stance:'side'})
  assert(!action(g,{...request,stance:'bogus'}))
  assert(action(g,request))
  const v=g.vehicles[g.arrival.id]
  g.interact()
  const b=g.board,k=b.pickup
  const peer=new PeerMotion(),view=new PeerView()
  const src={},target={}
  tickBoard(g,input,b.travel+k.bend+.31)
  const t=b.elapsed
  for(let i=0;i<2;i++){
    if(i)tickBoard(g,input,.1)
    const frame=wire(makeFrame(g,src))
    applyFrame(client,frame,target)
    peer.add(wire({...pose(g,false,true),seq:i+1}),100*i)
    assert.equal(client.space.decks.get(v.id).offset,g.space.decks.get(v.id).offset)
  }
  const sample=peer.sample(155),remote=view.vehicle(sample)
  assert(Math.abs(sample.car.board.elapsed-t-.05)<1e-6)
  assert.deepEqual(remote.p,v.p)
  assert(dist(remote.p,sample.p)>.54)
  assert.equal(coachPlan(remote).key,order.key)
  assert(Math.abs(remote.bank)>0)
  assert(!pose(g,false).car)
})
