import assert from 'node:assert/strict'
import test from 'node:test'
import {OrthographicCamera,Vector3} from 'three'
import {advance,input,world} from './fixture.mjs'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan,footprint} from '../src/coach/plan.js'
import {handling} from '../src/tuning.js'
import {resetCar} from '../src/car-impact.js'
import {restAngle} from '../src/cycles/balance.js'
import {settleBike} from '../src/cycles/contact.js'
import {facing,turn} from '../src/geo.js'
import {beginDrive,crashes} from '../src/crash/record.js'
import {describe,marks,reelSummary,sample} from '../src/crash/playback.js'
import {frameCamera,startAngle} from '../src/crash/camera.js'
import {lineCamera,linePoses,timeline,stepTime} from '../src/crash/lineup.js'
import {readReplay} from '../src/crash/stage.js'
import {motorAction,motorPanel} from '../src/motor-panel.js'
import {readSetup,testStrip} from '../src/crash/workshop.js'
import {runTrial,standardTrial,validTrial} from '../src/crash/trial.js'

function place(g,key,id=key,z=-10){
  const bike={...orderVehicle(buildOrder('Contact',key),id),u:[0,-1],p:[0,z],y:0,yaw:0,v:0,fuel:80,hp:100}
  g.vehicles[bike.id]=bike
  g.reindex()
  return bike
}
function start(key='superbike'){
  const g=world({mode:'explore'})
  const a=g.vehicles.car={id:'car',model:0,p:[0,0],u:[0,-1],y:0,yaw:0,v:22,hp:100,fuel:75}
  g.driving=a.id
  return {g,a,b:place(g,key)}
}
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)

test('the recorder samples real substeps from approach to landing and rest at different display rates',()=>{
  for(const hz of [15,60,144]){
    const {g,a,b}=start()
    g.cache['boot/'+b.id]={water:6}
    advance(g,3,{},hz)
    const list=crashes(g)
    assert.equal(list.length,1)
    const [q]=list
    assert.equal(q.ended,'At rest')
    assert.equal(q.car.id,a.id)
    assert.equal(q.bike.id,b.id)
    assert.equal(q.bike.loaded,true)
    assert.ok(q.kg>coachPlan(b).kg)
    assert.ok(q.landing>0&&q.end>q.landing)
    assert.deepEqual(marks(q).map(m=>m[0]),['Approach','Impact','Landing','At rest'])
    const pre=sample(q,-100),hit=sample(q,0),landed=sample(q,q.landing),end=sample(q,100)
    assert.ok(pre.t<0&&pre.t>=-1)
    assert.deepEqual(pre.bike.p,hit.bike.p)
    assert.equal(hit.bike.hp,100)
    assert.equal(hit.bike.speed,0)
    assert.ok(hit.car.speed>20&&landed.bike.speed>3&&landed.bike.hp<100)
    assert.equal(describe(q,q.landing),'Landing')
    assert.equal(end.bike.speed,0)
    assert.equal(end.bike.hp,b.hp)
    assert.deepEqual(end.bike.p,b.p)
    assert.ok(end.metres>9&&end.bike.tip===b.tip)
    const r=reelSummary(q)
    assert.ok(r.incoming>r.after&&r.retained>.7&&r.retained<1)
    assert.ok(q.frames.every((f,i)=>!i||f.t>q.frames[i-1].t&&f.metres>=q.frames[i-1].metres))
  }
})

test('a bike unseen before the strike has the same first pose as one already rendered on a hill',()=>{
  for(const down of [true,false]){
    const {g,b}=start(),plan=coachPlan(b)
    g.space.height=g.space.ground=q=>-q[1]*.13
    b.y=1.3
    if(down)b.tip=restAngle(plan,1)
    g.reindex()
    const expected={...b}
    settleBike(g.space,expected,plan)
    advance(g,1)
    const first=crashes(g)[0].contact.bike
    for(const name of ['tip','pitch','bank','ride'])close(first[name],expected[name]||0)
  }
})

