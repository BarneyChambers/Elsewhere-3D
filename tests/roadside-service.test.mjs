import {test} from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input,fillPockets} from './fixture.mjs'
import {vehicleFit} from '../src/vehicle-surface.js'
import {clipWheel,restoreTyre,worstTyre,flatCount} from '../src/tyre-condition.js'
import {roadSamples} from '../src/road-grip.js'
import {salvageWheel,nearbyWreck,toggleTelemetry} from '../src/motor-service.js'
import {swingMirror} from '../src/pendant.js'
import {gearStrip,tyreIndicator,wheelDisplay} from '../src/motor-dash.js'
import {paceWindow} from '../src/pace-window.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'

const fit=vehicleFit[0]
function car(speed=0,pole){
  const g=world({mode:'explore'},flat(0,0,pole===undefined?[]:[{a:[pole,-10],b:[pole,-10.1],h:4,r:.14,y:0}]))
  for(let i=1;i<=4;i++)g.integrate(flat(0,-i))
  const v={id:'my',model:0,p:[0,0],y:0,yaw:0,u:[0,-1],v:speed,hp:100,fuel:100}
  g.vehicles.my=v;g.driving=v.id;g.reindex();g.bag={};g.equip={}
  const boot=g.cache['boot/my']={}
  const sounds=[]
  g.sound=key=>sounds.push(key)
  const step=(hz,keys)=>{
    g.time+=1/hz;g.tick++;g.motor({...input,...keys},1/hz)
  }
  return {g,v,step,sounds,boot}
}

test('only a hard corner strike punctures the tyre on the side of contact',()=>{
  for(const side of [-1,0,1]){
    const {v,step,sounds}=car(18,.65*side)
    for(let j=0;j<38;j++)step(60)
    assert.ok(sounds.includes('crash')&&v.hp<98)
    assert.equal(flatCount(v),Math.abs(side))
    assert.equal(worstTyre(v),side<0?2:side>0?3:-1)
  }
  const v={}
  assert.equal(clipWheel(v,fit,1.2,.8,7),-1)
  assert.equal(clipWheel(v,fit,-1.2,-.8,15),0)
  assert.equal(clipWheel(v,fit,-1.2,-.8,15),-1)
  assert.equal(v.flats[0],1)
  assert.ok(restoreTyre(v,0))
  assert.equal(v.flats,undefined)
})

test('a puncture lowers the loaded corner, without changing terrain grade or the opposite tyre',()=>{
  const {v,g}=car()
  const before=roadSamples(g,v,fit)
  clipWheel(v,fit,1.2,-.8,19)
  const after=roadSamples(g,v,fit)
  assert.ok(after.ridePitch<after.pitch&&after.rideBank<after.bank&&after.rideGround<after.ground)
  for(const key of ['pitch','bank','ground'])assert.equal(after[key],before[key])
  for(const i of [0,1,3])assert.equal(after.patch[i],before.patch[i])
  assert.ok(after.patch[2].grip<before.patch[2].grip&&after.patch[2].drag>before.patch[2].drag)
})

test('punctures deflate in simulation time and pull towards the flat across frame rates',()=>{
  for(const hz of [30,60,144]){
    for(const side of [-1,1]){
      const {v,step,sounds}=car()
      clipWheel(v,fit,1.2,side*.82,11)
      for(let j=0;j<5*hz;j++)step(hz,{w:true})
      assert.ok(sounds.includes('flatBeat'))
      assert.ok(v.p[0]*side>.5)
      assert.ok(v.flats[worstTyre(v)]>.99)
      assert.ok(Math.abs(v.v*3.6-76)<1)
    }
  }
})

test('snow chains shorten a stop on snow and cost grip on dry roads',()=>{
  for(const hz of [30,60,144]){
    const stop=(snow,chains)=>{
      const {v,g,step}=car(18)
      v.chains=chains;g.packSnow=snow
      for(let i=0;v.v>.1&&i<4*hz;i++)step(hz,{s:true})
      assert.ok(v.v<=.1)
      return -v.p[1]
    }
    assert.ok(stop(1,false)-stop(1,true)>4.8)
    assert.ok(stop(0,true)-stop(0,false)>1)
  }
})

