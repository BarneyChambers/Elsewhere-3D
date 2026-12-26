import assert from 'node:assert/strict'
import test from 'node:test'
import {makeBoat,advanceHull} from '../src/boats/motion.js'
import {boatTypes,boatOrder} from '../src/boats/catalogue.js'
import {helmKey,helmHud,padHelm} from '../src/boats/controls.js'
import {actionDetails} from '../src/control-guide.js'
import {Effort} from '../src/effort.js'
import {controls,readControls} from '../src/server-actions.js'
import {playContext} from '../src/input-keys.js'
import {bindings} from '../src/key-bindings.js'
import {world} from './fixture.mjs'

function ready(key,mode='survival'){
  const g=world({mode})
  const b=g.helm=makeBoat({id:'boat/1',order:boatOrder(57,{key}),p:[1,2],water:'sea',site:'mooring',yaw:0,y:0})
  g.boats.set(b.id,b)
  b.modified=true
  return g
}

test('controls stay available when a gun is equipped, including service without opening the pack',()=>{
  const g=ready('skiff')
  g.equip.gun='pistol'
  assert.equal(playContext(g),'boat')
  for(const [code,id,shiftKey=false] of [['KeyW','ahead'],['KeyS','astern'],['KeyF','navLights'],
    ['KeyR','marineFuel'],['KeyR','marineRepair',true],['KeyV','helmView'],['KeyV','motors',true],['KeyE','leaveHelm']]){
    assert.equal(bindings.resolve('boat',{code,shiftKey})?.id,id)
  }
  const b=g.helm
  assert.equal(b.first,false)
  helmKey(g,'KeyV')
  assert.equal(b.first,true)
  helmKey(g,'KeyF')
  assert.ok(b.lights)
  const h=helmHud(g)
  assert.match(h.title,/Reed Skiff/)
  assert.match(h.gauge,/kn/)
  assert.match(h.gauge,/ L/)
  assert.match(h.hints,/Chase/)
  assert.equal(h.guide,'')
  assert.match(h.hint,/Leave boat/)
  b.v=2
  assert.doesNotMatch(helmHud(g).hint,/Leave boat/)
  b.waiting=true
  assert.match(helmHud(g).hint,/water ahead/i)
})

test('a stopped boat accepts one compatible item only for a real repair or top up',()=>{
  for(const type of [boatTypes[0],boatTypes.find(t=>t.drive==='electric')]){
    const electric=type.drive==='electric',item=electric?'cell':'fuel'
    const g=ready(type.key),b=g.helm
    g.bag={service:2,fuel:2,cell:2}
    helmKey(g,'KeyR')
    assert.equal(g.bag[item],2)
    b.fuel=0;b.hp=0;b.v=1.7
    helmKey(g,'KeyR');helmKey(g,'KeyR',true)
    assert.deepEqual([b.hp,b.fuel],[0,0])
    b.v=0
    helmKey(g,'KeyR')
    assert.ok(b.fuel>0&&b.fuel<=type.fuel)
    assert.equal(g.bag[item],1)
    assert.equal(g.bag[electric?'fuel':'cell'],2)
    helmKey(g,'KeyR',true)
    assert.equal(b.hp,45)
    assert.equal(g.bag.service,1)
    if(electric)assert.match(helmHud(g).gauge,/kWh/)
  }
})

test('a second helm view is personal and cannot change the pilot’s controls',()=>{
  const g=ready('skiff')
  g.helmSeat=1;g.helmView=false
  helmKey(g,'KeyV');helmKey(g,'KeyF')
  assert.equal(g.helmView,true)
  assert.equal(g.helm.first,false)
  assert.equal(g.helm.lights,false)
  assert.match(helmHud(g).hint,/Passenger/)
})

test('passengers see only their own controls in both hint modes',()=>{
  const g=ready('skiff')
  g.helmSeat=1
  for(g.padHints of [true,false]){
    const {hints}=helmHud(g)
    assert.doesNotMatch(hints,/Throttle|Steer|Lights|Horn|Brake/)
    assert.match(hints,/view|View/)
    assert.match(hints,/Leave/)
  }
})

