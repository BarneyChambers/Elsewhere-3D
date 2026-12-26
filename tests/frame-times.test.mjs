import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameTimes} from '../src/frame-times.js'
import {powerBar} from '../src/motor-dash.js'

function rig(){
  const stats=new FrameTimes(),metrics={},sizes=[]
  const view={scale:1,resize(){sizes.push(this.scale)}}
  const run=(n,dt,adaptive=true)=>{
    for(let i=0;i<n;i++)stats.measure(dt,metrics,view,adaptive)
  }
  return {run,stats,metrics,view,sizes}
}

test('the P display reports real hitches while adaptive resolution ignores single outliers',()=>{
  const {run,stats,metrics,sizes}=rig()
  for(let n=0;n<3;n++){
    run(30,1/60)
    stats.submitted(100,103)
    stats.submitted(102,118.3)
    run(1,.25)
    assert.deepEqual(metrics,{fps:41,worst:250,input:16})
  }
  run(46,1/60)
  assert.deepEqual(metrics,{fps:60,worst:17,input:null})
  assert.deepEqual(sizes,[])
})

test('P keeps at most 300 frames and measures the slowest 1% independently of the short peak',()=>{
  const {stats,metrics,view}=rig()
  const sample=ms=>stats.measure(ms/1000,metrics,view,false,true)
  for(let i=0;i<470;i++)sample(250)
  for(let i=0;i<280;i++)sample(10)
  for(let i=0;i<17;i++)sample(20)
  sample(30);sample(50);sample(70)
  stats.report(metrics)
  assert.equal(stats.samples,300)
  assert.equal(metrics.p95,20)
  assert.equal(metrics.low,20)
  assert.equal(metrics.inputP95,null)
  assert.equal(view.scale,1)
})

test('P reports mouse delay percentiles only from frames with input and expires idle history',()=>{
  const {stats,metrics,view}=rig()
  const frame=()=>stats.measure(1/60,metrics,view,false,true)
  for(let i=0;i<43;i++){
    frame()
    stats.submitted(100,100+i*.5)
  }
  frame()
  assert.equal(metrics.p95,16.7)
  assert.equal(metrics.low,60)
  assert.equal(metrics.inputP95,20)
  assert.equal(metrics.input,21)
  for(let i=0;i<350;i++){
    frame()
    stats.submitted(111,110)
    stats.submitted(0,110)
  }
  assert.equal(metrics.inputP95,null)
  assert.equal(metrics.input,null)
  stats.submitted(10,36)
  stats.measure(.01,metrics,view,false,false)
  assert.equal(stats.samples,0)
  assert.equal(metrics.p95,null)
  frame()
  assert.equal(stats.samples,1)
  stats.reset()
  for(let i=0;i<44;i++)frame()
  assert.equal(metrics.inputP95,null)
  assert.equal(stats.samples,44)
})

test('two cold shader stalls report their full duration without reallocating on the first playable frames',()=>{
  const {stats,metrics,view,sizes}=rig()
  const step=seconds=>stats.measure(seconds,metrics,view,true,true)
  // Observed on a fresh tunnel visit. Each stall alone fills a HUD window.
  step(.01);step(1.1101)
  assert.equal(metrics.worst,1110)
  assert.equal(metrics.fps,2)
  step(.0301);step(.0199);step(.8801)
  assert.equal(metrics.worst,880)
  assert.equal(metrics.fps,3)
  assert.equal(metrics.p95,1110.1)
  assert.equal(metrics.low,1)
  assert.deepEqual(sizes,[])
  for(let i=0;i<110;i++)step(.01)
  assert.equal(metrics.fps,100)
  assert.equal(view.scale,1)
  assert.deepEqual(sizes,[])
})

test('sparse windows accumulate enough frames to help consistently slow displays and reset on resume',()=>{
  const {run,stats,view,sizes}=rig()
  run(6,.18)
  stats.reset()
  run(13,.18)
  assert.deepEqual(sizes,[])
  run(3,.18)
  assert.equal(view.scale,.86)
  run(27,.18)
  assert.equal(view.scale,.67)
})

