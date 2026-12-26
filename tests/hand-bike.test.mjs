import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world,advance,aimAt,input} from './fixture.mjs'
import {add,normal,dist,lerp} from '../src/geo.js'
import {KeyBindings} from '../src/key-bindings.js'
import {commandEvent} from '../src/input-keys.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {spawnCar} from '../src/exploration-cars.js'
import {buildOrder,orderCode} from '../src/coach/catalogue.js'
import {coachPlan,footprint} from '../src/coach/plan.js'
import {handling} from '../src/tuning.js'
import {crashes} from '../src/crash/record.js'
import {tickBoard} from '../src/boarding.js'
import {liftContacts} from '../src/cycles/lifting.js'
import {gripPoint} from '../src/cycles/rig.js'
import {carRotation} from '../src/driver.js'
import {outfits,Survivor} from '../src/survivor.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {validateFrame} from '../src/frame-contract.js'
import {action,keyAction} from '../src/server-actions.js'
import {pose,PeerMotion} from '../src/coop-session.js'
import {SharedState} from '../src/shared-state.js'
import {rideCandidate} from '../src/passenger-motion.js'

const wire=x=>JSON.parse(JSON.stringify(x))
const drive={...input,w:true},back={...input,s:true}
function bike(key='superbike',stance='side',name='hiker'){
  const g=world({mode:'explore',outfit:name}),order=buildOrder('Light rain',key)
  const {v,error}=spawnCar(g,order.variant,order.scheme,orderCode(order),stance)
  assert(!error,error)
  g.ready=true
  g.updateContext()
  return {g,v,p:coachPlan(v)}
}
function hold(g,v){
  g.interact(true)
  const b=g.board
  assert(b?.hand,g.messages.at(-1)?.text)
  tickBoard(g,input,b.travel+b.pickup.time+.001)
  assert(g.board===b&&b.rise===1&&!g.driving&&!v.tip)
  assert(!g.space.solid(g.p,g.y))
  return b
}
const reload=g=>{
  const saved=validateSurvivor(wire(g.snapshot()))
  const other=world({mode:'explore',saved})
  other.readyAtSpawn(true)
  assert(!other.board&&!other.driving)
  return other
}
function wall(g,a,b=a){
  const d=g.space.get(a),s={a,b,r:.038,y:0,h:2}
  d.solids.push(s)
  g.space.index(d,[s])
}

test('the remapped ride action takes hold of a disabled machine, leaving plain use and luggage intact',()=>{
  const controls=new KeyBindings()
  assert(controls.assign('ride',0,'Numpad8').ok)
  const e=commandEvent({},controls.resolve('foot',{code:'Numpad8'}))
  assert(e.shiftKey&&e.code==='KeyE')
  for(const [key,stance,hp] of [['superbike','side',0],['citybike','side',0],['electric','stand',88],['sidecar','stand',33]]){
    const {g,v}=bike(key,stance)
    v.hp=hp;v.fuel=0
    g.cache['boot/'+v.id]={wire:1}
    const seen=[]
    g.onPanel=(id,item)=>seen.push([id,item.vehicle])
    g.updateContext()
    g.interact()
    assert.deepEqual(seen,[['loot',v.id]])
    const request=keyAction(e.code,e.shiftKey,choiceIntent(g))
    assert(action(g,request)&&g.board?.hand)
    assert.equal(action(g,request),false)
    const origin=v.p
    advance(g,5,{w:true})
    assert(g.board?.hand&&dist(v.p,origin)>.43)
    assert(action(g,keyAction('KeyE',false,choiceIntent(g))))
    assert(!g.driving&&!g.board&&!v.tip&&!v.fall&&!v.rolling)
    assert.equal(v.hp,hp);assert.equal(v.fuel,0)
    assert.deepEqual(g.cache['boot/'+v.id],{wire:1})
    assert(!v.tripTime&&!v.metres&&!v.roadKeeper&&!v.v)
  }
})