test('shoulders request service and X leaves once, even in a passenger seat',()=>{
  const g=ready('skiff'),calls=[],emit=(key,shift=false)=>calls.push([key,shift])
  padHelm(g,{shift:-1},emit)
  padHelm(g,{shift:1},emit)
  padHelm(g,{view:true,horn:true,lights:true},emit)
  assert.deepEqual(calls,[['KeyR',false],['KeyR',true],['KeyV',false],['KeyQ',false],['KeyF',false]])
  calls.length=0
  g.helmSeat=1
  padHelm(g,{view:true,lights:true,horn:true,shift:-1},emit)
  padHelm(g,{auto:true,view:true,shift:-1},emit)
  assert.deepEqual(calls,[['KeyV',false],['KeyE',false]])
})

test('harbour speed shows its hold binding and active state at rest and under power',()=>{
  const g=ready('skiff'),b=g.helm
  const step=input=>advanceHull(b,input,1/30,()=>({ok:true,depth:10,level:0,kind:'sea'}))
  for(const pad of [false,true]){
    g.padHints=pad
    const slow=pad?{pad:{slow:true}}:{slow:true}
    assert.ok(helmHud(g).hints.includes('Hold <kbd>'+(pad?'B':'Z')+'</kbd> for harbour speed'))
    b.v=0
    step(slow)
    assert.match(helmHud(g).gauge,/kn<br>Harbour.*Stopped/)
    for(let i=0;i<120;i++)step({...slow,w:true})
    assert.match(helmHud(g).gauge,/kn<br>Harbour.*Ahead/)
    assert.ok(b.v>0&&b.v<=1.85)
    step({w:true})
    assert.doesNotMatch(helmHud(g).gauge,/Harbour/)
    b.throttle=0
  }
})

function practiceHelm(settings){
  const g=ready('skiff'),b=g.helm,effort=new Effort()
  const tap=key=>{effort.press(g,key,settings);effort.release(g,key,settings)}
  const frame=(pressed={})=>{
    g.rearView=!!pressed.rear||!!pressed.pad?.rear
    const i={w:false,s:false,slow:false,jump:false,...pressed}
    effort.apply(g,i,settings,()=>false)
    return i
  }
  return {g,b,tap,frame,status:()=>effort.status(g)}
}

test('helm controls keep the original holds until opted in, then follow the chosen individual toggles',()=>{
  const on={toggleForward:true,toggleWalk:true,toggleRear:true,toggleBrake:true}
  for(const helmMode of [undefined,0]){
    const {g,tap,frame,status}=practiceHelm({...on,helmMode})
    for(const key of ['KeyZ','KeyW','KeyC','Space'])tap(key)
    assert.deepEqual(frame(),{w:false,s:false,slow:false,jump:false})
    assert.equal(status(),'')
    assert.ok(frame({w:true,slow:true}).w)
    assert.ok(frame({jump:true,rear:true}).jump&&g.rearView)
  }
  const settings={helmMode:1,toggleForward:true,toggleRear:true}
  const {g,tap,frame,status}=practiceHelm(settings)
  tap('KeyZ');tap('KeyW');tap('KeyC')
  assert.deepEqual(frame(),{w:true,s:false,slow:false,jump:false})
  assert.equal(status(),'Ahead on · Rear view on')
  assert.ok(g.rearView)
  assert.ok(frame({slow:true}).slow)
  tap('Space')
  assert.ok(frame({jump:true}).jump)
  assert.ok(!frame().jump&&!frame().w)
  assert.match(helmHud(g,settings).hints,/Toggle ahead/)
  assert.match(helmHud(g,settings).hints,/Hold <kbd>Z/)
  assert.match(helmHud(g,settings).hints,/Toggle rear view/)
  assert.match(actionDetails(settings).ahead,/Toggle/)
  assert.match(actionDetails(settings).harbour,/Hold/)
})

