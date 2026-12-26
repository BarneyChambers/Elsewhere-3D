import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {gateCapture,gateReplay} from '../tools/pursuit-gate.mjs'
import {PursuitTrace} from '../tools/pursuit-trace.mjs'
import {infected} from '../src/horde.js'
import {rect,bounds} from '../src/geo.js'
import {flat,world} from './fixture.mjs'

test('one gate observation can reproduce a stall and a resumed approach from the same seed',()=>{
  const dir=mkdtempSync(join(tmpdir(),'gate-')),file=join(dir,'report.json')
  let capture
  try{
    capture=gateCapture('--save',file)
    assert.deepEqual(gateCapture('--replay',file),capture)
  }finally{rmSync(dir,{recursive:true,force:true})}
  const {samples:rows,fixture}=capture
  assert.equal(rows.length,fixture.ticks)
  assert.ok(rows[fixture.open-1].stalled>.75)
  assert.equal(rows[fixture.open-1].path.cost,null)
  const passage=r=>r.path.blocked.some(([x,z])=>x===1&&z===-3)
  assert.ok(passage(rows[fixture.open-1]))
  assert.ok(!passage(rows[fixture.open]))
  assert.ok(rows.slice(fixture.open).some(r=>r.path.cost>0))
  assert.equal(rows[fixture.open].stalled,0)
  assert.deepEqual([rows[0].target.kind,rows.at(-1).target.kind],['rally','sight'])
  assert.ok(rows.some(r=>r.path.blocked.length&&!r.visible))
  assert.ok(!rows.some(r=>r.reachableStall))
  assert.ok(rows.at(-1).distance<1.45)
})

test('off-centre and oblique passages stay reachable without entering either jamb',()=>{
  const lost=[]
  for(const angle of [0,.26,.56,.785,1.13])for(const offset of [-3.5,-1.45,-.49,.1,.46,.5,1.35,1.47,3.5,4.5])for(const width of [1.12,1.48]){
    const {samples:rows}=gateReplay({offset,angle,width})
    const last=rows.at(-1)
    assert.ok(!rows.some(r=>r.clipping))
    if(last.distance>1.45||rows.some(r=>r.reachableStall))lost.push({angle,offset,width,p:last.p,path:last.path.kind})
  }
  assert.deepEqual(lost,[])
})

test('a gate opened inside the target refresh interval uses the new costs on that very tick',()=>{
  const {samples}=gateReplay({open:1,ticks:2})
  assert.equal(samples[0].path.cost,null)
  assert.ok(samples[1].path.cost>0)
})

test('a reachable two-point oscillation is visible even with a zero collision timer',()=>{
  const g=world(),z=infected('queue',[1,-4],1,true),trace=new PursuitTrace(z.id)
  g.enemies=[z];z.rally=g.p.slice()
  g.horde.flow.update(g)
  for(let i=0;i<40;i++){
    g.time=i/30;g.horde.tick++
    z.p=[1,i%2?-3.87:-4]
    trace.sample(g)
  }
  const row=trace.report().samples.at(-1)
  assert.equal(row.stuck,0)
  assert.equal(row.path.cost,5)
  assert.ok(row.reachableStall&&row.stalled>1.2)
  z.p=[1,-3.5]
  assert.equal(trace.sample(g).stalled,0)
})

test('the trace uses the actor’s station deck without spending any navigation budget',()=>{
  const d=flat(),p=rect([0,0],[1,0],14,14)
  d.underground=[-16,-24].map(y=>({p,box:bounds(p),id:String(y),structure:{start:y},clearance:4}))
  const g=world({},d),z=infected('station',[3,0],1,true),trace=new PursuitTrace(z.id)
  g.y=-24;z.metro='-24';z.floorY=g.y;z.rally=g.p;g.enemies=[z]
  g.horde.stationRoute(z,-24,g.p,-24)
  const field=g.horde.stationFields[0],before=field.front
  const row=trace.sample(g)
  assert.equal(row.path.cost,5)
  assert.equal(row.path.kind,'station')
  assert.equal(field.front,before)
  z.rallyY=-16
  assert.equal(trace.sample(g).path.cost,null)
})

test('an uncertain look, confirmed pursuit and committed swipe are distinct readings',()=>{
  const g=world({mode:'survival'},flat())
  const z=Object.assign(infected('trace',[0,0],g.seedInt),{yaw:0,dormant:true,sight:0})
  const trace=new PursuitTrace(z.id)
  Object.assign(g,{p:[0,-27],y:0,ready:true,volume:0,rain:0,clock:720,torch:false,enemies:[z]})
  g.horde.cooldown=99
  let hit
  g.bite=()=>{hit=g.time}
  const tick=()=>{
    g.time+=1/60;g.horde.update(1/60)
    return trace.sample(g)
  }
  const first=tick()
  assert.equal(first.target.kind,'idle')
  assert.equal(first.focus.age,0)
  assert.ok(first.focus.amount>0&&first.glance.remaining>0)
  assert.notEqual(first.focus.p,z.focus.p)
  assert.equal(first.seenAgo,undefined)
  for(let i=0;i<90&&!z.see;i++)tick()
  assert.equal(trace.rows.at(-1).seenAgo,0)
  g.p=[0,z.p[1]-.96];z.sight=0
  for(let i=0;i<60;i++)tick()
  const attack=trace.rows.filter(s=>s.swing?.number===1)
  assert.deepEqual([...new Set(attack.map(s=>s.swing.phase))],['track','plant','rake','recover'])
  assert.equal(attack.find(s=>s.swing.untilContact<=0).at,hit)
  assert.ok(Math.abs(attack[0].at+attack[0].swing.untilContact-hit)<1/60)
  assert.deepEqual(first.focus.p,[0,-27])
  assert.equal(first.yaw,0)
})

test('a selector keeps a bounded detached history over removal and guards world changes',()=>{
  const g=world(),z=infected('track',[0,-10],1,true),trace=new PursuitTrace(z.id,3)
  g.enemies=[infected('other',[11,-1],1,true),z]
  for(let i=0;i<4;i++){g.time+=.05;g.horde.update(.05);trace.sample(g)}
  const snapshot=trace.report()
  assert.deepEqual(snapshot.samples.map(r=>r.tick),[2,3,4])
  const previous=z.p[1]
  z.p[1]=99
  assert.equal(snapshot.samples[2].p[1],previous)
  g.enemies.pop()
  assert.equal(trace.sample(g).present,false)
  assert.equal(trace.report().dropped,2)
  g.nonce++
  assert.throws(()=>trace.sample(g),/different world/)
  assert.throws(()=>gateReplay({hz:0}),/Invalid gate/)
})
