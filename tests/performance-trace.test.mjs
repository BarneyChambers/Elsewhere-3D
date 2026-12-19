import test from 'node:test'
import assert from 'node:assert/strict'
import {PerformanceTrace} from '../src/performance-trace.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'

function rig(benchmark=true){
  const trace=new PerformanceTrace(2600,benchmark)
  const g={mode:'horde',seed:'Example',nonce:47,horde:{count:250,alerted:250},space:{sectors:{size:25}}}
  const view={quality:2,canvas:{dataset:{resolution:'1600 × 900'}},crowd:{submitted:104,inFrustum:102},
    sunTriangles:330001,roomTriangles:22092,mirrorPass:'drawn',mirrorCalls:41,mirrorTriangles:511240,
    gl:{info:{render:{calls:118,triangles:1300200}}}}
  const stream={pending:true,ready:[]}
  const frame=(t,input=null)=>{
    if(trace.begin(t))trace.record(g,view,stream,2,4,1,.5,input)
  }
  const report=()=>trace.report(g,{ready:2700,first:153.8})
  return {trace,g,view,stream,frame,report}
}
test('sector memory includes live pass indices and releases them on eviction',()=>{
  const {trace,frame,view}=rig()
  view.sectorBytes=54000
  view.sectorCuts={bytes:23000}
  view.gl.info.memory={geometries:8,textures:5}
  view.gl.info.programs=[]
  frame(2600)
  view.sectorCuts.bytes=0
  frame(2617)
  frame(2634)
  assert.deepEqual(trace.frames.map(f=>f.sectorBytes),[77000,54000])
})
test('horde timings pair work with the following interval and keep raw samples in order',()=>{
  const {trace,g,view,frame,report}=rig()
  frame(2400)
  frame(2600,10.234)
  frame(2680)
  assert.equal(trace.frames.length,1)
  const first=trace.frames[0]
  assert.deepEqual(first,{atMs:0,frameMs:80,activity:'foot',simulationMs:2,drawMs:4,hudMs:1,streamingMs:.5,
    inputToDrawMs:10.23,resolution:'1600 × 900',quality:'High',sectors:25,generating:true,waitingForGround:false,
    queued:0,living:250,pursuing:250,submitted:104,inFrustum:102,drawCalls:118,triangles:1300200,
    sunTriangles:330001,roomTriangles:22092,mirrorPass:'drawn',mirrorCalls:41,mirrorTriangles:511240})
  for(let t=2700;t<=22600;t+=20)frame(t)
  const r=report()
  assert.equal(r.status,'Unattended')
  assert.equal(r.mean,50)
  assert.equal(r.low,38)
  assert.equal(r.frames.length,997)
  assert.equal(r.slowest.length,10)
  assert.equal(r.slowest[0].frameMs,80)
  assert.equal(r.frames.at(-1).atMs,19980)
  assert.equal(r.frames[1].inputToDrawMs,null)
  assert.equal(r.seed,g.seed)
  assert.equal(r.generator,GENERATOR_ID)
  assert.equal(r.details['Render size'],view.canvas.dataset.resolution)
})

test('timing exports count completed mirror passes and frame intervals strictly over each limit',()=>{
  const {view,frame,report}=rig(false)
  assert.equal(report().pacing.p99Ms,null)
  let t=2600
  for(const [i,dt] of [10,33.3,33.4,50,100,101].entries()){
    view.mirrorPass=['culled','off','reused','drawn','culled','drawn'][i]
    view.mirrorCalls=view.mirrorPass==='drawn'?9:0
    view.mirrorTriangles=view.mirrorCalls*12
    view.sunTriangles=i===3?0:99150
    view.roomTriangles=i===3?625:0
    frame(t)
    t+=dt
  }
  frame(t)
  const {pacing,frames}=report()
  assert.deepEqual(pacing,{p99Ms:101,over33_3Ms:4,over50Ms:2,over100Ms:1,mirrorDrawn:2,mirrorCulled:2})
  assert.equal(frames[0].mirrorPass,'culled')
  assert.equal(frames[2].mirrorTriangles,0)
  assert.equal(frames[3].mirrorTriangles,108)
  assert.equal(frames[3].drawCalls,118)
  assert.equal(frames[3].sunTriangles,0)
  assert.equal(frames[3].roomTriangles,625)
  assert.equal(frames[4].sunTriangles,99150)
  assert.equal(frames[4].roomTriangles,0)
})

