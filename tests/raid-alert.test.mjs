import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {drawRaidAlert,raidBeacon} from '../src/raid-alert.js'

function fixture(){
  const fields=new Map(['raidAlert','raidTitle','raidText','raidBearing','raidClock','raidMeter','raidDistance']
    .map(k=>[k,{hidden:true,dataset:{},style:{}}]))
  fields.set('raidGlance',{hidden:true,writes:0,
    getAttribute(name){return this[name]},setAttribute(name,value){this.writes++;this[name]=value}})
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

test('a current partial glimpse fills a quiet six-part meter without giving away a position',()=>{
  const shell=readFileSync(new URL('../src/shell.html',import.meta.url),'utf8')
  const meter=shell.match(/<span id="raidGlance"[^]*?<\/span>/)?.[0]
  assert.match(meter,/hidden role="meter" aria-label="[^"]+raiders"/)
  assert.match(meter,/aria-valuemin="0" aria-valuemax="6" aria-valuenow="0"/)
  assert.equal(meter.match(/<g [^]*?<\/g>/)[0].match(/<path /g).length,6)
  assert.doesNotMatch(meter,/aria-live|tabindex|role="alert"/)
  const {g,get}=fixture(),eye=get('raidGlance')
  g.crouch=true
  g.raids.notice=null
  g.marker=[6,9]
  const trace=g.raids.glance={amount:0,until:12.28}
  for(const [amount,value] of [[.01,1],[.19,2],[.32,2],[.49,3],[.51,4],[.74,5],[.98,6]]){
    trace.amount=amount
    drawRaidAlert(g,get)
    assert.equal(eye.hidden,false)
    assert.equal(eye.getAttribute('aria-valuenow'),String(value))
    assert.equal(eye.writes,value)
    assert.equal(get('raidAlert').hidden,true)
    assert.equal(get('raidText').textContent,undefined)
    assert.equal(raidBeacon(g),null)
    assert.deepEqual(g.marker,[6,9])
  }
  g.time=trace.until
  drawRaidAlert(g,get)
  assert.equal(eye.hidden,true)
  assert.equal(eye.writes,6)
})

test('the eye yields to an actual call, leaving stealth, and every non-foot camera',()=>{
  const {g,get}=fixture(),eye=get('raidGlance')
  g.crouch=true
  g.raids.glance={until:14,amount:.4}
  drawRaidAlert(g,get)
  assert.equal(eye.hidden,true)
  assert.equal(get('raidAlert').hidden,false)
  assert.deepEqual(raidBeacon(g),[13,6])
  g.raids.notice=null
  for(const key of ['crouch','torch','photo','dead','flight','trainTrip','glasses','board',
    'driving','passenger','helm','pilot','seat','firstVisit','paused','raidActive']){
    const off=key==='crouch'||key==='raidActive'
    g[key]=off
    drawRaidAlert(g,get)
    assert.equal(eye.hidden,false,key)
    g[key]=!off
    drawRaidAlert(g,get)
    assert.equal(eye.hidden,true,key)
    g[key]=off
  }
  g.raids.enabled=false
  drawRaidAlert(g,get)
  assert.equal(eye.hidden,true)
})

test('missing, invalid and complete glimpses do not linger or override a warning',()=>{
  const {g,get}=fixture(),notice=g.raids.notice,eye=get('raidGlance')
  g.crouch=true
  g.raids.notice=null
  for(const stale of [null,{amount:.5,until:Infinity},{amount:.5,until:11},
    ...[NaN,Infinity,-.1,0,1,1.3,'0.3'].map(amount=>({amount,until:13}))]){
    g.raids.glance={amount:.5,until:13}
    drawRaidAlert(g,get)
    assert.equal(eye.hidden,false)
    g.raids.glance=stale
    drawRaidAlert(g,get)
    assert.equal(eye.hidden,true)
  }
  g.raids.glance={amount:.5,until:13}
  drawRaidAlert(g,get)
  g.raids.notice=notice
  drawRaidAlert(g,get)
  assert.equal(eye.hidden,true)
  assert.equal(get('raidText').textContent,notice.text)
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
