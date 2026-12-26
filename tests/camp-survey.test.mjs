import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {bindings} from '../src/key-bindings.js'
import {campSurvey,campSearchPanel,useCampSurvey} from '../src/camp/survey.js'
import {campPanel} from '../src/camp/panel.js'
import {planCamp,refreshCamp,cancelCamp,confirmCamp} from '../src/camp-plan.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {restoreDirections} from '../src/itinerary.js'
import {dist,tile} from '../src/geo.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'

function pack(mode='survival'){
  const g=world({mode,testKit:false})
  g.readyAtSpawn(false)
  g.p=[0,0];g.y=g.camYaw=0;g.bag={bedroll:1,collector:1}
  return g
}
function choose(g,kit){
  const groundPlan=campSurvey(g,kit)
  return {game:g,data:{campView:'bench',groundKit:kit,groundPlan},
    startPlacement(type,source,turn){
      g.placement={type,source,turn}
      refreshCamp(g)
      return true
    }}
}

test('the journal still works during placement, and checking, turning and cancelling a site consume no equipment',()=>{
  const g=pack(),app=choose(g,'bedroll')
  assert.equal(bindings.resolve('place',{code:'KeyJ'}).id,'journal')
  assert.match(campPanel(app,g),/Preview on the ground/)
  assert.match(campPanel(app,g),/Rain barrel/)
  assert.ok(useCampSurvey(app,'preview'))
  assert.deepEqual(g.placement.plan,app.data.groundPlan.site)
  cancelCamp(g)
  assert.equal(g.bag.bedroll,1)
  assert.equal(g.structures.length,0)
  assert.ok(useCampSurvey(app,'preview'))
  assert.ok(confirmCamp(g))
  assert.equal(g.bag.bedroll,undefined)
  assert.equal(useCampSurvey(app,'preview'),false)
  assert.equal(g.structures.length,1)
})

test('camp searches respect threats, host ownership, mode, kit and changes to dry ground before preview',()=>{
  const g=pack()
  for(const id of ['snare','__proto__','wall','board','pennant'])assert.equal(campSurvey(g,id),undefined)
  const a=choose(g,'bedroll')
  for(const id of ['swimming','room','seat','flight','driving','board','serverReplica','vault','dead','pilot']){
    const old=g[id];g[id]=true
    assert.equal(campSurvey(g,'bedroll'),undefined)
    assert.equal(useCampSurvey(a,'preview'),false)
    g[id]=old
  }
  assert.equal(campSearchPanel(pack('explore'),{}),'')
  g.enemies.push({hp:14,p:[0,1]})
  assert.equal(useCampSurvey(a,'preview'),false)
  g.enemies.pop()
  g.space.water=()=>true
  assert.equal(useCampSurvey(a,'preview'),false)
  assert.equal(campSurvey(g,'collector'),undefined)
  assert.equal(g.placement,undefined)
})

test('bedroll on the Meridian riverbank finds a dry walk, rebuilds after reload and fits at the end',async()=>{
  const land=new Land(new World('Halcyon'))
  const p=[-1979117.9693829855,-815578.7408433504]
  const [i,j]=p.map(tile)
  const ring=[]
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
    const t=land.generate(a,b,0,'survival')
    for(const k of ['base','glass','near'])delete t[k]
    ring.push(t)
  }
  const build=saved=>{
    const g=world({mode:'survival',saved,testKit:false})
    g.seed='Halcyon'
    g.integrateRing(structuredClone(ring))
    g.p=p.slice();g.y=g.space.ground(p);g.camYaw=2.820883502116855
    g.bag={bedroll:1}
    g.updateContext()
    return g
  }
  const g=build()
  assert.ok(planCamp(g,'bedroll').reason)
  const app=choose(g,'bedroll'),plan=app.data.groundPlan
  assert.ok(plan?.metres>1&&plan.metres<60)
  app.show=id=>assert.equal(id,'map')
  assert.equal(useCampSurvey(app,'preview'),false)
  assert.ok(useCampSurvey(app,'guide'))
  assert.deepEqual(g.p,p)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  assert.equal(saved.navigation.ground,'camp')
  const h=build(saved)
  assert.ok(await restoreDirections(h,{}))
  assert.ok(dist(h.route.at(-1),plan.p)<.01)
  h.p=plan.p.slice();h.y=plan.y
  const end=choose(h,'bedroll')
  assert.ok(useCampSurvey(end,'preview'))
  assert.equal(h.bag.bedroll,1)
  assert.ok(confirmCamp(h))
  assert.equal(h.structures[0].type,'bedroll')
})
