import test from 'node:test'
import assert from 'node:assert/strict'
import {Effort,doubleDodge,dodgeDirection,effortDefaults,loadEffort,requestDodge} from '../src/effort.js'
import {holdFocus,liftFocus,pressFocus,releaseFocus,toggleAim} from '../src/field-state.js'
import {quickCode,switchGun} from '../src/field-kit.js'
import {helpKeys} from '../src/hud.js'
import {settingsContent} from '../src/panels.js'
import {controls} from '../src/server-actions.js'
import {driveControls} from '../src/drive-input.js'
import {infected} from '../src/horde.js'
import {dist} from '../src/geo.js'
import {advance,flat,input,world} from './fixture.mjs'

const toggles={toggleForward:true,toggleSprint:true,toggleWalk:true,toggleBreath:true,toggleBrake:true,toggleRear:true}
function actor(g=world({mode:'explore'})){
  const effort=new Effort()
  const press=key=>effort.press(g,key,toggles)
  const release=key=>effort.release(g,key,toggles)
  const tap=key=>{press(key);release(key)}
  const frame=(held=[],extra={})=>{
    const i={...input,...extra}
    effort.apply(g,i,toggles,key=>held.includes(key))
    return i
  }
  return {g,effort,press,release,tap,frame}
}
function armed(){
  const x=actor()
  switchGun(x.g,quickCode.courier)
  assert.equal(x.g.equip.gun,'courier')
  return x
}

test('effort defaults preserve classic controls and discard malformed device choices',()=>{
  assert.deepEqual(loadEffort({aimMode:'2',guardMode:3,dodgeTiming:99,aimTiming:-1,toggleForward:'true'}),effortDefaults)
  const classic={aimMode:3,guardMode:2,aimTiming:1,dodgeTiming:3,dodgeMode:2,shortcutMode:2,helmMode:2,...toggles}
  assert.deepEqual(loadEffort(classic),{...classic,dockMode:0,dockTiming:1})
  const choices={...classic,dockMode:2,dockTiming:2}
  assert.deepEqual(loadEffort(JSON.parse(JSON.stringify(choices))),choices)
  const html=settingsContent(choices)
  for(const key of Object.keys(choices))assert.match(html,new RegExp('data-option="'+key+'"'))
  assert.match(html,/Hold and toggle controls/)
  assert.equal(loadEffort({shortcutMode:3}).shortcutMode,3)
  assert.equal(loadEffort({shortcutMode:'1'}).shortcutMode,0)
  assert.equal(loadEffort({shortcutMode:4}).shortcutMode,0)
  assert.equal(loadEffort({dodgeMode:3}).dodgeMode,0)
  assert.equal(loadEffort({helmMode:'2'}).helmMode,0)
  assert.equal(loadEffort({helmMode:3}).helmMode,0)
  assert.match(html,/Boat controls.*Match movement toggles.*selected>Toggle all four/)
  assert.match(html,/Dodge direction.*Last movement.*selected>Choose after pressing/)
  assert.match(html,/Shift shortcuts.*Assigned key · Insert.*Also right Shift.*selected>Also left Shift/)
  assert.match(html,/data-option="aimTiming" disabled/)
  assert.doesNotMatch(settingsContent(effortDefaults),/data-option="aimTiming" disabled/)
})

test('aiming and guarding can toggle without measuring how long a key or mouse button is held',()=>{
  for(const source of ['mouse','key']){
    for(const aimMode of [1,2]){
      const {g}=armed()
      pressFocus(g,source,0,{aimMode})
      holdFocus(g,3100)
      liftFocus(g,source,8000)
      assert(g.focus)
      assert.equal(g.firstPerson,aimMode===2)
      const hints=helpKeys(g,{aimMode})
      assert.doesNotMatch(hints,/Tap Y|Hold Y/)
      pressFocus(g,source,8010,{aimMode})
      liftFocus(g,source,8015)
      assert(!g.focus&&!g.firstPerson)
    }
    const g=world()
    pressFocus(g,source,0,{guardMode:1})
    liftFocus(g,source,10000)
    assert(g.focus)
    pressFocus(g,source,10020,{guardMode:1})
    assert(!g.focus)
    pressFocus(g,source,10040,{guardMode:2})
    liftFocus(g,source==='mouse'?'key':'mouse',10050)
    assert(g.focus)
    liftFocus(g,source,10100)
    assert(!g.focus)
  }
})