test('heave and rolling effort follow load and slope, with repeatable steering and reversing',()=>{
  function trip(key,hz,slope=0,loaded=false){
    const {g,v}=bike(key)
    if(loaded)g.cache['boot/'+v.id]={water:10}
    const origin=v.p
    g.space.height=g.space.ground=q=>(origin[1]-q[1])*slope
    const b=hold(g,v)
    const cost=100-g.stamina
    advance(g,1.5,{w:true},hz)
    const metres=dist(origin,v.p),perMetre=(100-g.stamina-cost)/metres
    advance(g,.5,{w:true,d:true},hz)
    assert(v.wheelAngle>0&&v.yaw>0)
    const forward=v.travel
    advance(g,.4,{},hz)
    advance(g,1.2,{s:true,a:true},hz)
    assert(v.travel<forward&&v.wheelAngle<0&&b.hand.speed<0)
    if(key==='citybike')assert(v.crank<0)
    return {cost,perMetre,metres,p:v.p,yaw:v.yaw,stamina:g.stamina}
  }
  const pedal=trip('citybike',60),sport=trip('superbike',60),heavy=trip('chopper',60)
  assert(pedal.metres>sport.metres&&sport.metres>heavy.metres)
  assert(pedal.cost<sport.cost&&sport.cost<heavy.cost)
  const hill=trip('superbike',60,.095),loaded=trip('superbike',60,0,true)
  assert(hill.metres<sport.metres&&hill.perMetre>sport.perMetre)
  assert(loaded.cost>sport.cost&&loaded.metres<sport.metres)
  for(const hz of [30,120])for(const [k,ref] of [['citybike',pedal],['superbike',sport],['chopper',heavy]]){
    const t=trip(k,hz)
    assert(dist(ref.p,t.p)<.02&&Math.abs(ref.yaw-t.yaw)<.01&&Math.abs(ref.stamina-t.stamina)<.09)
  }
})

test('wheel, walker and both tyre patches stop before a wall, post, ledge, unloaded ground or canal',()=>{
  for(const hazard of ['wall','person','post','water','drop','missing']){
    const {g,v,p}=bike('citybike'),b=hold(g,v)
    const start=v.p.slice(),z=start[1]-1.76
    if(hazard==='wall')wall(g,[-2,z],[2,z])
    if(hazard==='post')wall(g,[g.p[0],z])
    if(hazard==='person')g.partner={p:[0,z],y:0,health:100}
    if(hazard==='drop')g.space.height=q=>q[1]<z?-.58:0
    if(hazard==='water')g.space.water=q=>q[1]<z
    if(hazard==='missing'){
      const get=g.space.get.bind(g.space)
      g.space.get=q=>q[1]<z?null:get(q)
    }
    for(let i=0;i<120;i++)tickBoard(g,drive,1/60)
    assert(b.hand.stop&&b.hand.speed===0,hazard)
    assert(!g.space.solid(g.p,g.y))
    if(hazard==='post')assert(g.p[1]>z+.38)
    else assert(v.p[1]-p.front>=z)
    const at=v.p
    for(let i=0;i<24;i++)tickBoard(g,back,1/60)
    assert(!b.hand.stop&&v.p[1]>at[1],hazard)
  }
})

test('a steered grip stops at a side post, leaving the last clear angle to roll out',()=>{
  for(const sign of [-1,1])for(const stationary of [true,false]){
    const {g,v,p}=bike('dragbike','stand')
    g.p=add(v.p,normal(v.u),sign*1.8)
    aimAt(g,v.p,.87)
    const [x,y]=gripPoint(p,-sign,.409*sign)
    const q=add(add(v.p,v.u,x-(stationary?0:.262)),normal(v.u),-sign*(p.left+(stationary?.07:.119)))
    const d=g.space.get(q),post={a:q,b:q,y:y-.038,h:.13,r:.019}
    d.solids.push(post);g.space.index(d,[post])
    const b=hold(g,v),from=v.p
    for(let i=0;i<125;i++)tickBoard(g,{...input,s:!stationary,d:sign>0,a:sign<0},1/60)
    assert.equal(b.hand.stop,'Handlebars blocked')
    if(stationary)assert(!dist(from,v.p)&&Math.abs(v.wheelAngle)<.409)
    else assert(dist(from,v.p)>.11&&dist(from,v.p)<.18)
    for(let i=0;i<44;i++)tickBoard(g,drive,1/60)
    assert(!b.hand.stop&&!v.wheelAngle&&dist(from,v.p)>.27)
  }
})

test('a cornered frame, a steep hillside and a tired survivor cannot be forced through a lift',()=>{
  const {g,v,p}=bike()
  const side=Math.sign(v.tip)
  wall(g,[(-p.w+.04)*side,v.p[1]])
  g.interact(true)
  assert(!g.board&&v.tip)
  assert.match(g.messages.at(-1).text,/space/)
  const hill=bike('chopper','stand')
  const a=hill.g,q=hill.v
  a.p=add(q.p,normal(q.u),1.85)
  a.space.height=a.space.ground=x=>(q.p[1]-x[1])*.2
  aimAt(a,q.p,.87)
  const b=hold(a,q)
  tickBoard(a,{...drive,slow:true},.57)
  assert.match(b.hand.stop,/steep/)
  assert(!q.travel)
  const tired=bike()
  tired.g.stamina=2;tired.g.interact(true)
  assert(!tired.g.board&&tired.v.tip)
  tired.g.stamina=35;hold(tired.g,tired.v)
  tired.g.stamina=.07
  tickBoard(tired.g,drive,.46)
  assert(!tired.g.board&&!tired.v.fall&&!tired.g.stamina)
})

