import test from 'node:test'
import assert from 'node:assert/strict'
import {terrain,followSketch} from '../tools/supply/ground.mjs'
import {journeys} from '../src/world-rules.js'
import {acceptSurvey,surveyPost} from '../src/relief/survey.js'
import {postDesk,postAction} from '../src/relief/work.js'
import {fieldStep,recoverWalk} from '../src/ground-walk.js'
import {groundSketch} from '../src/ground-sketch.js'
import {restoreDirections} from '../src/itinerary.js'
import {walkingRoute} from '../src/walking-route.js'
import {dist} from '../src/geo.js'

const work=(g,name,id)=>postAction(g,postDesk(g).offers.find(o=>
  o.action===name&&(id===undefined||o.id===id))?.key)

// Reproduce the stranded walker from day 86 of the Orchard trial.
// The old eight-way grid cannot leave this cell. A long, shallow
// traverse around the shoulder reaches a legal pennant site above.
test('follow an Orchard traverse on foot, save on the slope and still reach water',async()=>{
  const world=terrain('orchard',journeys['Last light'])
  const base=world.load()
  assert.ok(acceptSurvey(base,surveyPost(base),'face'))
  assert.ok(work(base,'start'))
  if(!base.bag.water)assert.ok(base.give('water'))
  assert.ok(work(base,'stores',2))
  base.p=[-1979090.3065014468,-815581.4768524311]
  world.populate(base)
  base.y=base.space.ground(base.p)
  base.camYaw=339.03020719989803
  base.updateContext()
  const plan=surveyPost(base)
  assert.ok(plan?.traverse>16&&plan.metres>35&&plan.points.length>3)
  assert.match(groundSketch(base,plan),/Follow the bends.*m up/)
  const direct=walkingRoute(base.space,base.p,base.y,plan.p,p=>dist(p,plan.p)<.7,1400,fieldStep)
  assert.equal(direct.points,undefined)
  assert.equal(acceptSurvey(base,plan,'face'),false)
  assert.ok(acceptSurvey(base,plan,'mark'))
  assert.equal(base.postRun.stamps,2)
  for(const hz of [30,60,120]){
    const g=world.reload(base)
    assert.ok(await restoreDirections(g,{}))
    const points=g.route.slice(0,Math.floor(g.route.length/2)+1)
    assert.ok(followSketch(g,{points,p:points.at(-1)},hz))
    const resume=world.reload(g)
    assert.ok(await restoreDirections(resume,{}))
    assert.deepEqual(resume.route[0],resume.p)
    assert.deepEqual(resume.route.at(-1),plan.p)
    assert.ok(followSketch(resume,{points:resume.route,p:plan.p},hz))
    assert.ok(acceptSurvey(resume,surveyPost(resume),'face'))
    assert.ok(work(resume,'move'))
    resume.water=2
    assert.ok(work(resume,'serve','water'))
    assert.equal(resume.water,21)
    assert.equal(resume.postRun.stamps,1)
  }
  const here=base.p.slice()
  for(const kind of ['water','room','solid']){
    const saved=base.space[kind]
    base.space[kind]=p=>dist(p,here)>1.8
    assert.equal(recoverWalk(base,plan.p,'post',here),undefined)
    base.space[kind]=saved
  }
})