test('stopped service spends exactly one part on the worst flat and rejects wrong or moving boots',()=>{
  const {v,g,boot}=car()
  v.flats=[.2,0,.87,0];v.hp=42
  boot.spare=2;boot.service=1
  const f=g.bootSource()
  v.v=2
  assert.equal(g.serviceVehicle('spare',f),false)
  v.v=0
  assert.equal(g.serviceVehicle('spare',{...f,id:'boot/other'}),false)
  assert.ok(g.serviceVehicle('spare',f))
  assert.deepEqual(v.flats,[.2,0,0,0])
  assert.equal(boot.spare,1);assert.equal(v.hp,42)
  assert.ok(g.serviceVehicle('service',f))
  assert.equal(v.hp,87);assert.equal(v.flats,undefined)
  assert.equal(g.serviceVehicle('spare',f),false);assert.equal(boot.spare,1)
})

test('one displayed contact and one spare cover both old slots on a centre hub',()=>{
  for(const [left,right] of [[.93,0],[0,.93],[.27,.93],[1,.71]]){
    const {g,v}=car()
    delete g.vehicles.my
    Object.assign(v,orderVehicle(buildOrder('Ridge','trike',2)),{flats:[0,0,left,right],flex:[0,0,.02,.02],
      supported:[.23,.23,.27,.27],corner:0,accel:0})
    g.vehicles[v.id]=v;g.driving=v.id;g.reindex()
    const boot=g.cache['boot/'+v.id]={spare:2}
    const label=left===1?'F flat':'F low'
    assert.equal(flatCount(v),1)
    const html=wheelDisplay(v),service=gearStrip(g,v,boot)
    assert.equal(html.match(/patchReadout/g).length,3)
    assert(html.includes('soft"><strong>F</strong><span>54%</span>')&&html.includes('+20 mm'))
    assert(tyreIndicator(v).includes(label))
    assert(service.includes('Front · '+(left===1?0:7)+'%')&&!/Front (left|right)/.test(service))
    assert.equal(paceWindow(g,v,{kph:110}).limits[0].reason,label)
    assert.deepEqual(v.flats,[0,0,left,right])
    const messages=[]
    g.message=s=>messages.push(s)
    assert.ok(g.serviceVehicle('spare',g.bootSource()))
    assert.equal(boot.spare,1)
    assert.equal(v.flats,undefined)
    assert.equal(messages.at(-1),'Front tyre replaced')
    assert.equal(tyreIndicator(v),'')
    assert(!wheelDisplay(v).includes('soft'))
  }
  const {v}=car()
  v.flats=[0,0,.74,1]
  assert.equal(flatCount(v),2)
  assert(tyreIndicator(v).includes('FR flat'))
  assert(restoreTyre(v,3))
  assert(tyreIndicator(v).includes('FL low'))
})

test('mirror swaps return the old charm once and a full car cannot swallow the removed part',()=>{
  const {v,g,boot}=car()
  const f=g.bootSource()
  Object.assign(boot,{dice:1,pine:1,eightball:1})
  const use=id=>g.serviceVehicle(id,f)
  assert.ok(use('dice'));assert.equal(v.charm,'dice')
  assert.ok(use('pine'));assert.equal(boot.dice,1);assert.equal(v.charm,'pine')
  assert.ok(use('pine'));assert.equal(boot.pine,1);assert.equal(v.charm,undefined)
  assert.ok(use('eightball'));assert.equal(v.charm,'eightball')
  boot.scrap=300;fillPockets(g)
  assert.equal(use('eightball'),false)
  assert.equal(v.charm,'eightball');assert.ok(!boot.eightball&&!g.bag.eightball)
  delete boot.scrap
  assert.ok(use('eightball'));assert.equal(boot.eightball,1)
})

