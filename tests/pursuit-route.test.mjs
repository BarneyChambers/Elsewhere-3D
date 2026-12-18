import assert from 'node:assert/strict'
import test from 'node:test'
import {pursuitRoute} from '../tools/pursuit-route.mjs'
import {pursuitStep} from '../src/infected-steering.js'
import {dist} from '../src/geo.js'
import {flat,world} from './fixture.mjs'

test('a collision correction at a rounded jamb must fit inside the actor’s remaining step',()=>{
  const {space}=world({},flat(0,0,[{a:[0,0],b:[5,0],r:.08,h:3,y:0}]))
  const p=[0,-.3715],delta=[-.15,.07],limit=Math.hypot(...delta)
  const result=pursuitStep(space,p,delta,0,limit)
  assert.ok(dist(p,result)<=limit)
  assert.ok(dist(p,result)>.9*limit)
  assert.ok(!space.solid(result,0,.291))
})

test('two nearby posts cannot squeeze a corrected capsule inside either post',()=>{
  const posts=[-.31,.31].map(x=>({a:[x,0],b:[x,0],r:.08,h:3,y:0}))
  const {space}=world({},flat(0,0,posts)),p=[0,.206]
  const result=pursuitStep(space,p,[0,-.16],0,.16)
  assert.ok(result[1]>.2&&!space.solid(result,0,.291))
  // A new obstacle overlapping the current position still pushes out.
  const overlapped=[.32,.34],clear=pursuitStep(space,overlapped,[0,.02],0,.02)
  assert.ok(space.solid(overlapped,0,.291)&&!space.solid(clear,0,.291))
})

test('250 tracked pursuers can wind through a reopened gate, cross a bridge and reach the upper landing',t=>{
  const count=250
  const report=pursuitRoute(count),rows=report.actors
  const peak=key=>Math.max(...rows.map(r=>r[key]))
  t.diagnostic(JSON.stringify({ticks:report.ticks,arrived:report.arrived,peakStall:peak('stall'),
    peakStuck:peak('stuck'),first:Math.min(...rows.map(r=>r.contact??Infinity)),last:peak('contact'),
    failures:report.failures.slice(0,5),missing:rows.filter(a=>!a.contact).slice(0,2)}))
  assert.equal(new Set(rows.map(r=>r.id)).size,count)
  assert.equal(report.arrived,count)
  assert.deepEqual(report.failures,[])
  assert.deepEqual(report.events.map(e=>e.blocked),[true,false])
  assert.ok(report.events.every(e=>e.nav===e.field))
  for(const row of rows){
    const {bend,gate,bridge,stair}=row.points
    assert.ok(bend<gate&&gate<bridge&&bridge<stair&&stair<row.contact,row.id)
    assert.ok(gate>=6&&row.metres>row.initial-1.5&&row.goal<1.6,row.id)
    assert.ok(Math.abs(row.pursuit/report.rate-row.contact)<1e-6,row.id)
  }
})
