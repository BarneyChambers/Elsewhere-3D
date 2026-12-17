import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,world,input} from './fixture.mjs'
import {starterIds,guns,quickCode,switchGun} from '../src/field-kit.js'
import {holdFocus,holdThreshold,liftFocus,pressFocus,releaseFocus,reloadField,reserve,updateField} from '../src/field-state.js'
import {recoil,reloadMotion} from '../src/field-motion.js'
import {dispersion,fieldRay,startShot} from '../src/fire-control.js'

function equip(id='courier'){
  const g=world({mode:'explore'})
  switchGun(g,quickCode[id])
  return g
}
function checkCounts(g){
  let sum=reserve(g)
  for(const id of starterIds){
    assert(Number.isInteger(g.loaded[id])&&g.loaded[id]>=0&&g.loaded[id]<=guns[id].size)
    if(!g.bag[id])assert.equal(g.loaded[id],0)
    sum+=g.loaded[id]
  }
  assert.equal(sum,g.bag.ammo||0)
}

test('Shift freezes the current point in shoulder and eye aim without mutating look controls',()=>{
  for(const eye of [false,true]){
    const g=equip('falcon')
    pressFocus(g,'mouse',0)
    if(eye)liftFocus(g,'mouse',70)
    const {camYaw,pitch}=g
    const ray=()=>fieldRay(g,1.37).axis
    const first=ray()
    advance(g,.75)
    const still=ray()
    assert(Math.abs(first[1]-still[1])>.002)
    const control=equip('falcon')
    pressFocus(control,'mouse',0)
    advance(control,.75)
    advance(control,2,{w:true})
    advance(g,2,{run:true,w:true})
    assert(g.holdingBreath&&!g.sprint)
    assert.deepEqual(ray(),still)
    assert(Math.abs(g.energy-(control.energy-1))<1e-6)
    assert(g.speed>0)
    g.shotFX={id:'falcon',heat:1,time:g.time-.32}
    assert.equal(dispersion(g),0)
    const source=fieldRay(g,1.37)
    assert.equal(startShot(g,source).aim,source)
    assert.deepEqual([g.camYaw,g.pitch],[camYaw,pitch])
    advance(g,.28)
    assert(!g.holdingBreath)
    assert.notDeepEqual(ray(),still)
  }
})

test('a breath lasts eight seconds at any update rate, then needs recovery and a real Shift release',()=>{
  for(const hz of [30,60,144]){
    const g=equip('warden')
    pressFocus(g,'key',1)
    const control=equip('warden')
    pressFocus(control,'key',1)
    advance(control,8,{},hz)
    advance(g,8,{run:true},hz)
    assert(!g.holdingBreath&&g.breathLock)
    assert.equal(g.breathLeft,0)
    assert(Math.abs(control.energy-g.energy-4)<1e-7)
    advance(g,4,{run:true},hz)
    assert(!g.holdingBreath&&g.breathLock)
    advance(g,1,{},hz)
    advance(g,.5,{run:true},hz)
    assert(g.holdingBreath)
    releaseFocus(g)
    assert(!g.holdingBreath)
    advance(g,.2,{run:true,w:true},hz)
    assert(g.sprint&&!g.holdingBreath)
  }
})

test('reload, switching and depleted energy stop a hold, and Shift never charges for a holstered gun',()=>{
  const g=equip()
  pressFocus(g,'key',1)
  g.loaded.courier--
  advance(g,.2,{run:true})
  assert(g.holdingBreath&&reloadField(g))
  const after=g.energy
  assert(!g.holdingBreath)
  updateField(g,.4,{run:true})
  assert.equal(g.energy,after)
  switchGun(g,'Digit7')
  assert(!g.focus&&!g.holdingBreath)
  g.energy=.13;pressFocus(g,'key',2)
  advance(g,.5,{run:true})
  assert(!g.holdingBreath)
  assert.equal(g.energy,0)
  g.energy=20
  switchGun(g,'KeyX')
  updateField(g,.4,{run:true})
  assert.equal(g.energy,20)
})

