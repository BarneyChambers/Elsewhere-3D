import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector2,Vector3} from 'three'
import {reconcileMouse} from '../src/game-pointer.js'
import {HeldKeys,commandEvent,playContext} from '../src/input-keys.js'
import {KeyBindings} from '../src/key-bindings.js'
import {militaryVehicle} from '../src/military-vehicles.js'
import {gunCamera} from '../src/mount-camera.js'
import {freeMount,mountButton,mountKey,readMount} from '../src/mount-controls.js'
import {armedVehicle,barrelShot,mountPoint,mountState} from '../src/mount-core.js'
import {drawGunner,mountInstruments} from '../src/mount-hud.js'
import {PlayClock,input,discardControls} from '../src/play-clock.js'

function seat(air=false){
  const p=[-21805,-11415]
  const v=air?{id:'heli',type:'kestrel',airborne:true,p,y:35,yaw:.9,bank:-.38,pitch:.18}:
    militaryVehicle({vehicles:[]},p,4,[1,0],'carrier')
  const g={time:14,melee:{},equip:{},vehicles:air?{}:{[v.id]:v},driving:air?null:v.id,pilot:air?v:null}
  mountState(v,g.time)
  const app={game:g,input:input(),keys:new HeldKeys(),playing:true,wheel:{reset(){}},
    controls(){readMount(g,this.input,k=>this.keys.has(k))}}
  return {g,v,app,i:app.input,read:()=>app.controls()}
}

test('a remapped trigger holds in either armed seat and cannot follow its owner to the next vehicle',()=>{
  const layout=new KeyBindings()
  assert.ok(layout.assign('mountFire',0,'Numpad7').ok)
  assert.ok(layout.assign('mountHeavy',0,'Numpad8').ok)
  for(const air of [true,false]){
    const {g,v,i,app,read}=seat(air)
    for(const code of ['Numpad7','Numpad8']){
      const action=layout.resolve(playContext(g),{code})
      app.keys.press(code,commandEvent({code},action).code)
      mountKey(g,i,action.id)
    }
    read();read()
    assert(i.mountFire&&i.mountHeavy)
    app.keys.release('Numpad7')
    read()
    assert(!i.mountFire&&i.mountHeavy)
    g.pilot=g.driving=null
    read()
    assert(!i.mountFire&&!i.mountHeavy)
    const {pilot,driving,vehicles}=seat(!air).g
    Object.assign(g,{pilot,driving,vehicles})
    assert.notEqual(armedVehicle(g).id,v.id)
    mountKey(g,i,'mountZoom')
    read()
    assert(i.mountSight&&!i.mountFire&&!i.mountHeavy)
  }
})

test('unsupported, broken, borrowed and passenger seats leave combat controls alone',()=>{
  const {g,v,i}=seat()
  for(const overrides of [{dead:true},{passenger:v.id},{board:{id:v.id}},{pilot:{type:'lark'}},
    ...[{military:'troop'},{id:'book/'+v.id},{hp:0},{wreck:true},{tumble:{}}].map(change=>
      ({vehicles:{[v.id]:{...v,...change}}}))]){
    const game={...g,...overrides}
    mountKey(game,i,'mountSight')
    assert.equal(game.gunner,undefined)
    for(const button of [0,1,2])assert.equal(mountButton(game,i,button),false)
  }
})

test('a short click survives one frame, missed releases and leaving optics stop held mouse fire',()=>{
  const {g,i,app,read}=seat(true)
  assert(!mountButton(g,i,2))
  assert(mountButton(g,i,0)&&mountButton(g,i,1))
  reconcileMouse(app,0)
  read()
  assert(i.mountFire&&i.mountHeavy)
  read()
  assert(!i.mountFire&&!i.mountHeavy)
  mountKey(g,i,'mountSight')
  assert(mountButton(g,i,0)&&mountButton(g,i,2))
  read();read()
  assert(i.mountFire&&i.mountHeavy)
  reconcileMouse(app,2)
  read()
  assert(!i.mountFire&&i.mountHeavy)
  mountKey(g,i,'mountSight')
  read()
  assert(!i.mountSight&&!i.mountHeavy)
})

