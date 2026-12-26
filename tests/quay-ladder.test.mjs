import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {standardRules} from '../src/world-rules.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {add,dist,lerp,tile} from '../src/geo.js'
import {input} from '../src/play-clock.js'
import {immersion} from '../src/swim.js'
import {peerAction,sampleAction} from '../src/peer-actions.js'
import {bankPlans,bankStroke} from '../src/shore/routes.js'
import {nearbyLadders,holdPoint,planLadder} from '../src/shore/ladders.js'
import {bankGuide,bindBankHold,shoreCommand,sightBank,steerBank} from '../src/shore/controls.js'
import {shoreReading} from '../src/shore/reading.js'
import {footingPanel} from '../src/shore/panel.js'

// Day 23 of the travelling Last light run. In 12 cm of water against
// Brierwood's masonry, a wider-than-player capsule starts in collision.
const here=[8709.296127218202,131758.13880126015]
const tileData=new Land(new World('Halcyon')).generate(...here.map(tile),0,'survival','coarse')
for(const key of ['base','glass','near'])delete tileData[key]
function run(saved){
  const g=new Game({p:here.slice(),centre:here.slice(),seed:'Halcyon',town:'Brierwood',yaw:0},
    {mode:'survival',testKit:false,nonce:60230,rules:{...standardRules,population:0},saved})
  g.traffic.active=false
  g.integrate(structuredClone(tileData))
  g.readyAtSpawn(true)
  return {game:g,input:input(),keys:new Set(),playing:true,settings:{hints:true}}
}
function place(g,index=0){
  const fixture=nearbyLadders(g.space,here,45)[index]
  g.p=holdPoint(fixture)
  g.y=immersion(g,0)
  assert.ok(g.swimming)
  return fixture
}
const snapshot=g=>validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
const advance=(g,hz,until=1)=>{
  const i=input()
  for(let frame=0;g.vault&&g.vault.progress<until;frame++){
    assert.ok(frame<4*hz,'climb did not terminate')
    const p=g.p
    g.update(1/hz,i)
    assert.ok(dist(p,g.p)<6/hz,'skipped the climb')
  }
}

test('space finds the canal rungs and a second explicit input climbs at each movement rate',()=>{
  for(const hz of [30,60,120]){
    const app=run(),g=app.game,health=g.health,start=g.p
    assert.ok(g.swimming&&g.space.solid(g.p,g.y,.375,1.74)&&!g.space.solid(g.p,g.y,.33,1.74))
    assert.equal(sightBank(app),true)
    const guide=bankGuide(g),r=guide.route
    assert.ok(r.ladder&&r.metres>5&&r.metres<6)
    assert.deepEqual(r.p,bankPlans(g)[0].p)
    assert.match(footingPanel(app,g),/Quay ladder/)
    assert.deepEqual(g.p,start)
    for(let n=0;n<hz*5&&!guide.arrived;n++){
      app.input.w=true
      steerBank(app,1/hz)
      g.update(1/hz,app.input)
    }
    assert.ok(guide.arrived&&g.swimming&&!g.vault)
    // A held approach must not overshoot or start the climb.
    for(let n=0;n<hz;n++){
      app.input.w=true
      steerBank(app,1/hz)
      assert.equal(app.input.w,false)
      g.update(1/hz,app.input)
    }
    assert.match(shoreReading(g,app.settings),/Climb ladder/)
    steerBank(app,1/hz)
    assert.equal(bankGuide(g),undefined)
    assert.equal(sightBank(app),false)
    g.update(1/hz,{...input(),jump:true})
    assert.equal(g.vault?.kind,'ladder')
    const {land}=g.vault
    advance(g,hz)
    assert.deepEqual(g.p,land)
    assert.ok(!g.swimming&&!g.space.water(g.p,g.y)&&!g.air)
    assert.equal(g.y,g.space.ground(g.p,g.y))
    assert.equal(g.health,health)
  }
})