test('interactive, hidden, resized, incomplete and reduced-load trials do not look like full runs',()=>{
  const trial=setup=>{
    const r=rig()
    for(let t=2600;t<=22600;t+=20){
      if(t===3600)setup(r)
      r.frame(t)
    }
    return r.report()
  }
  assert.equal(trial(({trace})=>trace.manualLook=true).status,'Interactive')
  assert.equal(trial(({trace})=>trace.flag('Player input')).status,'Interactive')
  assert.equal(trial(({view})=>view.quality=0).status,'Interrupted')
  assert.equal(trial(({trace})=>trace.flag('Hidden tab')).status,'Interrupted')
  assert.equal(trial(({g})=>g.horde.alerted=249).status,'Reduced load')
  const r=rig()
  r.frame(2600)
  assert.equal(r.report().mean,null)
  r.frame(22600)
  assert.equal(r.report().status,'Interrupted')
  assert(!JSON.stringify(r.report()).includes('NaN'))
})

test('gameplay timings retain only the latest 300 completed frames across a flight and omit the save and seed',()=>{
  const {trace,g,view,frame,report}=rig(false)
  g.bag={secret:5}
  for(let n=0;n<=400;n++){
    if(n===150)g.pilot={airborne:false}
    if(n===183)g.pilot.waiting=true
    if(n===200)g.pilot={airborne:true}
    if(n===370)view.canvas.dataset.resolution='1280 × 720'
    frame(2600+n*10,n===111?22:null)
  }
  const r=report()
  assert.equal(trace.frames.length,300)
  assert.equal(r.status,'Gameplay')
  assert.equal(r.mean,100)
  assert.equal(r.frames[0].atMs,1000)
  assert.equal(r.frames.at(-1).atMs,3990)
  assert.equal(r.frames[11].inputToDrawMs,22)
  assert.equal(r.frames[50].activity,'taxi')
  assert.equal(r.frames[83].waitingForGround,true)
  assert.equal(r.frames[100].activity,'flying')
  assert.equal(r.frames[270].resolution,'1280 × 720')
  assert(!/Example|secret/.test(JSON.stringify(r)))
})

test('a delayed worker message belongs to the preceding callback interval and never claims GPU time',()=>{
  const {trace,g,view,stream}=rig(false)
  const world={messages:[]}
  stream.world=world
  trace.begin(2600,world)
  trace.record(g,view,stream,1,2,0,.3,null)
  world.messages.push({op:'tile',elapsed:50,build:30,pack:5,decode:2})
  trace.begin(2640,world)
  trace.record(g,view,stream,1,2,0,.3,null)
  trace.begin(2656,world)
  const a=trace.report(g,{ready:1,first:1})
  assert.equal(a.frames[0].frameMs,40)
  assert.equal(a.frames[0].workers[0].decode,2)
  assert.equal(a.frames[0].workers[0].build,30)
  assert.equal(a.frames[0].workers[0].pack,5)
  assert.equal(a.frames[1].workers,undefined)
  assert.equal(world.messages.length,0)
  assert.equal(a.budgets.mainP95,3.3)
  assert.equal(a.budgets.waitingForGround,0)
  assert.equal(a.budgets.unattributedP95,36.7)
})

test('scene omissions report peaks separately from affected frames and never persist across frame reuse',()=>{
  const {view,frame,report}=rig(false)
  view.scenery={omitted:73,nearOmitted:1}
  view.tiles=new Map([['a',{d:{omittedSigns:5}}],['b',{d:{omittedSigns:4,omittedDirections:1}}]])
  frame(2600)
  view.scenery.omitted=17
  view.scenery.nearOmitted=0
  frame(2610)
  view.tiles.clear()
  frame(2620)
  const r=report()
  assert.deepEqual(r.budgets.omissions,{
    signs:{frames:2,peak:9},directions:{frames:2,peak:1},scenery:{frames:2,peak:73},nearScenery:{frames:1,peak:1}
  })
  assert.match(r.details['Peak omitted per frame'],/scenery 73/)
  view.scenery.omitted=0
  for(let i=0;i<310;i++)frame(2630+i*10)
  const fresh=report()
  assert.ok(fresh.frames.every(f=>!f.omitted))
  assert.deepEqual(fresh.budgets.omissions,{})
})

test('terrain receipts measure distance and distinct waits without exposing the player position',()=>{
  const {g,stream,frame,report}=rig(false)
  g.p=[8765432.6,-638719.88]
  const ahead=[48.125,0,0,3.912,null,0,null]
  stream.readyDistance=()=>ahead.shift()
  g.helm={waiting:false}
  for(const [i,t] of [0,20,90,135,174,196,216].entries()){
    g.helm.waiting=i===1||i===2||i===5
    frame(2600+t)
  }
  const r=report()
  assert.deepEqual(r.frames.map(f=>f.groundAheadM),[48.13,0,0,3.91,undefined,0])
  assert.deepEqual(r.budgets.terrain,{samples:5,minMetres:0,p05Metres:0,waits:2,waitMs:135,longestWaitMs:115})
  assert.equal(r.budgets.waitingForGround,3)
  assert(!JSON.stringify(r).includes('8765432'))
})
