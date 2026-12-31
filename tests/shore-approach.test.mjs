import test from 'node:test'
import assert from 'node:assert/strict'
import {GRID,HALF,SIZE,rect} from '../src/geo.js'
import {exposureRates,MINUTES_PER_SECOND} from '../src/climate.js'
import {approach,footingReport} from '../src/shore/footing.js'
import {edgeName,shoreReading} from '../src/shore/reading.js'
import {footingPanel} from '../src/shore/panel.js'
import {bankPlan} from '../src/shore/routes.js'
import {flat,input,world} from './fixture.mjs'

function channel(width,bridge=false,mode='survival'){
  const t=flat()
  t.features.push({kind:'line',tags:{waterway:'stream',width},p:[[-60,0],[60,0]]})
  if(bridge)t.features.push({kind:'line',tags:{highway:'residential',bridge:'yes',width:5.1},p:[[0,-20],[0,20]]})
  const g=world({mode,testKit:false},t)
  g.p=[0,width*.5+1.5];g.y=g.footing(0)
  return g
}

test('a measured ford needs room to stand at the far side, and the warning leads actual immersion',()=>{
  const g=channel(2.1),view=approach(g)
  assert.equal(view.kind,'water')
  assert.ok(Math.abs(view.metres-1.5)<.05)
  assert.ok(Math.abs(view.exit-view.metres-2.1)<.2)
  assert.equal(view.swimAt,undefined)
  assert.match(edgeName(view),/Water in 1\.5 m · Wade/)
  assert.match(footingPanel({},g),/deepest sample.*Dry again/)
  const start=g.p[1]
  for(let i=0;i<70&&!g.swimming;i++)g.walk({...input,w:true},1/60)
  assert.ok(g.swimming&&Math.abs(start-g.p[1]-view.metres)<.08)
  let peak=0
  for(let i=0;i<160&&g.swimming;i++){
    g.walk({...input,w:true},1/60)
    peak=Math.max(peak,g.immersion)
  }
  assert.ok(!g.swimming&&peak<.73&&Math.abs(start-g.p[1]-view.exit)<.22)
  g.space.index(g.space.get(g.p),[{a:[-8,-1.4],b:[8,-1.4],r:.07,y:-.3,h:2}])
  g.p=[0,start];g.velocity=[0,0];g.y=g.footing(0)
  const blocked=approach(g)
  assert.ok(blocked.kind==='water'&&!blocked.exit)
  assert.doesNotMatch(edgeName(blocked),/Wade /)
})

test('deeper water is visible before the first shallow step, with no prompt through a wall or on the bridge',()=>{
  const g=channel(10),settings={hints:true}
  const view=approach(g)
  assert.ok(view.swimAt>view.metres&&view.wet.immersion<.73&&view.peak.immersion>.73)
  assert.match(shoreReading(g,settings),/Water in 1\.5 m · Swim in/)
  assert.equal(shoreReading(g,settings,true),'')
  assert.equal(shoreReading(g,{hints:false}),'')
  g.velocity=[0,1.3];g.speed=1.3
  assert.equal(shoreReading(g,settings),'')
  g.velocity=[0,0];g.speed=0
  g.space.index(g.space.get(g.p),[{a:[-6,5.65],b:[6,5.65],r:.06,y:0,h:2.4}])
  assert.equal(shoreReading(g,settings),'')
  const b=channel(10,true)
  assert.equal(shoreReading(b,settings),'')
  b.p=[0,0];b.y=b.footing(0)
  assert.ok(!b.swimming&&!bankPlan(b))
  assert.equal(shoreReading(b,settings),'')
})

test('a steep walk is a grade rather than a fall and still honours current mobility',()=>{
  const t=flat(),slope=Math.tan(41*Math.PI/180)
  for(let i=0;i<=GRID;i++)for(let j=0;j<=GRID;j++)t.heights[i+(GRID+1)*j]=(HALF-j*SIZE/GRID)*slope
  const g=world({mode:'explore',testKit:false},t)
  g.y=g.footing(0)
  const uphill=approach(g)
  assert.equal(uphill.kind,'slope')
  assert.match(edgeName(uphill),/41° uphill/)
  g.camYaw=Math.PI
  assert.match(edgeName(approach(g)),/41° downhill/)
  g.camYaw=0;g.bag.wood=600
  const report=footingReport(g)
  assert.ok(report.load>report.capacity&&report.walk<2)
  assert.match(footingPanel({},g),/Overloaded.*ordinary slopes/)
  for(let i=0;i<60;i++)g.walk({...input,w:true},1/60)
  assert.ok(!g.air&&g.p[1]<-1&&g.y>.8)
  assert.ok(Math.abs(g.speed-report.walk)<.01)
  g.seat={};assert.equal(approach(g),undefined)
  assert.equal(footingPanel({},g),'')
})

test('a high ledge warns before leaving real support, falls under gravity and lands without a new damage rule',()=>{
  const shape=rect([0,0],[1,0],2,2)
  const solids=shape.map((a,i)=>({a,b:shape[(i+1)%4],shape,r:.02,y:0,h:2.2}))
  const g=world({mode:'survival'},flat(0,0,solids))
  const sounds=[]
  g.sound=event=>sounds.push(event)
  g.y=2.2
  const before=g.health,view=approach(g)
  assert.equal(view.kind,'drop')
  assert.equal(view.drop,2.2)
  assert.match(shoreReading(g,{hints:true}),/drop in/)
  for(let i=0;i<60&&!g.air;i++)g.walk({...input,w:true},1/60)
  assert.ok(g.air&&g.vertical<0)
  assert.equal(approach(g).kind,'fall')
  assert.match(shoreReading(g,{hints:true}),/Landing/)
  for(let i=0;i<90&&g.air;i++)g.walk({...input,w:true},1/60)
  assert.ok(sounds.includes('landing'))
  assert.ok(!g.air&&g.y===0)
  assert.equal(g.health,before)
  assert.equal(shoreReading(g,{hints:true}),'')
})

test('water exposure and warmth cues follow the current mode, including the dry recovery after a wade',()=>{
  for(const mode of ['explore','survival','horde']){
    const g=channel(10,false,mode)
    g.p=[0,0];g.y=g.footing(0);g.warmth=10;g.stamina=0
    const report=footingReport(g),html=footingPanel({},g)
    const loss=-exposureRates(g,false).warmth
    assert.ok(loss>0)
    assert.equal(report.loss,loss)
    if(mode==='explore'){
      assert.equal(report.limit,Infinity)
      assert.match(html,/exposure cannot hurt/)
    }else{
      assert.equal(report.limit,10/loss/MINUTES_PER_SECOND)
      assert.match(html,/Losing .* warmth/)
    }
    const before=g.clock
    assert.match(g.restWarning,/dry ground/)
    assert.equal(g.sleep(120),0)
    assert.equal(g.clock,before)
    g.advance(1)
    assert.equal(g.warmth,10-loss)
    g.warmth=0;g.advance(2)
    assert.equal(g.health<100,mode!=='explore')
    g.warmth=40
    for(let i=0;i<300&&g.swimming;i++)g.walk({...input,w:true,run:true},1/30)
    assert.ok(!g.swimming&&g.damp>0&&!g.sprint&&g.stamina>0)
    assert.ok(!footingReport(g).wet&&!g.restWarning)
    assert.doesNotMatch(footingPanel({},g),/Losing .* warmth/)
  }
})