test('tap toggles the eye, a long hold borrows the shoulder, keyboard and mouse releases stay independent',()=>{
  for(const source of ['key','mouse']){
    const g=equip()
    pressFocus(g,source,10)
    assert(g.focus&&!g.firstPerson)
    liftFocus(g,source,60)
    assert(g.focus&&g.firstPerson)
    advance(g,.36)
    assert(g.focus&&g.firstPerson)
    pressFocus(g,source,500)
    liftFocus(g,source,580)
    assert(!g.focus&&!g.firstPerson)
    pressFocus(g,source,600)
    holdFocus(g,600+holdThreshold+15)
    assert(g.focus&&!g.firstPerson)
    liftFocus(g,source==='key'?'mouse':'key',855)
    assert(g.focus&&!g.firstPerson)
    liftFocus(g,source,871)
    assert(!g.focus&&!g.firstPerson)
    pressFocus(g,source,900)
    liftFocus(g,source,945)
    pressFocus(g,source,1200)
    holdFocus(g,1200+holdThreshold)
    assert(g.focus&&!g.firstPerson)
    liftFocus(g,source,1491)
    assert(!g.focus&&!g.firstPerson)
    pressFocus(g,source,1600)
    releaseFocus(g)
    liftFocus(g,source,1649)
    assert(!g.focus&&!g.firstPerson)
    pressFocus(g,source,1700)
    switchGun(g,'Digit7')
    liftFocus(g,source,1775)
    assert(!g.focus&&!g.firstPerson)
  }
})
test('an unarmed survivor retains hold-to-guard and keyboard toggle',()=>{
  const g=world()
  pressFocus(g,'mouse',12);assert(g.focus)
  liftFocus(g,'mouse',57);assert(!g.focus&&!g.firstPerson)
  pressFocus(g,'key',110);liftFocus(g,'key',144)
  assert(g.focus&&!g.firstPerson)
  pressFocus(g,'key',200);liftFocus(g,'key',351)
  assert(!g.focus&&!g.firstPerson)
})

for(const id of starterIds){
  test(id+' can run empty, reload once and recover without earning extra inventory',()=>{
    const g=equip(id),events=[]
    g.sound=name=>events.push(name)
    const {size,reload,period}=guns[id]
    const total=g.bag.ammo,available=reserve(g)
    assert.equal(g.loaded[id],size)
    assert(!reloadField(g))
    for(let i=0;i<size;i++){
      g.horde.shoot()
      assert.equal(g.loaded[id],size-i-1)
      assert.equal(reserve(g),available)
      checkCounts(g)
      const {pitch,yaw}=g
      g.time+=.049
      const peak=recoil(g)
      assert(peak.pitch<-.04&&peak.hand>.48)
      g.time+=period+.2
      assert.equal(recoil(g),null)
      assert.equal(g.pitch,pitch);assert.equal(g.yaw,yaw)
      g.cooldown=0
    }
    assert.equal(g.bag.ammo,total-size)
    const h=world({saved:structuredClone(g.snapshot())})
    assert.equal(h.loaded[id],0)
    g.horde.shoot();g.horde.shoot()
    assert.equal(events.filter(k=>k==='empty').length,1)
    assert.equal(g.bag.ammo,total-size)
    assert(reloadField(g));assert(!reloadField(g))
    const load=g.load
    advance(g,reload*.8)
    assert.equal(g.loaded[id],0)
    g.horde.shoot()
    assert.equal(g.bag.ammo,total-size)
    assert(g.reload?.progress>.75)
    advance(g,reload*.2+.04)
    assert.equal(g.reload,null)
    assert.equal(g.load,load)
    assert.equal(g.loaded[id],size)
    assert.equal(reserve(g),available-size)
    assert.deepEqual(events.filter(k=>['reload','refill','reloadDone'].includes(k)),['reload','refill','reloadDone'])
    checkCounts(g)
  })
}

