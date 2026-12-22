import {test} from 'node:test'
import assert from 'node:assert/strict'
import {padValues,DriverInput,driveControls} from '../src/drive-input.js'
import {resetCar} from '../src/car-impact.js'
import {cars} from '../src/car-models.js'
import {world,flat} from './fixture.mjs'
import {shiftGear,shiftHint} from '../src/gearbox.js'
import {range} from '../src/range.js'
function road(model=0,speed=0){
  const g=world({mode:'explore'}),sounds=[]
  for(let j=1;j<16;j++)g.integrate(flat(0,-j))
  const v=g.vehicles.a={id:'a',p:[0,0],yaw:0,u:[0,-1],y:0,v:speed,fuel:100,hp:100,model,modified:true}
  g.driving='a';g.reindex();g.sound=k=>sounds.push(k)
  const go=(s,key={},hz=60,cb)=>{for(let j=0;j<Math.round(s*hz);j++){
    g.time+=1/hz;g.motor(key,1/hz);cb?.(g,v)
  }}
  return {g,v,sounds,go}
}

test('changing transmission replaces only its own notice, even with other messages in between',()=>{
  const {g}=road()
  g.message('Read the handbook')
  assert(shiftGear(g))
  g.time++
  g.message('Turn right')
  assert(shiftGear(g))
  assert.deepEqual(g.messages.map(m=>m.text),['Read the handbook','Turn right','Automatic transmission'])
  assert(shiftGear(g))
  assert.deepEqual(g.messages.map(m=>m.text),['Read the handbook','Turn right','Manual · Shift with the gear keys or scroll'])
  g.clearMessage('gearbox')
  assert.deepEqual(g.messages.map(m=>m.text),['Read the handbook','Turn right'])
})

test('economy hatchbacks still have gears in reserve at 107 km/h and reach highway speed on worn asphalt',()=>{
  for(const [i,variant] of [59,69,79,89,99].entries()){
    const {model,name}=range[variant]
    const {v,g,go}=road(model)
    for(const d of g.space.sectors.values())d.roads.push({
      tags:{highway:'primary'},p:[[0,64],[0,-2048]],roadSurface:'worn_asphalt'
    })
    v.variant=variant
    v.hp=97
    const manual=i%2===1
    if(manual)shiftGear(g)
    let cruise,sixth
    go(38,{w:true},60,()=>{
      if(manual&&shiftHint(v)==='Shift up')shiftGear(g,1)
      if(!sixth&&v.gear===6)sixth=g.speed*3.6
      if(!cruise&&g.speed*3.6>=107)cruise={gear:v.gear,rpm:v.rpm}
    })
    assert.equal(v.roadLabel,'Worn asphalt')
    assert.ok(cruise?.gear===4&&cruise.rpm<6000,name+' at 107 km/h '+JSON.stringify(cruise))
    assert.ok(sixth>140&&sixth<156,name+' entered sixth at '+sixth)
    assert.equal(v.gear,6)
    assert.ok(g.speed*3.6>170&&g.speed*3.6<190,name+' reached '+g.speed*3.6)
  }
})