test('observed speed follows a bike being pushed even before it can slide freely',()=>{
  const {g,a,b}=start()
  a.v=0
  b.p=[0,-(handling(a).halfLength||2.164)-footprint(b).w*.5-.061]
  g.reindex()
  advance(g,1,{w:true})
  const {frames}=crashes(g)[0]
  let counted=0
  for(const [i,f] of frames.entries()){
    if(f.t<.24||f.t>.57)continue
    const last=frames[i-1]
    assert(f.bike.speed>1)
    close(f.bike.speed,(f.metres-last.metres)/(f.t-last.t))
    counted++
  }
  assert(counted>6)
})

test('history stays local, survives further driving and admits no new contact on a projected input copy',()=>{
  const {g,a,b}=start()
  advance(g,2.6)
  const [q]=crashes(g),before=structuredClone(q)
  assert.ok(!JSON.stringify(g.snapshot()).includes('landing"'))
  const another=world({mode:'explore'})
  assert.deepEqual(crashes(another),[])
  assert.ok(!beginDrive({...g,benchmark:true},a,.02,.005))
  assert.ok(!beginDrive({...g,serverReplica:true},a,.02,.005))
  assert.ok(!beginDrive({...g,driveLoads:new Map()},a,.02,.005))
  assert.ok(!beginDrive({...g,coopWorld:{}},a,.02,.005))
  assert.ok(!beginDrive({...g,roadSeat:'guest'},a,.02,.005))
  a.dents=[1,0,0,0];a.finish=2;b.hp=0;b.p[0]+=5
  advance(g,.8)
  assert.deepEqual(q,before)
  const left=sample(q,q.end)
  left.car.p[0]+=18
  assert.deepEqual(q,before)
})

test('observing the tail of a crash keeps working when the driver gets out',()=>{
  const {g,a,b}=start('citybike')
  advance(g,.5)
  assert.ok(b.rolling)
  a.v=0;g.driving=null;g.p=[10,0]
  advance(g,2.6)
  const [cut]=crashes(g)
  assert.equal(cut.ended,'At rest')
  assert.deepEqual(sample(cut,cut.end).bike.p,b.p)
  assert.equal(crashes(g).length,1)
})

test('changing to a bicycle on a slope still records the parked car and the last metres of a slide',()=>{
  const {g,a,b}=start('sidecar')
  g.space.height=g.space.ground=q=>.1*q[1]
  b.y=-1
  const next=place(g,'citybike','next',8)
  next.y=.8
  advance(g,.5)
  const [cut]=crashes(g)
  assert(b.rolling&&!cut.ended)
  const before=cut.metres
  resetCar(a)
  g.driving=next.id
  g.p=next.p.slice();g.y=next.y
  advance(g,5)
  assert.equal(cut.ended,'At rest')
  assert.ok(cut.metres>before)
  const end=sample(cut,cut.end)
  assert.deepEqual(end.bike.p,b.p)
  close(end.bike.speed,0)
  // Recoil turns the car slightly across the grade.
  close(end.car.pitch,Math.atan(.1*a.u[1]))
  assert.equal(crashes(g).length,1)
})

test('a move to a new town ends an in-progress replay at the last observed sample',()=>{
  const {g}=start()
  advance(g,.5)
  const [cut]=crashes(g)
  assert.ok(!cut.ended)
  const old=structuredClone(cut.frames)
  g.relocate({town:'Another town',centre:[0,0],p:[0,0],yaw:0})
  assert.equal(cut.ended,'Interrupted')
  assert.deepEqual(cut.frames,old)
})