test('sustained slow frames scale down sooner and recover cautiously within the original budget',()=>{
  const {run,view,sizes,stats}=rig()
  run(22,1/30)
  assert.equal(sizes.length,0)
  run(23,1/30)
  assert.equal(view.scale,.86)
  run(300,1/28)
  assert.equal(view.scale,.67)
  assert.equal(sizes.length,3)
  stats.reset()
  run(130,1/60)
  assert.equal(view.scale,.67)
  run(51,1/60)
  assert.ok(Math.abs(view.scale-.71)<1e-9)
  run(2000,1/60)
  assert.equal(view.scale,1)
  assert.equal(sizes.length,11)
  assert.ok(Math.abs(sizes.at(-2)-.95)<1e-9)
})

test('manual quality and benchmarks never resize and resuming clears incomplete timing samples',()=>{
  const {run,view,sizes,stats,metrics}=rig()
  run(300,1/15,false)
  stats.submitted(5,211)
  stats.reset()
  run(100,1/90,true)
  assert.equal(metrics.input,null)
  assert.equal(metrics.fps,90)
  assert.equal(view.scale,1)
  assert.deepEqual(sizes,[])
})

test('only sustained pressure at minimum resolution reduces scene effects without changing the saved preset',()=>{
  const {run,view,sizes}=rig()
  view.settings={quality:2,adaptive:true,adaptiveEffects:true}
  view.adaptiveStep=0
  run(5*25,1/33)
  assert.equal(view.scale,.67)
  assert.equal(view.adaptiveStep,0)
  assert.equal(sizes.length,4,'snap to the floor instead of reallocating for one extra percent')
  run(50,1/33)
  assert.equal(view.adaptiveStep,0)
  run(25,1/33)
  assert.equal(view.adaptiveStep,1)
  run(200,1/33)
  assert.equal(view.adaptiveStep,2)
  assert.equal(view.settings.quality,2)
  assert.equal(sizes.length,4)
  run(44*7,1/60)
  assert.equal(view.adaptiveStep,2)
  run(44,1/60)
  assert.equal(view.adaptiveStep,1)
  run(44*8,1/60)
  assert.equal(view.adaptiveStep,0)
  assert.equal(view.scale,.67)
  run(44*4,1/60)
  assert.ok(Math.abs(view.scale-.71)<1e-9)
})

test('a failed effects recovery waits longer before trying the same expensive scene again',()=>{
  const {run,view}=rig()
  view.settings={quality:2,adaptive:true,adaptiveEffects:true}
  view.adaptiveStep=1;view.scale=.67
  run(44*8,1/60)
  assert.equal(view.adaptiveStep,0)
  run(25*3,1/33)
  assert.equal(view.adaptiveStep,1)
  run(44*8,1/60)
  assert.equal(view.adaptiveStep,1)
  run(44*8,1/60)
  assert.equal(view.adaptiveStep,0)
})

test('manual rendering, an effects opt-out and brief slowdowns preserve the chosen scene',()=>{
  for(const quality of [0,1,2]){
    const {run,view,sizes}=rig()
    view.settings={quality,adaptive:true,adaptiveEffects:false}
    view.adaptiveStep=0;view.scale=.67
    run(300,1/25)
    assert.equal(view.adaptiveStep,0)
    view.settings.adaptiveEffects=true
    run(300,1/25,false)
    run(38,1/25)
    run(44,1/60)
    assert.equal(view.adaptiveStep,0)
    run(200,1/25)
    assert.equal(view.adaptiveStep,quality)
    assert.equal(sizes.length,0)
  }
})

test('toggling the HUD or controls preserves adaptive work. Graphics controls reset only what they change',()=>{
  const {stats,view,sizes}=rig()
  view.adaptiveStep=1;view.scale=.67
  for(const key of ['fps','sensitivity','minimap','fov','captureMouse'])stats.option(view,key)
  assert.equal(view.adaptiveStep,1)
  assert.equal(view.scale,.67)
  stats.option(view,'adaptiveEffects')
  assert.equal(view.adaptiveStep,0)
  assert.equal(view.scale,.67)
  assert.deepEqual(sizes,[])
  for(const key of ['quality','adaptive',undefined]){
    view.scale=.86;view.adaptiveStep=1
    stats.option(view,key)
    assert.equal(view.scale,1)
    assert.equal(view.adaptiveStep,0)
  }
  assert.deepEqual(sizes,[1,1,1])
})

test('vehicle RPM and aircraft throttle share a bounded solid fill with high and redline warnings',()=>{
  assert.match(powerBar(-2),/width:0%/)
  assert.match(powerBar(.5),/width:50%/)
  assert.match(powerBar(.75),/class="high"/)
  assert.match(powerBar(.894),/class="redline"/)
  assert.match(powerBar(1.51),/width:100%/)
})