test('a paused heave resumes on its original side, rolling resumes parked at the new wheel contacts',()=>{
  const {g,v}=bike()
  const foot=g.p.slice(),tip=v.tip
  g.interact(true)
  const b=g.board,k=b.pickup
  tickBoard(g,input,b.travel+k.bend+k.lift*.612)
  const half=reload(g)
  assert.equal(half.vehicles[v.id].tip,tip)
  assert.deepEqual(half.p,foot)
  assert(v.tip!==tip&&g.board===b)
  tickBoard(g,input,2)
  advance(g,1.71,{w:true,d:true})
  const full=reload(g),saved=full.vehicles[v.id]
  assert.deepEqual(saved.p,v.p)
  assert.deepEqual(full.p,g.p)
  assert(!saved.tip&&!saved.wheelAngle&&v.wheelAngle>0)
  assert(!full.space.solid(full.p,full.y))
  g.interact()
  assert(!g.board&&!v.fall)
  aimAt(g,v.p,v.y+.76)
  g.interact()
  assert.equal(g.driving,v.id)
})

test('an interruption drops a partial lift but a replacement vehicle is never moved into a stale pose',()=>{
  const {g,v}=bike()
  g.interact(true)
  const b=g.board
  tickBoard(g,input,b.travel+b.pickup.bend+.25)
  tickBoard(g,{...input,jump:true},1/60)
  assert(v.fall&&!g.board)
  advance(g,2)
  assert(v.tip&&!v.fall)
  aimAt(g,v.p,.56)
  hold(g,v)
  const other=g.vehicles[v.id]={...v,p:[19,14]}
  const original=g.p.slice()
  tickBoard(g,drive,.1)
  assert(!g.board)
  assert.deepEqual(g.p,original);assert.deepEqual(other.p,[19,14])
  g.vehicles[v.id]=v
  aimAt(g,v.p,.7)
  hold(g,v)
  g.vehicles[v.id]=other
  other.wheelAngle=.1
  g.interact()
  assert(!g.board&&other.wheelAngle===.1)
})

function pair(key){
  const {g:a,v}=bike(key),b=world({mode:'explore'})
  const state=new SharedState({mode:'explore',seed:'Unit',nonce:0})
  state.bind('host',a);state.bind('guest',b)
  b.p=[0,7];b.y=0
  return {a,b,state,v}
}

test('one hand reservation survives replication, interpolates the bike and releases on disconnect',()=>{
  const {a,b,v,state}=pair('citybike')
  const client=world({mode:'explore'}),peer=new PeerMotion(),tx={},rx={}
  hold(a,v)
  assert.equal(state.driverOf(v.id),'host')
  b.p=add(v.p,normal(v.u),-1.6)
  assert(!b.canReachCar(v)&&!b.rideAlong(v.id))
  b.p=[0,7]
  const points=[]
  for(let i=0;i<2;i++){
    tickBoard(a,{...drive,d:true},.1)
    state.sync()
    const frame=wire(makeFrame(a,tx))
    assert(applyFrame(client,frame,rx)&&client.board.hand&&!client.driving)
    frame.transport.board.hand.speed=Infinity
    assert.throws(()=>validateFrame(frame,client))
    const view=wire({...pose(a,false,true),seq:i+1,role:'host'})
    assert(!rideCandidate(b,[view]))
    peer.add(view,100*i)
    points.push(v.p)
  }
  const sample=peer.sample(155)
  assert(dist(sample.car.p,lerp(...points,.5))<.001)
  assert(!pose(a,false).car)
  const snapshot=state.worldSnapshot(b,b.snapshot()).vehicles[v.id]
  assert.deepEqual(snapshot.p,v.p)
  assert(!snapshot.tip&&!snapshot.wheelAngle)
  state.unbind('host')
  assert(!state.driverOf(v.id)&&!v.fall)
})

test('a keeper, a live work site or a teammate in the approach cannot be displaced by a hand lift',()=>{
  const {a,b,v,state}=pair('chopper')
  const start=a.p.slice(),rest=v.tip
  v.roadKeeper='guest'
  a.interact(true)
  assert(!a.board&&v.roadKeeper==='guest')
  v.roadKeeper='host'
  b.roadWork={plan:{v}}
  a.interact(true)
  assert(!a.board)
  b.roadWork=null
  a.interact(true)
  const plan=a.board
  b.p=plan.goal
  for(let i=0;i<120&&a.board;i++)tickBoard(a,input,1/60)
  assert(!a.board&&!state.driverOf(v.id)&&v.tip===rest)
  assert(dist(a.p,start)<plan.distance&&dist(a.p,b.p)>.57)
  b.p=[0,7]
  aimAt(a,v.p,.65)
  hold(a,v)
  a.interact()
  assert(!a.board&&v.roadKeeper==='host')
})