test('each manual box holds first at the limiter and reaches road speed on the indicated shifts',()=>{
  const limits=[191,185,143,163]
  for(let k=0;k<4;k++)for(const hz of [30,144]){
    const {v,g,go,sounds}=road(k)
    assert(shiftGear(g));go(3,{w:true},hz)
    assert.equal(v.gear,1);assert(v.v<cars[k].max*.23&&v.rpm<=6710)
    assert.equal(shiftHint(v),'Shift up')
    go(32,{w:true},hz,()=>{if(shiftHint(v)==='Shift up')shiftGear(g,1)})
    assert.equal(v.gear,6);assert.equal(sounds.filter(x=>x==='shift').length,5)
    assert(Math.abs(v.v*3.6-limits[k])<3)
    assert.equal(shiftGear(g,1),false)
    v.v=v.speedLimit*.94 // overrun on a long descent, past fifth even in the van
    assert.equal(shiftGear(g,-1),false)
    assert.match(g.messages.at(-1).text,/Too fast/)
    assert(shiftGear(g));assert(!v.manual)
  }
})
test('both sides of the clutch handoff survive a round trip with no repeated sound',()=>{
  const {v,g,go,sounds}=road(1)
  assert(shiftGear(g))
  go(.65,{w:true});assert(shiftGear(g,1))
  assert(!shiftGear(g,1));go(.1,{w:true})
  assert.equal(v.gear,1)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const copy=world({saved}),events=[]
  copy.sound=k=>events.push(k)
  for(let i=0;i<32;i++){
    go(1/60,{w:true});copy.time+=1/60;copy.motor({w:true},1/60)
  }
  assert.equal(v.manual,2);assert.equal(copy.vehicles.a.gear,2)
  assert(Math.abs(copy.vehicles.a.v-v.v)<.001)
  assert.deepEqual(events,sounds)
  resetCar(v);assert.equal(v.manual,1);assert(!v.nextGear)
})
test('overrun slows a car more in a low ratio, tall starts pull less and reverse retains its own ratio',()=>{
  const low=road(0,9),high=road(0,9)
  for(const [i,{v,go}] of [low,high].entries()){
    v.manual=i?5:1
    go(.83)
    assert(!v.brake)
  }
  assert(low.v.v<high.v.v-.72)
  const {v,g,go}=road()
  v.manual=5
  go(.81,{w:true});assert.equal(shiftHint(v),'Shift down')
  assert(v.v<2.1)
  go(2.45,{s:true})
  assert(v.v<-.22&&v.gear===-1&&!shiftGear(g,1))
  go(3,{w:true})
  assert(v.v>0&&v.gear===5)
})
const pad=()=>({mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))})
test('standard pad axes have dead zones and graded steering, throttle and braking',()=>{
  const p=pad();p.axes[0]=-.141;p.buttons[7].value=.027
  assert(!padValues(p).used)
  p.axes[0]=-.61;p.buttons[7].value=.42
  const stick=padValues(p)
  assert(stick.steer<-.29&&stick.steer>-.46&&stick.gas>.35&&stick.gas<.43)
  const c=driveControls({w:true,pad:stick})
  assert(c.steer===stick.steer&&c.gas===1)
  const half=road(0,19),full=road(0,19)
  p.buttons[7].value=0;p.buttons[6].value=.44;p.axes[0]=0
  half.go(.78,{pad:padValues(p)});full.go(.78,{s:true})
  assert(half.v.v>full.v.v+2&&half.v.brake&&half.v.v<17)
})
test('held buttons cannot cycle a view or gear on reconnect, change of car or repeated frames',()=>{
  const p=pad(),driver=new DriverInput()
  const read=car=>driver.poll([null,p],car||1)
  p.buttons[5].pressed=true
  assert(!read().shift);p.buttons[5].pressed=false;read()
  p.buttons[5].pressed=true
  assert.equal(read().shift,1);assert(!read().shift)
  assert(!driver.poll([],1));assert(!read().shift)
  assert(!read(2).shift)
  p.mapping='';assert(!read(2))
  p.mapping='standard';p.buttons[5].pressed=false
  const second=pad();driver.poll([p,null,second],2)
  second.buttons[7].value=.88
  assert(driver.poll([p,null,second],2).gas>.85)
})
test('a controller replaced at the same index between polls needs a fresh press',()=>{
  const p=pad(),driver=new DriverInput()
  const poll=()=>driver.poll([p],1)
  poll()
  p.buttons[5].pressed=true
  driver.deviceChanged(0)
  assert(!poll().shift)
  p.buttons[5].pressed=false
  poll()
  p.buttons[5].pressed=true
  driver.deviceChanged(1)
  assert.equal(poll().shift,1)
  assert(!poll().shift)
})
test('wheel input builds a notch from small trackpad deltas and ignores momentum and zoom shortcuts',()=>{
  const d=new DriverInput()
  const wheel=(timeStamp,deltaY,mods)=>d.notch({deltaY,timeStamp,...mods})
  assert(!wheel(1200,-9));assert(!wheel(1212,-12));assert.equal(wheel(1225,-14),1)
  assert(!wheel(1237,-56));assert(!wheel(1567,80,{ctrlKey:true}))
  assert.equal(wheel(1772,3,{deltaMode:1}),-1)
})