test('sight control centres the stick, manual look breaks tracking and pause cancels buffered fire',()=>{
  const {g,i,app,read}=seat(true)
  Object.assign(i.yoke,{x:.42,y:-.29,look:true})
  mountKey(g,i,'mountSight')
  read()
  assert(i.mountSight&&i.mountAuto&&i.looking)
  assert(!i.yoke.look&&!i.yoke.bank&&!i.yoke.pitch)
  g.gunner.target='foe'
  freeMount(g)
  read()
  assert(!i.mountAuto&&!g.gunner.target)
  mountKey(g,i,'mountLock')
  mountButton(g,i,0)
  mountKey(g,i,'mountLoad')
  read()
  assert(i.mountAuto&&i.mountFire&&i.mountLoad)
  Object.assign(g.gunner,{primaryUntil:15,heavyUntil:15,firing:true})
  discardControls(app)
  read()
  assert(!g.gunner.firing&&!g.gunner.primaryUntil&&!g.gunner.heavyUntil)
  assert(app.input.mountSight&&!app.input.mountFire&&!app.input.mountHeavy&&!app.input.mountLoad)
})

test('cycling targets and rearming apply once across a three-step frame',()=>{
  const {g,i,app}=seat()
  g.cockpit=true
  mountKey(g,i,'mountSight')
  assert(!g.cockpit)
  g.gunner.target='foe'
  mountKey(g,i,'mountLock')
  mountKey(g,i,'mountLoad')
  const events=[],clock=new PlayClock()
  g.update=(_,keys)=>events.push([keys.mountCycle,keys.mountLoad])
  clock.frame(82)
  clock.advance(app,82)
  assert.deepEqual(events,[[true,true],[false,false],[false,false]])
  mountKey(g,i,'mountSight')
  assert(g.cockpit)
})

test('the stabilised eye stays at the bearing and centres the muzzle at both magnifications',()=>{
  const {g,v,i}=seat(true)
  mountKey(g,i,'mountSight')
  const cam=new PerspectiveCamera(58,1.6,.065,500),view={cam,settings:{fov:60},particles:{},
    pos:(p,y,out)=>out.set(p[0]+21888,y,p[1]+11392),
    uniforms:{lampOrigin:{value:new Vector3()},lampAxis:{value:new Vector3()},lightOn:{},rain:{value:0},snow:{value:0}},
    screen:{focus:{},portraitLens:{value:new Vector2()}}}
  Object.assign(v.mount,{yaw:1.25,pitch:.72})
  const origin=mountPoint(v)
  const shot=g.gunner.barrel=barrelShot(v,origin,v.mount.yaw,v.mount.pitch)
  for(const mag of [1.5,3]){
    if(mag===3)mountKey(g,i,'mountZoom')
    assert(gunCamera(view,g))
    assert(cam.position.distanceTo(view.pos(origin.p,origin.y,new Vector3()))<1e-8)
    const screen=view.pos(shot.p,shot.y,new Vector3()).project(cam)
    assert(Math.hypot(screen.x,screen.y)<1e-8)
    assert(Math.abs(mag*Math.tan(cam.fov*Math.PI/360)-Math.tan(Math.PI/6))<1e-8)
  }
  g.photo={}
  assert(!gunCamera(view,g))
})

test('chase projection accounts for parallax and only the local seat receives a kill marker',()=>{
  const {g,v,i}=seat()
  mountKey(g,i,'mountFire')
  g.gunner.point={surface:'actor',p:[1,2],y:1,distance:31.4}
  g.mountTraces=[{vehicle:'other',time:g.time,hits:2,kills:2}]
  const classList={toggle(){}},reticle={classList,style:{}}
  const el={classList,reticle,distance:{},hit:{},mode:{},az:{},el:{}}
  drawGunner(el,g,{project:()=>({x:.25,y:.75})})
  assert.deepEqual(reticle.style,{left:'25%',top:'75%'})
  assert.equal(el.hit.textContent,'')
  mountKey(g,i,'mountSight')
  g.mountTraces.push({vehicle:v.id,time:g.time,hits:3,kills:2})
  drawGunner(el,g,{})
  assert.deepEqual(reticle.style,{left:'50%',top:'50%'})
  assert.match(el.hit.textContent,/2 DOWN/)
  assert.match(el.distance.textContent,/31 M/)
  assert.match(mountInstruments(g,v).ammo,/Grenades/)
  g.time++
  drawGunner(el,g,{})
  assert.equal(el.hit.textContent,'')
  g.driving=null
  drawGunner(el,g,{})
  assert(el.hidden)
})
