import test from 'node:test'
import assert from 'node:assert/strict'
import {world,input} from './fixture.mjs'
import {makeFrame,applyFrame} from '../src/server-frame.js'

test('a delayed stationary snapshot cannot undo 150ms of newer movement or turn the camera',()=>{
  const server=world({mode:'explore'}),g=world({mode:'explore'})
  g.serverReplica=true
  g.readyAtSpawn()
  server.readyAtSpawn()
  const tx={},rx={ack:0}
  applyFrame(g,makeFrame(server,tx),rx)
  g.camYaw=1.27
  for(let i=0;i<9;i++){
    const keys={...input,w:true}
    rx.prediction?.record(g,keys,1/60,i+1)
    g.update(1/60,keys)
  }
  const predicted=g.p.slice(),speed=g.speed
  assert.ok(speed>1)
  applyFrame(g,makeFrame(server,tx),rx)
  assert.equal(g.camYaw,1.27)
  assert.ok(Math.hypot(g.p[0]-predicted[0],g.p[1]-predicted[1])<.03)
  assert.ok(Math.abs(g.speed-speed)<.1)
})