test('mid-climb saves restore at either end and peer motion follows the rungs',()=>{
  const g=run().game,fixture=place(g,2)
  assert.ok(planLadder(g).high>2.5)
  g.update(1/60,{...input(),jump:true})
  const {start,land}=g.vault
  advance(g,60,.31)
  const left=peerAction(g)
  assert.equal(left.vault.fixture,undefined)
  const wet=run(snapshot(g)).game
  assert.ok(wet.swimming&&planLadder(wet))
  assert.deepEqual(wet.p,start)
  advance(g,60,.9)
  const right=peerAction(g),actor={p:start,yaw:0}
  sampleAction(actor,left,right,.5,.1)
  assert.ok(dist(actor.p,holdPoint(fixture))<.001)
  assert.ok(dist(actor.p,lerp(start,land,.5))>.5)
  assert.ok(actor.y>left.vault.y&&actor.y<fixture.top)
  const dry=run(snapshot(g)).game
  assert.deepEqual(dry.p,land)
  assert.ok(!dry.swimming&&!dry.air)
  assert.equal(dry.y,fixture.top)
})

test('blocked landings never become exits and a newly blocked climb reverses along the same rungs',()=>{
  for(const hz of [30,60,120])for(const when of [.02,.3,.68,.9]){
    const g=run().game,f=place(g),s=g.space
    const start=g.p
    g.walk({...input(),jump:true},1/hz)
    advance(g,hz,when)
    const {land,floor}=g.vault
    const before=peerAction(g)
    s.index(s.get(land),[{a:land,b:land,y:floor,h:2,r:.28}])
    g.walk(input(),1/hz)
    assert.ok(g.vault.returning)
    assert.ok(snapshot(g).swimming)
    const actor={p:g.p,yaw:0}
    sampleAction(actor,before,peerAction(g),.5,.5/hz)
    assert.ok(actor.vault.progress<before.vault.progress)
    advance(g,hz)
    assert.ok(g.swimming)
    assert.deepEqual(g.p,start)
    assert.equal(planLadder(g),undefined)
    assert.ok(bankPlans(g).every(r=>r.ladder!==f))
  }
})

test('a missing fixture, obstructed pull, low stamina and approach through the wall prevent a climb',()=>{
  const app=run(),g=app.game,s=g.space,r=bankPlans(g)[0]
  assert.ok(bankStroke(g,r))
  const f=place(g),at=g.p
  g.stamina=8
  assert.ok(sightBank(app))
  g.walk({...input(),jump:true},1/60)
  assert.ok(!g.vault)
  g.stamina=80
  g.p=add(f.p,f.u,.4)
  assert.ok(!planLadder(g))
  g.p=at
  const q=add(f.p,f.u,-.48)
  s.index(s.get(q),[{a:q,b:q,y:f.top+.6,h:.17,r:.12}])
  assert.ok(!planLadder(g))
  s.remove(f.sector)
  assert.ok(!bankStroke(g,r))
})

test('lifting a finger cannot activate a button that replaced Hold to swim',()=>{
  const app=run(),g=app.game,listeners={}
  const host={addEventListener:(type,fn)=>listeners[type]=fn,setPointerCapture(){}}
  bindBankHold(app,host)
  assert.ok(sightBank(app))
  listeners.pointerdown({button:0,pointerId:4,target:{closest:()=>true},preventDefault(){}})
  place(g)
  steerBank(app,1/30)
  listeners.pointerup({pointerId:4})
  let clicks=0
  const click={detail:1,preventDefault(){},stopPropagation(){clicks++}}
  listeners.click(click)
  assert.equal(clicks,1)
  assert.ok(!g.vault&&!app.input.jump)
  listeners.pointerdown({button:0,pointerId:5,target:{closest:()=>false}})
  listeners.click(click)
  assert.equal(clicks,1)
  shoreCommand(app,'climb',assert.fail)
  assert.ok(app.input.jump)
  g.walk(app.input,1/30)
  assert.ok(g.vault)
})
