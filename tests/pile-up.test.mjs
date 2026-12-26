import assert from 'node:assert/strict'
import test from 'node:test'
import {OrthographicCamera} from 'three'
import {world,advance} from './fixture.mjs'
import {facing} from '../src/geo.js'
import {orderVehicle,readOrder} from '../src/coach/catalogue.js'
import {crashes,interruptRecording,pileUp} from '../src/crash/record.js'
import {chainLine,chainPose,chainCards} from '../src/crash/pile-up.js'
import {frameCamera} from '../src/crash/camera.js'
import {replayPanel} from '../src/crash/panel.js'
import {openRematch} from '../src/crash/rematch.js'

// Bumper strikes on alternating sides, each with a second machine
// outside the path of the car. Keep a stable chassis and frame variant.
const row=[
  ['bobber',20,18,.54,0],['scooter',23,20.88,1.9,-.07],
  ['superbike',45,21.5,-.83,-.175],['cafe',17,24.4,.36,0],
  ['standard',33,28.12,-2.45,-.122],['minimoto',31,30.36,2.27,.332]
]
function street({hz=60,speed=21.8,shift=0,bank=0,rise=.06,width=1,count=6,seconds=3.65,record=true}={}){
  const g=world({mode:'explore'})
  if(!record)g.driveLoads=new Map()
  g.space.height=g.space.ground=p=>-p[1]*rise+p[0]*bank
  function add(key,scheme,d,x,yaw,v=0){
    const code=(key==='estate'?'EM1-':'EB1-')+key+'-3559d92016f92acf-'+(key==='estate'?'191-':'')+scheme
    const p=[x,-d],a={...orderVehicle(readOrder(code),key),u:facing(yaw),p,yaw,v,y:g.space.height(p),hp:100,fuel:100}
    g.vehicles[a.id]=a
    return a
  }
  g.driving=add('estate',10,0,0,0,speed).id
  for(const [k,c,d,x,yaw] of row.slice(0,count))add(k,c,d,x*width+shift,yaw)
  g.reindex()
  advance(g,seconds,{},hz)
  const cuts=crashes(g)
  return {g,cuts,scene:pileUp(cuts[0])}
}
const state=g=>Object.values(g.vehicles).map(v=>[v.id,v.p,v.u,v.y,v.v,v.tip,v.spin,v.hp,v.rolling])
test('three car strikes and three knock-ons share one clock without consuming extra street clips',()=>{
  for(const hz of [30,60,120,144]){
    const {g,cuts,scene}=street({hz})
    assert.equal(cuts.length,3)
    assert.equal(scene.length,6)
    assert.equal(new Set(scene.map(c=>c.bike.id)).size,6)
    for(const c of cuts)assert.equal(pileUp(c),scene)
    assert.equal(scene.filter(c=>c.parent!=null).length,3)
    assert.ok(scene.every((c,i)=>c.parent==null||c.parent>=0&&c.parent<i))
    const line=chainLine(scene)
    assert.equal(line.hits[0],0)
    assert.equal(line.jumps.at(-1)[0],'Last stop')
    assert.ok(line.times.every((t,i)=>!i||t>line.times[i-1]))
    assert.ok(line.hits.every((t,i)=>!i||t>=line.hits[i-1]))
    const approach=chainPose(line,line.from)
    assert.ok(approach.chain.every(r=>r.phase==='Parked'&&r.pose.metres===0))
    for(const [i,t] of line.hits.entries()){
      const hit=chainPose(line,t).chain[i]
      assert.equal(hit.phase,'Impact')
      assert.equal(hit.pose.bike.hp,100)
      assert.equal(hit.pose.metres,0)
    }
    const last=chainPose(line,line.end)
    for(const r of last.chain){
      assert.equal(r.phase,'At rest')
      assert.equal(r.pose.metres,r.cut.metres)
      assert.deepEqual(r.pose.bike.p,g.vehicles[r.cut.bike.id].p)
    }
    assert.deepEqual(state(g),state(street({hz,record:false}).g))
    assert.deepEqual(chainPose(line,line.from),approach)
  }
})
test('the shared camera projects the whole cluster even on a steep orbit or phone display',()=>{
  const {scene}=street(),line=chainLine(scene)
  const camera=new OrthographicCamera()
  for(const [w,h] of [[300,310],[1140,360]])for(const pitch of [.21,1.02,1.48]){
    for(const [i,t] of [line.from,...line.hits,line.end].entries()){
      const pose=chainPose(line,t)
      const {project,scale}=frameCamera(camera,line.driver,pose,w,h,{angle:i*2.21,pitch,mode:'Pile-up'})
      assert.ok(scale>0&&Number.isFinite(scale))
      for(const v of [pose.car,...pose.chain.map(r=>r.pose.bike)]){
        const [u,k]=project(v.x,v.y,v.z)
        assert.ok(u>0&&u<w&&k>0&&k<h)
      }
    }
  }
})
test('a resting knocked bike caught by the bumper is still one bike in the scene',()=>{
  const {g,cuts,scene}=street({speed:16,shift:.33*Math.sin(32*.73),rise:.12*Math.cos(32),bank:.04*Math.sin(32),width:.75})
  assert.ok(scene)
  const hit=cuts[0],matching=scene.filter(c=>c.bike.id===hit.bike.id)
  assert.equal(matching.length,1)
  assert.ok(matching[0].parent!=null)
  assert.ok(hit.start>matching[0].start)
  const line=chainLine(scene)
  const r=chainPose(line,line.end).chain.find(r=>r.cut===matching[0])
  assert.deepEqual(r.pose.bike.p,g.vehicles[hit.bike.id].p)
})
test('only real pile-ups offer the camera and private impact tests do not inherit it',()=>{
  const {g,scene,cuts}=street()
  assert.match(chainCards(scene),/Via 1/)
  assert.match(replayPanel(g,{replay:1}),/data-camera="Pile-up"/)
  const rematch=openRematch(cuts[1],1)
  assert.doesNotMatch(replayPanel(g,{rematch,replay:0}),/data-camera="Pile-up"/)
  const one=street({count:1})
  assert.equal(one.scene,null)
  assert.doesNotMatch(replayPanel(one.g,{replay:0}),/data-camera="Pile-up"/)
})
test('unloading a scene interrupts all active bikes including secondary ones',()=>{
  const {g,scene}=street({seconds:1.02})
  assert.ok(scene.some(c=>c.parent!=null&&!c.ended))
  interruptRecording(g)
  assert.ok(scene.every(c=>c.ended))
  assert.equal(chainLine(scene).jumps.at(-1)[0],'Last frame')
})