test('motion of the mirror is bounded, turns against acceleration and damps at rest',()=>{
  for(const hz of [20,60,144]){
    const v={charm:'dice',accel:10,corner:-16}
    for(let i=0;i<hz;i++)swingMirror(v,1/hz)
    assert.ok(v.swing.x<-.35&&v.swing.z>.45)
    assert.ok(v.swing.x>=-.694&&v.swing.z<=.83)
    v.accel=v.corner=0
    for(let i=0;i<6*hz;i++)swingMirror(v,1/hz)
    for(const value of Object.values(v.swing))assert.ok(Math.abs(value)<.003)
  }
})

test('studying and toggling wheel loads replaces stale instrument notices only',()=>{
  const {g}=car()
  g.mode='survival'
  g.message('Automatic transmission',1.55,'gearbox')
  assert.equal(toggleTelemetry(g),false)
  assert.match(g.messages.at(-1).text,/handbook/)
  g.bag.handbook=1
  for(const state of ['on','off','on']){
    assert(toggleTelemetry(g))
    const notes=g.messages.map(m=>m.text)
    assert.deepEqual(notes.filter(s=>/handbook|Wheel instruments/.test(s)),['Wheel instruments '+state])
    assert(notes.includes('Automatic transmission'))
  }
})

test('vehicle fittings, wax, pressures and readouts persist across a rolling save',()=>{
  const {v,g,boot,step,sounds}=car()
  const f=g.bootSource()
  g.mode='survival'
  assert.equal(toggleTelemetry(g),false)
  v.dirt=[.7,0,0,0];v.flats=[0,.4,0,0]
  for(const id of ['airhorn','chains','handbook','pine','wax']){
    boot[id]=1;assert.ok(g.serviceVehicle(id,f),id)
  }
  assert.equal(boot.handbook,1)
  assert.equal(v.dirt,undefined);assert.equal(v.wax,8000)
  g.signal();g.signal()
  const heard=g.horde.sounds.events.filter(e=>e.radius===186)
  assert.equal(heard.length,1)
  assert.equal(heard[0].vehicle,g.driving)
  assert.equal(heard[0].propagates,true)
  assert.equal(heard[0].until,g.time+5)
  assert.deepEqual(sounds.filter(id=>id==='airhorn'),['airhorn'])
  for(let i=0;i<60;i++)step(60,{w:true})
  assert.ok(v.wax<8000&&v.wax>7980)
  const saved=structuredClone(g.snapshot()),back=world({saved})
  assert.ok(back.telemetryKnown&&back.telemetry)
  for(const key of ['wax','airhorn','chains','flats','charm'])assert.deepEqual(back.vehicles.my[key],v[key])
  saved.vehicles.my.flats={};saved.vehicles.my.charm='wrong'
  const bad=world({saved})
  assert.equal(bad.vehicles.my.flats,undefined)
  assert.equal(bad.vehicles.my.charm,undefined)
})

test('a reachable wreck yields one wheel across reloads, requires the jack and honours pack limits',()=>{
  const t=flat()
  t.wrecks=[{id:'wreck',p:[2,0],u:[0,-1],y:0,model:2}]
  const g=world({mode:'explore'},t)
  g.equip={};g.bag={}
  assert.equal(nearbyWreck(g)?.id,'wreck')
  assert.equal(salvageWheel(g),false)
  g.bag={jack:1,radio:119}
  assert.equal(salvageWheel(g),false)
  delete g.bag.radio
  assert.equal(salvageWheel(g,'wrong'),false)
  g.use('jack')
  assert.equal(g.bag.spare,1)
  const back=world({saved:structuredClone(g.snapshot())},t)
  assert.equal(salvageWheel(back,'wreck'),false)
  assert.equal(back.bag.spare,1)
  assert.equal(back.bag.jack,1)
})
