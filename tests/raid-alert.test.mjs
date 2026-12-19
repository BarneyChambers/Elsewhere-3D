import test from 'node:test'
import assert from 'node:assert/strict'
import {drawRaidAlert,raidBeacon} from '../src/raid-alert.js'

function fixture(){
  const fields=new Map(['raidAlert','raidTitle','raidText','raidBearing','raidClock','raidMeter','raidDistance']
    .map(k=>[k,{hidden:true,dataset:{},style:{}}]))
  return {g:{time:12,p:[10,10],camYaw:0,raids:{notice:{phase:'warn',text:'Turn back!',p:[13,6],
    y:1,until:15,end:15,since:10}}},get:id=>fields.get(id)}
}

test('warning direction and grace are live while the spoken line stays stable',()=>{
  const {g,get}=fixture()
  drawRaidAlert(g,get)
  assert.equal(get('raidAlert').hidden,false)
  assert.equal(get('raidText').textContent,'Turn back!')
  assert.equal(get('raidClock').textContent,'3s')
  assert.equal(get('raidDistance').textContent,'5 m')
  assert.equal(get('raidMeter').style.transform,'scaleX(0.6)')
  assert.equal(get('raidBearing').style.transform,'rotate(37deg)')
  g.time=13.46
  g.camYaw=Math.PI/2
  drawRaidAlert(g,get)
  assert.equal(get('raidClock').textContent,'2s')
  assert.equal(get('raidBearing').style.transform,'rotate(-53deg)')
  g.time=15
  drawRaidAlert(g,get)
  assert.equal(get('raidAlert').hidden,true)
  assert.equal(raidBeacon(g),null)
})

test('chase points to the actual vehicle, disappears in travel, and never takes over the waypoint',()=>{
  const {g,get}=fixture()
  g.marker=[100,100]
  g.raids.notice.phase='chase'
  g.traffic={cars:new Map([['street/1',{p:[5,4],getaway:true}]])}
  assert.deepEqual(raidBeacon(g),[5,4])
  for(const property of ['photo','flight','dead','trainTrip']){
    g[property]=true
    drawRaidAlert(g,get)
    assert.equal(get('raidAlert').hidden,true)
    assert.equal(raidBeacon(g),null)
    g[property]=false
  }
  g.traffic.cars.clear()
  drawRaidAlert(g,get)
  assert.equal(get('raidAlert').hidden,true)
  assert.equal(raidBeacon(g),null)
  assert.deepEqual(g.marker,[100,100])
})

test('the theft tip follows the hazard lights and respects the current control mode',()=>{
  const {g,get}=fixture()
  const v={p:[12,11],getaway:true,v:12,signal:0}
  Object.assign(g.raids.notice,{phase:'chase',text:'Watch the road.'})
  g.traffic={cars:new Map([['street/1',v]])}
  const line=()=>{drawRaidAlert(g,get);return get('raidText').textContent}
  assert.equal(line(),'Watch the road.')
  Object.assign(v,{signal:2,v:.7})
  assert.match(line(),/driver’s door/i)
  g.driving='own-car'
  assert.equal(line(),'Watch the road.')
  g.driving=null
  v.signal=0
  assert.equal(line(),'Watch the road.')
})