test('direct view switches, hold-only shoulder and a longer tap window remain independent',()=>{
  const {g}=armed()
  pressFocus(g,'key',0,{aimMode:3})
  assert(g.focus&&!g.firstPerson)
  liftFocus(g,'key',10)
  assert(!g.focus&&!g.firstPerson)
  pressFocus(g,'mouse',100,{aimTiming:2})
  liftFocus(g,'mouse',690)
  assert(g.focus&&g.firstPerson)
  toggleAim(g,false)
  assert(g.focus&&!g.firstPerson)
  toggleAim(g,true)
  assert(g.focus&&g.firstPerson)
  toggleAim(g,true)
  assert(!g.focus&&!g.firstPerson)
  g.stagger=.4
  toggleAim(g,true)
  assert(!g.focus)
})

test('one press dodges backward or follows the current movement key, with the normal effort and cooldown',()=>{
  const {g,tap,frame}=actor()
  tap('KeyW')
  assert(frame().w)
  tap('Backquote')
  assert(!frame().w)
  const stamina=g.stamina
  assert(g.evade(dodgeDirection(new Set())))
  assert.equal(g.evading.clip,'Dodge_Backward')
  assert(!g.evade('KeyS'))
  assert.equal(g.stamina,stamina-18)
  advance(g,1.02)
  assert(g.evade(dodgeDirection(new Set(['KeyA']))))
  assert.equal(g.evading.clip,'Dodge_Left')
  assert.equal(dodgeDirection(new Set(['KeyW'])),'KeyW')
  const taps={}
  for(const value of [3,0,1,2]){
    const s={dodgeTiming:value}
    doubleDodge(taps,'KeyD',0,s)
    assert.equal(doubleDodge(taps,'KeyD',330,s),value===1||value===2)
    delete taps.KeyD
  }
  doubleDodge(taps,'KeyW',0,toggles)
  assert(!doubleDodge(taps,'KeyW',120,toggles))
})

test('a pursuit can be finished with one dodge and a sustained attack instead of repeated taps',()=>{
  for(const rate of [30,60,120]){
    const {g,frame,tap}=actor(world())
    const z=infected('guest',[0,-7],42,true)
    Object.assign(z,{hp:98,yaw:Math.PI,alert:1,scale:1})
    g.enemies.push(z)
    advance(g,1,frame(),rate)
    const gap=dist(z.p,g.p)
    assert(gap<6&&gap>2)
    tap('Backquote')
    assert(g.evade(dodgeDirection(new Set())))
    advance(g,.53,frame(),rate)
    assert(dist(z.p,g.p)>gap)
    advance(g,6,frame([],{hit:true}),rate)
    assert.equal(g.stats.kills,1)
    assert(g.health>0)
  }
})

test('a sprint tap, steady aim and slow walk do not activate one another or turn normal strikes into shoves',()=>{
  const {g,tap,press,release,effort,frame}=armed()
  press('ShiftLeft');tap('KeyR');release('ShiftLeft')
  assert(!frame().run)
  tap('ShiftLeft');tap('KeyW')
  assert(frame().run&&frame().w)
  tap('KeyZ')
  assert(frame().slow&&!frame().run)
  tap('ShiftLeft')
  assert(!frame().slow&&frame().run)
  toggleAim(g,false)
  assert(!frame().run)
  tap('ShiftRight')
  const before=g.energy
  advance(g,.34,frame())
  assert(g.holdingBreath&&g.energy<before)
  g.breathLock=true
  assert(!frame().run)
  releaseFocus(g)
  switchGun(g,'KeyX')
  assert(!g.equip.gun)
  tap('ShiftLeft')
  assert(frame().run)
  assert(!frame([],{hit:true}).run)
  tap('Space')
  assert(!frame().w)
  assert.equal(effort.status(g),'')
})