test('bounded records retain three recent independent hits and never sweep across a move between them',()=>{
  const {g,a}=start()
  for(let i=0;i<5;i++){
    if(i){
      g.vehicles={car:a}
      Object.assign(a,{p:[0,0],v:22,u:[0,-1],yaw:0,lateral:0,spin:0})
      place(g,'citybike','bike'+i)
    }
    advance(g,2.5)
    assert.equal(crashes(g).length,Math.min(i+1,3))
    const [cut]=crashes(g)
    assert.equal(cut.ended,'At rest')
    assert.ok(cut.frames.length<=395)
    assert.deepEqual(sample(cut,-5).car.p,[0,0])
  }
  assert.deepEqual(crashes(g).map(q=>q.bike.id.split('~')[0]),['bike4','bike3','bike2'])
})

test('the two grazing positions leave ten centimetres of overlap even on a crosswise bike or asymmetric outfit',()=>{
  for(const offset of ['left','right']){
    const item={name:'offset',value:offset}
    assert.equal(readSetup({querySelectorAll:()=>[item]}).offset,offset)
    const sign=offset==='left'?-1:1
    for(const [bike,angle,speed] of [['citybike',0,40],['superbike',90,120],['sidecar',-45,-40],['sidecar',180,80]]){
      const cut=runTrial({...standardTrial,bike,offset,angle,speed})
      assert.ok(cut?.metres>0&&cut.ended==='At rest')
      const {bike:b,car:a}=sample(cut,0)
      const {w,d,offset:chair=0}=footprint(b)
      const edge=sign*(b.x-b.u[1]*chair)-.5*(w*Math.abs(b.u[0])+d*Math.abs(b.u[1]))
      close(footprint(a).d*.5-.066-edge,.1)
    }
  }
  assert.ok(!validTrial({...standardTrial,offset:'outside'}))
})

test('the first post-impact split distinguishes bicycle, motorcycle and sidecar',()=>{
  const cuts=['citybike','superbike','sidecar'].map(bike=>runTrial({...standardTrial,bike}))
  const [b,m,s]=cuts,rows=cuts.map(reelSummary)
  assert.ok(b.kg<m.kg&&m.kg<s.kg)
  assert.ok(rows[0].retained>rows[1].retained&&rows[1].retained>rows[2].retained)
  assert.ok(b.landing&&m.landing&&!s.landing&&s.end>5&&s.ended==='At rest')
  assert.ok(sample(s,s.end).bike.tip===0)
  assert.ok(b.metres>m.metres)
  assert.deepEqual(runTrial(),m)
  const [dry,wet,snow,gravel,dirt]=[0,1,2,3,4].map(road=>runTrial({...standardTrial,road}))
  assert.ok(dirt.metres<gravel.metres&&gravel.metres<dry.metres&&dry.metres<wet.metres&&wet.metres<snow.metres)
})

test('loose frames follow grade and crossfall, and the strip records the actual local ground plane',()=>{
  const [level,up,down,steeper,descent,left,right]=[0,1,2,3,4,5,6].map(grade=>runTrial({...standardTrial,grade}))
  assert.ok(steeper.metres<up.metres&&up.metres<level.metres&&level.metres<down.metres&&down.metres<descent.metres)
  assert.ok(left.x<level.x&&level.x<right.x)
  close(descent.slope[1],.16)
  close(left.slope[0],.08)
  const long=runTrial({...standardTrial,bike:'sidecar',grade:4,road:1,angle:90})
  assert.equal(long.ended,'At rest')
  assert.ok(long.end>12&&long.metres>95&&sample(long,long.end).bike.speed===0)
  assert.ok(!validTrial({...standardTrial,grade:7}))
})

function onSlope(key,rise,bank=0,reverse=false,lift=0){
  const {g,a,b}=start(key)
  g.space.height=g.space.ground=([x,z])=>x*bank-z*rise
  if(reverse){
    a.v=-11;g.wet=1
    b.p=[0,10];b.yaw=.4;b.u=facing(b.yaw)
  }
  b.y=g.space.height(b.p)+lift
  settleBike(g.space,b,coachPlan(b))
  g.reindex()
  return {g,a,b}
}

