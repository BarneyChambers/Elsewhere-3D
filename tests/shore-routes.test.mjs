import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave} from '../Elsewhere/src/saves.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {standardRules} from '../src/world-rules.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {exportRun} from '../src/saves.js'
import {MovementHistory} from '../src/prediction.js'
import {dist,dot,facing,sub,tile,turn} from '../src/geo.js'
import {currentAt} from '../src/water-current.js'
import {mobility} from '../src/pace.js'
import {bankPlan,bankPlans,bankStroke,clearBody,shoalPlan} from '../src/shore/routes.js'
import {footingReport} from '../src/shore/footing.js'
import {flat,input,world} from './fixture.mjs'

const land=new Land(new World('Halcyon'))
const orchard=[-1979149.0875039063,-815476.4464820466]
const flood=[-188552.54304965498,-176222.96082687823]
const generated=new Map()
function live(p,clock,extra=[],saved){
  const g=new Game({seed:'Halcyon',p,centre:p,town:'Waterline',yaw:Math.PI},
    {mode:'survival',rules:{...standardRules,population:0},saved})
  g.clock=clock
  g.traffic.active=false
  for(const [x,z] of [p.map(tile),...extra]){
    const key=x+':'+z
    if(!generated.has(key)){
      const data=land.generate(x,z,0,'survival','coarse')
      for(const field of ['base','glass','near'])delete data[field]
      generated.set(key,data)
    }
    g.integrate(structuredClone(generated.get(key)))
  }
  g.readyAtSpawn(true)
  assert.ok(g.swimming)
  return g
}
const forward={...input,w:true}
function cross(g,plan,hz=30,ordinary=false){
  const start=g.p.slice()
  let seconds=0
  for(;seconds<180&&g.swimming;seconds+=1/hz){
    const stroke=bankStroke(g,plan)
    if(!stroke&&plan.shoal&&dist(g.p,plan.p)<.5)break
    assert.ok(stroke,'lost crossing at '+g.p)
    g.camYaw=stroke.yaw
    const p=g.p.slice()
    if(ordinary)g.update(1/hz,forward)
    else g.walk(forward,1/hz)
    assert.ok(dist(p,g.p)<=4/hz)
    assert.ok(!g.dead&&!g.flight&&!g.air)
  }
  assert.equal(g.swimming,!!plan.shoal)
  assert.ok(dist(start,g.p)>0&&dist(g.p,plan.p)<1.6)
  return seconds
}

test('the recorded day-eight Halcyon shallows release on actual foot input after a native save round trip',async()=>{
  const source=live(orchard,10593.13)
  source.energy=13.16;source.camYaw=20.96393678448748;source.warmth=99.7977
  const raw=await exportRun(validateSurvivor(JSON.parse(JSON.stringify(source.snapshot()))))
  const state=validateSurvivor((await readWorldSave(raw)).progress)
  assert.ok(state.swimming)
  const g=live(orchard,state.clock,[],state)
  assert.equal(footingReport(g).wet.depth,.45)
  assert.equal(g.sleep(240),0)
  assert.match(g.messages.at(-1).text,/dry ground/)
  assert.equal(g.clock,state.clock)
  const prior=JSON.stringify(g.snapshot())
  const plan=bankPlan(g)
  assert.equal(JSON.stringify(g.snapshot()),prior)
  assert.ok(plan.metres<.4&&Math.abs(turn(plan.bearing,Math.PI/4))<.35)
  const time=cross(g,plan,30,true)
  assert.ok(time<.32)
  for(let n=0;n<20;n++)g.update(1/30,input)
  assert.ok(!g.swimming&&!g.restWarning&&!g.snapshot().swimming)
  assert.equal(g.health,100)
  // The guide and rest warning confer no protection on an unassisted skip.
  source.advance(720)
  assert.equal(source.health,0)
  assert.match(source.deathCause,/Exposure/)
})

test('fastest is not always shortest at the flood gauge, with a turn into the current and real headway',()=>{
  const g=live(flood,4320)
  const options=bankPlans(g),first=options[0]
  assert.equal(options.length,3)
  assert.ok(first.metres>options[2].metres&&first.seconds<options[2].seconds*.7)
  const initial=bankStroke(g,first)
  assert.ok(Math.abs(turn(first.bearing,initial.yaw))>.45)
  assert.ok(footingReport(g).wet.rate>1.1)
  for(const [i,plan] of options.entries()){
    const player=live(flood,4320)
    player.stamina=0
    const time=cross(player,plan,[20,30,60][i],true)
    assert.ok(Math.abs(time-plan.seconds)<.8)
    assert.ok(player.stamina>35)
  }
})