test('a car can knock a hand-held bike loose just once, with one host of the resulting slide',()=>{
  for(const key of ['citybike','superbike'])for(const hz of [30,60,120]){
    const {a,b,v,state}=pair(key)
    const car=b.vehicles.car={id:'car',p:b.p.slice(),v:15,yaw:0,u:[0,-1],model:0,hp:100,fuel:80,y:0}
    state.reindex()
    hold(a,v)
    state.sync()
    const from=v.p.slice()
    b.driving=car.id
    for(let i=0;i<hz*3;i++){
      b.time+=1/hz;b.tick++
      b.motor(input,1/hz)
      state.sync()
      assert(!a.rolling.has(v.id))
    }
    assert(!a.board&&!state.driverOf(v.id)&&!v.rolling&&!v.fall&&!b.fallingBikes.size)
    assert(v.tip&&v.hp>87&&v.hp<91&&dist(from,v.p)>7)
  }
})

test('a glancing bumper strike releases the hand reservation without recording a shared replay',()=>{
  const {a,b,v,state}=pair('superbike')
  const car=b.vehicles.car={id:'car',p:b.p.slice(),v:31,yaw:0,u:[0,-1],model:0,hp:100,fuel:80,y:0}
  state.reindex()
  hold(a,v)
  const from=v.p.slice(),offset=handling(car).halfWidth+footprint(v).d/2-.133
  car.p=[v.p[0]-offset,v.p[1]+10.14]
  b.p=car.p.slice()
  state.reindex()
  state.sync()
  b.driving=car.id
  for(let i=0;i<120;i++){
    b.time+=1/60;b.tick++
    b.motor(input,1/60)
    state.sync()
  }
  assert(!a.board&&!state.driverOf(v.id)&&dist(from,v.p)>6)
  assert(!a.rolling.size&&!b.rolling.size&&v.tip)
  assert.deepEqual(crashes(b),[])
})

test('three dressed survivor rigs keep both palms on a steered bar and saddle through full-lock turns',async()=>{
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
  for(const name of Object.keys(outfits)){
    const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
    const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
    const mesh=root.getObjectByProperty('isSkinnedMesh',true)
    const actor=new Survivor({settings:{motion:true},material:()=>({defines:{}})},name,{root,mesh,animations})
    for(const key of ['citybike','chopper','minimoto','cargo','boardtrack']){
      const {g,v,p}=bike(key,'side',name),at=v.p[1]
      if(key==='chopper')g.space.height=g.space.ground=q=>(at-q[1])*.097
      if(key==='boardtrack')g.space.height=g.space.ground=q=>(q[1]-at)*.143
      g.wardrobe=dress(p.pedal?18:16)
      g.interact(true)
      const b=g.board
      assert(b?.hand)
      const frames=Math.ceil((b.travel+b.pickup.time)*60)+1
      for(let frame=0;frame<frames&&b.pivot<1;frame++){
        tickBoard(g,input,1/60)
        root.position.set(g.p[0],g.y,g.p[1])
        actor.pose(g,b.elapsed,1/60);root.updateMatrixWorld(true)
        const point=new Vector3()
        for(const leg of actor.feet.legs)for(const i of leg.indices){
          mesh.applyBoneTransform(i,point.fromBufferAttribute(mesh.geometry.attributes.position,i)).applyMatrix4(mesh.matrixWorld)
          const floor=g.space.ground([point.x,point.z],g.y)
          assert(point.y>=floor-.031,key+' '+name+' boot')
        }
      }
      assert(g.board===b&&b.pivot===1,key+' balance')
      for(const controls of [{w:true,d:true},{s:true,a:true}]){
        for(let i=0;i<36;i++){
          tickBoard(g,{...input,...controls},1/30)
          root.position.set(g.p[0],g.y,g.p[1])
          actor.pose(g,b.elapsed,1/30);root.updateMatrixWorld(true)
          const goals=liftContacts(p,b,v.wheelAngle)
          for(const hand of actor.driver.arms){
            const point=goals[hand.side===b.side?0:1]
            const grip=new Vector3(...point).applyEuler(carRotation(v)).add(new Vector3(v.p[0],v.y+v.ride,v.p[1]))
            assert(hand.palm.clone().applyMatrix4(hand.hand.matrixWorld).distanceTo(grip)<.005,key+' '+name)
            const wrist=new Vector3().setFromMatrixPosition(hand.hand.matrixWorld)
            const elbow=new Vector3().setFromMatrixPosition(hand.wrist.matrixWorld)
            assert(elbow.sub(wrist).angleTo(grip.clone().sub(wrist))>1.26,key+' wrist')
            assert(new Vector3().setFromMatrixPosition(actor.head.matrixWorld).distanceTo(grip)>.14,key+' head')
          }
        }
      }
    }
  }
})
