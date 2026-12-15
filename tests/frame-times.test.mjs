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

test('vehicle RPM and aircraft throttle share a bounded solid fill with high and redline warnings',()=>{
  assert.match(powerBar(-2),/width:0%/)
  assert.match(powerBar(.5),/width:50%/)
  assert.match(powerBar(.75),/class="high"/)
  assert.match(powerBar(.894),/class="redline"/)
  assert.match(powerBar(1.51),/width:100%/)
})
