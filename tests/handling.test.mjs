import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input} from './fixture.mjs'
import {trackDrive,driveReadout,restoreRuns} from '../src/road-tests.js'
import {fitSetup,setups,handling,setupName} from '../src/tuning.js'
import {fitHandling} from '../src/garage.js'
import {roadTest} from '../src/handling-run.js'
import {benchCommand} from '../src/workshop.js'
import {cars} from '../src/car-models.js'
import {dist} from '../src/geo.js'

function prepare(model,steps){
  const g=world({mode:'explore'})
  for(let x=-2;x<=2;x++)for(let y=-4;y<=1;y++)if(x||y)g.integrate(flat(x,y))
  const v=g.vehicles.test={id:'test',model,y:0,p:[0,0],u:[0,-1],yaw:0,hp:100,fuel:100,v:0,modified:true}
  g.driving=v.id;g.reindex()
  if(steps)fitSetup(v,steps)
  const advance=(n,i={},hz=60)=>{for(let k=0;k<Math.round(n*hz);k++)g.update(1/hz,{...input,...i})}
  return {g,v,advance}
}

test('automatic comparisons use all ten models and distinguish each workshop preset',()=>{
  for(let model=0;model<cars.length;model++){
    const [o,g,s,d,t]=setups.map(row=>roadTest(model,row.steps))
    assert.deepEqual(o,roadTest(model,undefined))
    assert.equal(d.trace.length,90)
    assert(d.trace.every(x=>x>=0&&x<=90))
    assert(o.time>0&&s.time<o.time&&g.time<o.time&&t.time>o.time)
    assert(g.roll>o.roll&&s.roll<o.roll)
    assert(d.peak>o.peak*1.48&&t.peak<o.peak*.88)
    assert(d.trace.at(-1)<1)
  }
})

test('each slider changes a physical result and reverting leaves the base model untouched',()=>{
  const base=structuredClone(cars[0]),v={model:0,speedLimit:220}
  const result=roadTest(0)
  for(let i=0;i<5;i++){
    const steps=[0,0,0,0,0]
    steps[i]=3
    assert(fitSetup(v,steps));steps[i]=-3
    const tuned=handling(v)
    assert.deepEqual(tuned.steps,v.setup)
    assert.equal(v.speedLimit,undefined)
    const sample=roadTest(0,v.setup)
    if(!i){
      assert(sample.time>result.time&&tuned.max>base.max)
      assert(Math.abs(tuned.launch*tuned.max-base.launch*base.max)<1e-8)
    }else if(i<3)assert(sample.roll<result.roll)
    else assert(sample.peak>result.peak)
  }
  assert.equal(setupName(v),'Custom')
  assert(fitSetup(v,setups[0].steps))
  assert(!Object.hasOwn(v,'setup'))
  assert.equal(handling(v),cars[0])
  assert.deepEqual(cars[0],base)
  for(const s of [null,'slide',[],[1,2,3,4,0],Array(5),[1,2,3,.1,0],[1,0,NaN,0,-2]]){
    assert(!fitSetup(v,s))
    assert.equal(handling({model:0,setup:s}),cars[0])
  }
})

test('preview, restore and application are isolated to a stopped car at the original pump',()=>{
  const {g,v}=prepare(4)
  const pump={type:'garage',name:'Workshop',station:'A',p:[2.4,0],centre:[0,0],u:[1,0],y:1,reserve:90,limit:1}
  g.space.get(g.p).fixtures.push(pump)
  let saves=0
  const app={game:g,data:{pump},save(){saves++}}
  const cmd=key=>benchCommand(app,key,()=>{})
  const before=structuredClone(v)
  cmd('handling');cmd('3')
  assert.deepEqual(v,before)
  cmd('revert')
  assert.deepEqual(app.data.tuning.draft,[0,0,0,0,0])
  cmd('3')
  v.v=1
  assert(!fitHandling(g,pump,v.id,[1,0,0,0,0]))
  v.v=0
  assert(!fitHandling(g,pump,'other',[1,0,0,0,0]))
  assert(!fitHandling(g,{...pump},v.id,[1,0,0,0,0]))
  cmd('fit');cmd('fit')
  assert.equal(saves,1)
  assert.equal(setupName(v),'Drift')
  const copy=world({mode:'explore',saved:JSON.parse(JSON.stringify(g.snapshot()))})
  assert.equal(setupName(copy.vehicles.test),'Drift')
  cmd('2');cmd('service')
  assert.equal(setupName(v),'Drift')
  assert.equal(v.hp,100)
  assert.equal(v.fuel,100)
  assert.deepEqual(g.garages,{})
  v.setup=[9,1,1,1,1]
  const damaged=world({mode:'explore',saved:JSON.parse(JSON.stringify(g.snapshot()))})
  assert(!damaged.vehicles.test.setup)
})

test('a continuous launch, stop and recovered slide give consistent road tests at 20 to 144 Hz',()=>{
  for(const hz of [20,30,60,90,120,144]){
    const {g,v,advance}=prepare(0,setups[3].steps)
    advance(.3,{},hz);advance(5,{w:true},hz);advance(3,{s:true},hz)
    advance(3,{w:true},hz);advance(.4,{jump:true,d:true},hz);advance(2.3,{},hz)
    const {launch,braking,drift}=v.runs
    assert(Math.abs(launch.value-3.85)<.035)
    assert(Math.abs(braking.value-21.35)<.1)
    assert(Math.abs(drift.value-14.6)<.6)
    assert.match(driveReadout(g.roadClock),/Best · Clean drift/)
    assert(Math.abs(dist(braking.line[0],braking.line.at(-1))-braking.value)<.05)
    assert(launch.line.length>10&&drift.line.length>2)
    fitSetup(v,setups[1].steps)
    const next=world({mode:'explore',saved:JSON.parse(JSON.stringify(g.snapshot()))})
    assert.equal(next.roadClock,undefined)
    assert.equal(setupName(next.vehicles.test),'Gravel')
    assert.deepEqual(next.vehicles.test.runs,v.runs)
    assert.equal(setupName(next.vehicles.test.runs.launch),'Drift')
  }
})

test('no record for crashes, stalls, interrupted drives or spins, and partial runs never enter saves',()=>{
  for(const problem of ['impact','midair','spin','exit','warp','stop']){
    const {g,v,advance}=prepare(0)
    advance(.2);advance(2,{w:true})
    assert(g.roadClock.launch)
    assert(!('roadClock' in g.snapshot()))
    if(problem==='impact')v.hp--
    if(problem==='midair')v.airborne=true
    if(problem==='spin')v.lateral=20
    if(problem==='warp')v.p=[4,-33]
    if(problem==='stop')v.v=0
    trackDrive(g,problem==='exit'?null:v,1/60)
    assert(!g.roadClock?.launch)
    assert(!v.runs)
  }
  const v={runs:{braking:{day:1,setup:[0,0,0,0,0],value:11,line:[[0,1],[1e10,1]]},drift:{line:'bad'},other:{}}}
  restoreRuns(v)
  assert(!v.runs)
})