test('single presses sustain harbour speed, turn under power and stop identically on the host',()=>{
  const {g,b,tap,frame,status}=practiceHelm({helmMode:2})
  const peer=ready('skiff').helm
  const water=()=>({ok:true,depth:14,level:0,kind:'sea'})
  const step=held=>{
    const local=frame(held),remote=readControls(controls(g,local,false)).input
    for(const key of ['helmMode','effort','on','rearView'])assert.ok(!(key in remote))
    advanceHull(b,local,1/60,water,true)
    advanceHull(peer,remote,1/60,water,true)
  }
  tap('KeyZ');tap('KeyW')
  for(let i=0;i<320;i++)step({d:i>120})
  assert.ok(b.harbour&&b.v>1&&b.v<=1.85)
  assert.ok(b.yaw>.08&&b.fuel<b.plan.fuel)
  assert.equal(status(),'Harbour speed on · Ahead on')
  assert.deepEqual(controls(g,frame(),true).input,{})
  assert.deepEqual(b.p,peer.p)
  tap('Space')
  assert.ok(!frame().w&&frame().jump)
  assert.equal(status(),'Harbour speed on · Brake on')
  for(let i=0;i<150;i++)step()
  assert.equal(b.v,0)
  assert.equal(peer.v,0)
  assert.deepEqual(b.p,peer.p)
  assert.equal(b.fuel,peer.fuel)
  tap('KeyW')
  assert.ok(frame().w&&!frame().jump)
  tap('KeyS')
  assert.ok(!frame().w)
  assert.ok(frame({s:true}).s&&!frame().s)
  tap('KeyZ')
  assert.equal(status(),'')
})

test('switching helm, losing a seat or handing the controls to a pad drops latched keys',()=>{
  const settings={helmMode:2}
  const {g,tap,frame,status}=practiceHelm(settings)
  tap('KeyW');tap('KeyC')
  assert.ok(frame().w&&g.rearView)
  g.helmSeat=1
  tap('KeyW')
  assert.deepEqual(controls(g,frame({w:true}),false).input,{})
  assert.equal(status(),'')
  assert.doesNotMatch(helmHud(g,settings).hints,/Toggle|Harbour|Steer|Brake/)
  g.helmSeat=0
  assert.ok(!frame().w&&!g.rearView)
  tap('KeyW');tap('KeyZ')
  assert.ok(frame().w&&frame().slow)
  g.helm=ready('skiff').helm
  assert.ok(!frame().w&&!frame().slow)
  tap('KeyW');tap('KeyZ');tap('KeyC')
  const pad={used:true,gas:-.8,steer:.1,rear:true}
  assert.ok(!frame({pad}).w&&g.rearView)
  assert.equal(status(),'')
  assert.ok(!frame().w&&!g.rearView)
  g.padHints=true
  assert.match(helmHud(g,settings).hints,/Hold <kbd>B/)
  assert.doesNotMatch(helmHud(g,settings).hints,/Toggle/)
  tap('KeyW');tap('KeyZ')
  g.helm=null
  assert.ok(!frame().w&&!frame().slow)
  assert.equal(status(),'')
})

test('waiting, ground contact, repairs and a disembark attempt cannot leave power armed',()=>{
  const {b,tap,frame,status}=practiceHelm({helmMode:2})
  for(const [field,value] of [['waiting',true],['grounded',true],['hp',0],['fuel',0]]){
    tap('KeyW')
    assert.ok(frame().w)
    const original=b[field]
    b[field]=value
    assert.ok(!frame().w)
    tap('KeyW')
    assert.equal(status(),'')
    // It must still be possible to drive away from a stern-first contact.
    if(field==='grounded')assert.ok(frame({w:true}).w)
    b[field]=original
    assert.ok(!frame().w)
  }
  tap('KeyW')
  tap('KeyE')
  assert.ok(!frame().w)
})