test('a descending bumper hits low frames but does not reach through to another floor',()=>{
  for(const key of ['dragbike','retrogrid','trials','boardtrack','speedway','flatbike','boxer','trialcycle']){
    const {g,b}=onSlope(key,-.16)
    advance(g,.65)
    assert.ok(crashes(g)[0]?.bike.id===b.id&&b.rolling,key)
  }
  for(const lift of [-4,4]){
    const {g,b}=onSlope('dragbike',-.16,0,false,lift)
    advance(g,1)
    assert.equal(crashes(g).length,0)
    assert.deepEqual(b.p,[0,-10])
  }
})

test('a wheel catching the fallen bike again in reverse yields a single replay with its true stopping point',()=>{
  let first
  for(const hz of [30,60,120]){
    const {g,b}=onSlope('superbike',-.1,.06,true)
    for(let i=0;i<hz*3;i++){
      g.time+=1/hz;g.tick++;g.motor(input,1/hz)
    }
    const [cut]=crashes(g)
    assert.equal(crashes(g).length,1)
    assert.equal(cut.ended,'At rest')
    assert.ok(cut.end>1.6&&cut.frames.length<Math.ceil((cut.end+1)*30)+6)
    assert.deepEqual(sample(cut,cut.end).bike.p,b.p)
    if(first)assert.deepEqual(b.p,first)
    first=b.p
  }
})

test('sampling goes around the near side of a heading seam and brackets a contact within one frame',()=>{
  const cut=runTrial({...standardTrial,speed:-40,offset:.54,angle:90})
  const f=cut.frames,i=f.indexOf(cut.contact)
  f[i].bike.yaw=Math.PI-.1;f[i+1].bike.yaw=-Math.PI+.1
  const p=sample(cut,f[i+1].t/2)
  close(turn(p.bike.yaw,Math.PI),0)
  assert.ok(p.bike.speed>0&&p.car.speed<cut.contact.car.speed)
  close(p.bike.u[1],facing(Math.PI)[1])
})

test('the screen ruler and model centres agree in every view at city-scale coordinates',()=>{
  const cut=runTrial({...standardTrial,bike:'sidecar'})
  const x=8221257.9,z=-12566063.7
  const all=new Set(cut.frames.flatMap(f=>[f.car,f.bike]))
  for(const v of all){v.x+=x;v.z+=z}
  cut.point[0]+=x;cut.point[1]+=z
  for(const mode of ['Car','Bike','Pair','Track'])for(const [w,h] of [[305,684],[920,315]]){
    const camera=new OrthographicCamera(-1,1,1,-1,.1,1280),pose=sample(cut,cut.end)
    const {project,scale}=frameCamera(camera,cut,pose,w,h,{angle:startAngle(cut),pitch:.4,mode})
    assert.ok(Number.isFinite(scale)&&scale>0)
    for(const v of [pose.car,pose.bike]){
      const [u,b]=project(v.x,v.y,v.z)
      const pixel=new Vector3(v.x-cut.point[0],v.y-cut.contact.bike.y,v.z-cut.point[1]).project(camera)
      close(u,(pixel.x+1)*w/2)
      close(b,(pixel.y+1)*h/2)
      if(mode==='Pair'||mode==='Track')assert.ok(u>0&&u<w&&b>0&&b<h)
    }
  }
})
test('simultaneous views share contact time and distance scale while each run stops independently',()=>{
  const cuts=['superbike','citybike','sidecar'].map(bike=>runTrial({...standardTrial,bike,grade:4,road:2}))
  const before=structuredClone(cuts)
  const group=timeline(cuts)
  assert.equal(group.end,cuts[2].end)
  assert.equal(group.metres,cuts[2].metres)
  assert.deepEqual(group.jumps.map(e=>e[0]),['Approach','Impact','First landing','1 second','Last stop'])
  assert.deepEqual(timeline([cuts[0]]).jumps,marks(cuts[0]))
  const first=stepTime(group.times,0,true)
  assert.ok(first>0&&first<.01)
  assert.equal(stepTime(group.times,first,false),0)
  assert.equal(stepTime(group.times,group.end,true),group.end)
  assert.equal(stepTime(group.times,group.from,false),group.from)
  const rows=linePoses(cuts,group.end*.8)
  assert.equal(rows[0].metres,cuts[0].metres)
  assert.equal(rows[0].bike.speed,0)
  assert.ok(rows[2].bike.speed>0&&rows[2].metres<cuts[2].metres)
  const reverse=runTrial({...standardTrial,speed:-40})
  close(Math.abs(linePoses([reverse],0)[0].bike.yaw),Math.PI)
  assert.deepEqual(cuts,before)
})