test('burden, pain and thirst can put upstream banks out of reach without stranding an exhausted swimmer',()=>{
  const g=live(flood,4320),upstream=bankPlans(g)[2]
  g.bag.wood=520;g.water=4;g.pain=45;g.stamina=0
  assert.equal(mobility(g),.52)
  const report=footingReport(g)
  assert.ok(report.wet.rate>report.stroke)
  assert.equal(bankStroke(g,upstream),undefined)
  const plan=bankPlan(g)
  assert.ok(dot(sub(plan.p,g.p),currentAt(g.space,g.p))>0)
  const seconds=cross(g,plan,60,true)
  assert.ok(seconds>14&&seconds<26&&g.stamina>0)
})

test('dedicated correction replays the same ordinary guided inputs and current, with no second drift',()=>{
  const g=live(flood,4320),route=bankPlan(g),history=new MovementHistory()
  g.serverReplica=true
  const frame={p:g.p.slice(),speed:g.speed,y:g.y,yaw:g.yaw,velocity:[0,0],time:g.time,actor:{air:false,vertical:0}}
  for(let n=0;n<21;n++){
    g.camYaw=bankStroke(g,route).yaw
    history.record(g,forward,1/30,n)
    g.walk(forward,1/30)
    history.finish()
    g.time+=1/30
  }
  const p=g.p.slice()
  history.reconcile(g,frame,-1,0,false)
  assert.ok(dist(p,history.target)<1e-7&&dist(g.p,p)<1e-7)
  assert.equal(history.corrections,0)
  assert.ok(dist(g.p,frame.p)>1)
})

test('a 47 m deep coastal sounding is explicitly wet until two real swims put a bank in reach',()=>{
  const g=live([-1979353,-815550],10593.13,[[-15463,-6371],[-15462,-6371],[-15463,-6370],[-15462,-6370]])
  const from=g.p.slice(),warmth=g.warmth
  let time=0
  for(let i=0;i<2;i++){
    assert.equal(bankPlan(g),undefined)
    const lead=shoalPlan(g)
    assert.ok(lead.shoal.to<lead.shoal.from-8&&lead.metres<=48.01)
    assert.ok(g.space.water(lead.p,lead.y))
    time+=cross(g,lead,30,true)
  }
  const bank=bankPlan(g)
  assert.ok(bank&&!bank.shoal)
  time+=cross(g,bank,30,true)
  assert.ok(dist(g.p,from)>180&&time>110&&time<130)
  assert.ok(g.warmth<warmth-65)
  assert.equal(g.health,100)
})

test('an actual tidal shelf permits wading where a surveyed foot just overlaps the coarse marine bed',()=>{
  const g=live([167242.38947687732,-182407.00443915528],825.134,[[1306,-1425]])
  const point=[167160.7427020497,-182453.5855958632],s=g.space
  const foot=-.2
  assert.ok(s.water(point,foot)&&s.bedHeight(point)>foot+.02)
  assert.ok(s.solid(point,foot,.375,1.74))
  assert.ok(clearBody(s,point,foot,true))
  const plan=bankPlan(g)
  assert.ok(plan&&plan.metres>90)
  assert.ok(cross(g,plan,30,true)<80)
  assert.equal(g.swimming,false)
  const [x,z]=point
  s.index(s.get(point),[{a:[x,z-1],b:[x,z+1],y:1.48,h:.12,r:.08}])
  assert.equal(clearBody(s,point,foot,true),false)
})

test('uniform open water, a sector edge and an inaccessible high bank are not exits',()=>{
  const open=live([165901.47625068875,-183723.375170482],186)
  assert.equal(bankPlan(open),undefined)
  assert.equal(shoalPlan(open),undefined)
  const t=flat(),box=[-64,-64,64,64]
  t.features.push({kind:'area',box,p:[[-64,-64],[64,-64],[64,64],[-64,64]],tags:{natural:'water'}})
  const g=world({mode:'explore'},t)
  g.p=[60,0];g.y=g.footing(0)
  assert.equal(bankPlan(g),undefined)
  assert.equal(shoalPlan(g),undefined)
  const cliff=flat(1,0)
  cliff.heights.fill(5)
  g.integrate(cliff)
  assert.equal(bankPlan(g),undefined)
  cliff.heights.fill(0)
  const plan=bankPlan(g)
  assert.ok(plan.p[0]>64&&dot(facing(plan.bearing),[1,0])>.6)
  g.space.remove(cliff.key)
  assert.equal(bankStroke(g,plan),undefined)
  assert.equal(g.waitingTerrain,undefined)
})
