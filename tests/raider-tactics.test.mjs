import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {dist,dist2} from '../src/geo.js'
import {validRaidState} from '../src/raid-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {arms,legs,leftLeg} from '../src/injury.js'

function scene(options={},tile=house()){
  const g=world(options,tile)
  g.raids.update(0)
  const [team]=g.raids.groups.values(),crew=team.members
  const site=g.raids.sites.get(team.id)
  return {g,team,crew,site}
}

const run=(g,t,controls)=>advance(g,t,controls,30)
const outside=(g,a)=>!g.space.room(a.p,a.y)
const distance=(crew,p)=>Math.min(...crew.map(a=>dist(a.p,p)))
const save=g=>JSON.parse(JSON.stringify(g.snapshot()))

test('a quiet house rotates patrols and keeps the entrance covered',()=>{
  const {g,crew,team}=scene()
  const sounds=[]
  g.sound=(id,p,volume,y,a)=>{if(crew.includes(a))sounds.push([id,p,volume,y])}
  run(g,12)
  assert.equal(team.phase,'idle')
  assert(crew.filter(a=>a.travel>2).length>=2)
  assert(crew.some(a=>dist(a.p,a.post)<.6))
  assert(crew.every(a=>!outside(g,a)&&!a.shots))
  assert(sounds.some(([id,p,v,y])=>(id==='floor'||id==='step')&&p&&v>0&&y===0))
  assert.equal(g.space.open.size,0)
})

test('a distraction sends a scout through the doorway, sweeps the last clue, then returns home',()=>{
  const {g,crew,team}=scene()
  g.p=[-11,-24]
  g.crouch=true
  const clue=[7,-10],states=new Set()
  g.horde.hear(clue,47,8,true)
  run(g,.36)
  assert.equal(team.phase,'investigate')
  assert(crew.some(a=>a.state==='investigate'))
  assert(!g.raids.notice||g.raids.notice.phase==='investigate')
  let nearest=100
  for(let i=0;i<90;i++){
    run(g,.3)
    nearest=Math.min(distance(crew,clue),nearest)
    for(const a of crew)states.add(a.state)
    assert(crew.some(a=>!outside(g,a)),'home is defended')
    assert(!crew.some(a=>a.shots))
    assert.equal(g.health,100)
  }
  assert(nearest<1.6,'checked the actual source')
  assert(states.has('search'))
  assert(states.has('return'))
  assert.equal(team.phase,'idle')
  assert(crew.every(a=>!outside(g,a)))
})

test('a sprint outside the blind wall brings a patrol around the building, quiet passage does not',()=>{
  for(const silent of [true,false]){
    const {g,team,crew}=scene()
    g.p=[-7.6,-21]
    g.crouch=silent
    run(g,.65,{s:true,run:!silent,slow:silent})
    run(g,1.5)
    assert.equal(team.phase,silent?'idle':'investigate')
    if(silent)continue
    assert(!crew.some(a=>a.shots))
    const last=team.trail.p.slice()
    g.p=[9,-23]
    g.crouch=true
    let nearest=100
    for(let i=0;i<49;i++){
      run(g,.2)
      nearest=Math.min(distance(crew,last),nearest)
      assert(!crew.some(a=>a.shots))
    }
    assert(nearest<2,'checked the original side, not the new hidden position')
  }
})

test('an investigator who actually finds someone gives a full warning before firing',()=>{
  const {g,crew,team}=scene()
  g.p=[6,-4]
  g.horde.hear(g.p,74,2)
  for(let i=0;i<80&&team.phase!=='warn';i++)run(g,.15)
  assert.equal(team.phase,'warn')
  assert(g.raids.notice.end-g.time>5)
  run(g,4.5)
  assert(!crew.some(a=>a.shots))
  g.p=[21,2]
  run(g,1)
  assert.equal(g.raids.notice?.phase,'safe')
  run(g,8)
  assert.equal(g.health,100)
  assert(crew.every(a=>!outside(g,a)))
})

test('angry sentries push out after a retreating shooter and pursue on the street',()=>{
  const {g,crew,team}=scene()
  g.space.open.add('willow/5')
  g.p=[0,-10]
  g.raids.hurt(crew[0],18,{from:g.p})
  run(g,4,{s:true,run:true})
  assert.equal(team.phase,'hostile')
  assert(crew.some(a=>outside(g,a)&&a.travel>4),'a mobile guard followed')
  const d=distance(crew,g.p)
  run(g,2.3)
  assert(distance(crew,g.p)<d-2,'continued closing')
  assert(crew.some(a=>a.shots))
  assert(crew.some(a=>!outside(g,a)),'reserve did not abandon the house')
})

test('a search checkpoint keeps the whole route, the threat clock and the wounded scout outdoors',()=>{
  const {g,crew,team}=scene()
  g.p=[-11,-24]
  g.horde.hear([12,-8],47,8,true)
  run(g,5)
  const scout=crew.find(a=>outside(g,a))
  assert(scout)
  scout.missing=leftLeg
  const saved=save(g)
  validateSurvivor(saved)
  const next=scene({saved})
  const actor=next.g.raids.actors.get(scout.id)
  assert.equal(actor.missing,leftLeg)
  assert.equal(next.team.phase,'investigate')
  assert.equal(next.team.remaining,team.remaining)
  assert.deepEqual(next.team.trail.p,team.trail.p)
  assert(dist2(actor.p,scout.p)<.01)
  run(next.g,1.2)
  assert(actor.travel>.25&&actor.travel<2,'limps after resuming')
  for(const patch of [{p:[500,1]},{kind:'target'},{y:null}]){
    const copy=structuredClone(saved)
    Object.assign(copy.raids.groups[0].trail,patch)
    assert.equal(validRaidState(copy),false)
  }
})

test('loss of support changes the fight, and a disabled gun never fires',()=>{
  const {g,crew}=scene()
  const [chief,scout,medic,watch]=crew
  chief.missing=arms;scout.missing=legs;medic.missing=arms;watch.missing=arms
  g.space.open.add('willow/5')
  g.p=[0,-12]
  g.raids.hurt(chief,15,{from:g.p})
  run(g,9)
  assert.equal(g.health,100)
  assert(crew.every(a=>!a.shots))
  assert.equal(scout.travel,0)
  assert(crew.some(a=>a.travel>1&&a.state==='retreat'))
})