test('switch, dodge, travel and interruptions cannot commit an unfinished reload',()=>{
  const g=equip('warden')
  g.horde.shoot()
  const amount=g.loaded.warden
  for(const status of ['driving','seat','swimming','flight','vault','air','board','evading','dead','interaction','stagger']){
    pressFocus(g,'mouse',50);liftFocus(g,'mouse',100)
    assert(g.firstPerson&&reloadField(g))
    g[status]=1;updateField(g,1.9,input)
    assert(!g.reload&&!g.firstPerson&&!g.focus)
    assert(!reloadField(g))
    g[status]=0
    assert.equal(g.loaded.warden,amount)
    checkCounts(g)
  }
  assert(reloadField(g))
  updateField(g,.29,{...input,run:true,w:true})
  assert(!g.reload)
  assert(reloadField(g))
  updateField(g,.29,{...input,tap:true})
  assert(!g.reload)
  assert(reloadField(g))
  switchGun(g,'Digit6')
  assert(!g.reload)
  assert.equal(g.loaded.warden,amount)
  switchGun(g,'Digit7')
  pressFocus(g,'key',1);liftFocus(g,'key',41)
  assert(reloadField(g))
  g.update(1/60,{...input,jump:true})
  assert(!g.reload&&!g.focus&&!g.firstPerson&&g.evading)
  const resumed=world({saved:structuredClone(g.snapshot())})
  assert.equal(resumed.loaded.warden,amount)
  assert(!resumed.reload&&!resumed.firstPerson)
})
test('old, partial and sparse saves respect real totals through transfers and partial replenishment',()=>{
  const g=equip('warden')
  const old=structuredClone(g.snapshot())
  delete old.loaded
  old.bag.ammo=4
  const h=world({saved:old})
  assert.equal(h.loaded.warden,4)
  assert.equal(reserve(h),0)
  checkCounts(h)
  assert(h.give('ammo',1))
  assert(reloadField(h))
  advance(h,2.1)
  assert.equal(h.loaded.warden,5)
  assert.equal(h.bag.ammo,5)
  checkCounts(h)
  assert(h.drop('warden'))
  assert.equal(reserve(h),5)
  assert(h.drop('ammo',3))
  checkCounts(h)
  const saved=structuredClone(g.snapshot())
  saved.loaded={courier:-33,warden:999,grouse:.48}
  const k=world({saved})
  assert.equal(k.loaded.warden,guns.warden.size)
  assert.equal(k.loaded.grouse,0)
  assert.equal(k.loaded.courier,0)
  checkCounts(k)
  assert(g.drop('ammo',g.bag.ammo-1))
  assert.equal(g.loaded.warden,1)
  assert.equal(g.loaded.grouse,0)
  assert.equal(g.loaded.courier,0)
  checkCounts(g)
  g.horde.shoot();checkCounts(g)
  assert(!g.bag.ammo)
})
test('a save midway through a refill restores the last committed state at different frame rates',()=>{
  for(const fps of [24,60,144]){
    const g=equip()
    g.horde.shoot()
    assert(reloadField(g))
    advance(g,.6,{},fps)
    const copy=world({saved:structuredClone(g.snapshot())})
    assert(!copy.reload&&copy.loaded.courier===9)
    advance(g,.82,{},fps)
    assert.equal(g.loaded.courier,10)
    assert.equal(g.bag.ammo,359)
    checkCounts(g);checkCounts(copy)
  }
})
test('refill choreography releases one hand and settles into the same rest pose',()=>{
  const zero=reloadMotion()
  assert.deepEqual(reloadMotion(1),zero)
  assert.equal(reloadMotion(.33).travel,1)
  assert.equal(reloadMotion(.54).clasp,1)
  for(let i=0;i<=180;i++)for(const n of Object.values(reloadMotion(i/180)))assert(n>=0&&n<=1)
})