test('last movement is optional, follows command direction and cannot cross a seat or toggle release',()=>{
  const {g,effort}=actor()
  const app={game:g,settings:{dodgeMode:1,toggleForward:true},input:{effort},keys:new Set()}
  const press=key=>effort.press(g,key,app.settings)
  press('KeyW');press('KeyD');press('KeyW')
  assert.equal(effort.lastMove,'KeyD')
  assert.match(effort.status(g),/Dodge right/)
  assert.equal(dodgeDirection(new Set(['KeyS']),effort.lastMove),'KeyS')
  const before=g.stamina
  requestDodge(app,{})
  assert.equal(g.evading.clip,'Dodge_Right')
  assert.equal(g.stamina,before-18)
  advance(g,1.1)
  g.seat={};effort.sync(g)
  assert.equal(effort.lastMove,null)
  g.seat=null
  press('KeyA')
  assert.equal(effort.lastMove,'KeyA')
  g.vehicles.unit={id:'unit',model:0,hp:100,fuel:50}
  g.driving='unit';press('KeyD')
  assert.equal(effort.lastMove,null)
  g.driving=null
  press('KeyW')
  app.settings.dodgeMode=0
  requestDodge(app,{})
  assert.equal(g.evading.clip,'Dodge_Backward')
})

test('single accelerator, brake and rear-view commands operate a car and clear on transport changes',()=>{
  const {g,tap,frame,effort}=actor()
  for(let j=1;j<=2;j++)g.integrate(flat(0,-j))
  tap('KeyW')
  const v=g.vehicles.test={id:'test',p:[0,0],yaw:0,u:[0,-1],y:0,v:0,fuel:100,hp:100,model:0,modified:true}
  g.driving=v.id;g.reindex()
  assert(!frame().w)
  tap('KeyW')
  for(let i=0;i<90;i++){g.time+=1/60;g.motor(frame(),1/60)}
  assert(v.v>1)
  assert.match(effort.status(g),/Accelerator on/)
  const speed=v.v
  tap('KeyC');tap('Space')
  assert(frame().jump&&!frame().w&&g.rearView)
  for(let i=0;i<120;i++){g.time+=1/60;g.motor(frame(),1/60)}
  assert(v.v<speed)
  tap('Space')
  assert(driveControls(frame(['Backquote'])).opposed)
  const packet=controls(g,frame(),false)
  assert(!('effort' in packet.input))
  tap('KeyW');tap('KeyS')
  assert(!frame().w)
  tap('KeyW')
  assert(!frame([],{pad:{gas:.3}}).w)
  tap('KeyW')
  g.driving=null
  assert(!frame().w)
  assert.equal(effort.status(g),'')
})

test('normal held controls are unchanged and neither a menu frame nor a vehicle rollover keeps the accelerator down',()=>{
  const {g,frame,tap}=actor()
  const original={...input,w:true,run:true,slow:true},copy={...original}
  new Effort().apply(g,copy,effortDefaults,()=>false)
  assert.deepEqual(copy,original)
  tap('KeyW')
  assert(frame().w)
  const next=actor(g)
  assert(!next.frame().w)
  g.driving='ride'
  g.vehicles.ride={}
  next.tap('KeyW')
  assert(next.frame().w)
  g.vehicles.ride.tumble={rest:true}
  assert(!next.frame().w)
  delete g.vehicles.ride.tumble
  assert(!next.frame().w)
})
