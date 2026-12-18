import test from 'node:test'
import assert from 'node:assert/strict'
import {routeLine,steer} from '../tools/net-road-control.mjs'
import {readControls} from '../src/server-actions.js'

test('the road controller follows generated segments, including repeated waypoints and lane offsets',()=>{
  const road=routeLine([[0,0],[0,-40],[0,-40],[30,-40]])
  assert.equal(road.length,70)
  assert.deepEqual(road.at(22,-1.4).p,[-1.4,-22])
  assert.deepEqual(road.at(55,-1.4).p,[15,-41.4])
  assert.deepEqual(road.at(120).p,[30,-40])
  assert.deepEqual(road.near([-1.4,-22],20),{s:22,offset:-1.4,error:1.4})
  assert.equal(road.near([12,-41.4],42).s,52)
})

test('the virtual driver sends bounded pad controls through a bend and brakes at the destination',()=>{
  const road=routeLine([[0,0],[0,-40],[30,-40]])
  const state={s:30,maxError:0,top:0,end:67,lane:-1.4}
  const car={p:[-1.4,-32],v:11,yaw:0,spin:0,lateral:0}
  const corner=steer(road,car,state,250)
  assert.ok(corner.pad.steer>0)
  assert.ok(corner.pad.gas<0)
  assert.ok(readControls({input:corner,paused:false,camYaw:0,pitch:0}))
  assert.equal(state.s,32)
  assert.equal(state.top,11)
  car.p=[26,-41.4];car.v=.2;car.yaw=Math.PI/2
  const brake=steer(road,car,state,100)
  assert.equal(brake.pad.gas,0)
  assert.equal(brake.pad.lock,true)
  assert.ok(readControls({input:brake,paused:false,camYaw:car.yaw,pitch:0}))
})