test('all comparison lanes project onto the correct centres through rotation and vertical stacking',()=>{
  const list=['superbike','superbike','sidecar'].map(bike=>runTrial({...standardTrial,bike}))
  const rows=linePoses(list,.24)
  for(const [w,h] of [[960,340],[301,400]])for(const angle of [-2.64,.26,1.46]){
    const camera=new OrthographicCamera(-1,1,1,-1,.1,1280),stacked=w<488
    const {scale}=lineCamera(camera,rows,w,h,angle,.56,stacked)
    assert.ok(Number.isFinite(scale)&&scale>0)
    for(const [i,{origin,cx,cy}] of rows.entries()){
      const p=origin.clone().project(camera)
      close((1+p.x)*w/2,cx);close((1+p.y)*h/2,cy)
      assert.equal(Math.floor(stacked?(h-cy)*3/h:cx*3/w),i)
    }
  }
})

test('opening the garage while an async replay frame is in flight leaves the shared pixel pack buffer free',async()=>{
  let bound=false,complete
  const raw={PIXEL_PACK_BUFFER:35051,bindBuffer(key,b){assert.equal(key,this.PIXEL_PACK_BUFFER);bound=!!b}}
  const gl={getContext:()=>raw,readRenderTargetPixelsAsync(t,x,y,w,h,out){
    raw.bindBuffer(raw.PIXEL_PACK_BUFFER,{})
    return new Promise(resolve=>{complete=()=>resolve(out)})
  }}
  const data=new Uint8Array(4)
  const read=readReplay(gl,{},1,1,data)
  assert.equal(bound,false)
  complete()
  assert.equal(await read,data)
  gl.readRenderTargetPixelsAsync=()=>{bound=true;throw new Error('lost')}
  assert.throws(()=>readReplay(gl,{},1,1,data),/lost/)
  assert.equal(bound,false)
})

test('strip and comparison use clean copies in the journal and leave the driver, the catalogue and real replay intact',()=>{
  const {g,a}=start()
  advance(g,2.8)
  const app={panelId:'journal',group:'Cars',game:g},cuts=structuredClone(crashes(g))
  const open=()=>motorPanel(app,g)
  const before=structuredClone(g.snapshot())
  const index=open()
  assert.match(index,/Impact replay/)
  assert.match(index,/Impact tests/)
  motorAction(app,'strip',open)
  assert.ok(open().includes('Compare three'))
  assert.equal(app.motors.trials[0].car.id,a.id)
  assert.ok(testStrip(app.motors,'three',standardTrial))
  assert.equal(app.motors.trials.length,3)
  motorAction(app,'replay2',open)
  assert.ok(open().includes('Touring sidecar'))
  motorAction(app,'done',open)
  assert.equal(open(),index)
  assert.deepEqual(crashes(g),cuts)
  assert.deepEqual(g.snapshot(),before)
  assert.ok(!validTrial({...standardTrial,car:'__proto__'}))
  assert.ok(!validTrial({...standardTrial,angle:NaN}))
  assert.ok(!validTrial({...standardTrial,speed:0}))
  assert.ok(!validTrial({...standardTrial,bike:'current'},a))
  assert.doesNotMatch(motorPanel({online:{}},g),/Impact (tests|replay)/)
})
