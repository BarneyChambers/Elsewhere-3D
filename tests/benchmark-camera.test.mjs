import test from 'node:test'
import assert from 'node:assert/strict'
import {benchmarkCamera,takeCamera} from '../src/benchmark-camera.js'
import {world,advance} from './fixture.mjs'

test('an unattended benchmark retains the original repeatable sweep',()=>{
  const run={},g={skyYaw:-1.12,camYaw:1,pitch:.2}
  benchmarkCamera(g,run,-1)
  assert.equal(g.camYaw,1)
  assert.equal(g.pitch,.2)
  for(const t of [0,.1,6,10.5,20]){
    takeCamera(run,0,0)
    benchmarkCamera(g,run,t)
    assert.equal(g.camYaw,g.skyYaw+.39+Math.sin(t*.78)*.33)
    assert.equal(g.pitch,.235+Math.sin(t*.35)*.064)
  }
})

test('turning in warm-up survives the start of sampling and movement follows that heading',()=>{
  const run={},g=world({mode:'horde',benchmark:true})
  takeCamera(run,1,0)
  g.camYaw=Math.PI/2
  const pitch=g.pitch
  benchmarkCamera(g,run,-1)
  benchmarkCamera(g,run,0)
  advance(g,.5,{w:true,looking:true})
  assert(g.p[0]>1&&Math.abs(g.p[1])<.001)
  benchmarkCamera(g,run,2)
  assert.equal(g.camYaw,Math.PI/2)
  assert.equal(g.pitch,pitch)
})

test('left, right, vertical and diagonal input each release both camera axes until the next run',()=>{
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1],[-43,7],[51,-24]]){
    const g={skyYaw:.8},run={}
    benchmarkCamera(g,run,3)
    takeCamera(run,dx,dy)
    const yaw=g.camYaw+=dx*.025,pitch=g.pitch+=dy*.025
    for(const t of [3.01,5,12,20]){
      takeCamera(run,0,0)
      benchmarkCamera(g,run,t)
      assert.equal(g.camYaw,yaw)
      assert.equal(g.pitch,pitch)
    }
    benchmarkCamera(g,{},0)
    assert.equal(g.camYaw,g.skyYaw+.39)
    assert.equal(g.pitch,.235)
  }
  assert.doesNotThrow(()=>takeCamera(null,1,2))
})
