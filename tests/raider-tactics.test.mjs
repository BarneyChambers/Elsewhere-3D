import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {dist,dist2,heading,sub} from '../src/geo.js'
import {validRaidState} from '../src/raid-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {arms,legs,leftLeg} from '../src/injury.js'
import {raidRows,receiveRaids} from '../src/raid-channel.js'
import {useDoor} from '../src/interaction.js'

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
  assert(!g.space.open.has('willow/5'))
})

test('returning guards secure only their own intact entrance, after the last scout is inside',()=>{
  for(const owner of ['watch','guest','broken','reopen']){
    const {g,team,site}=scene()
    const door=site.door
    g.p=[-11,-24]
    g.crouch=true
    if(owner==='guest')g.space.open.add(door.id)
    if(owner==='broken')g.doorDamage[door.id]=4
    g.horde.hear([7,-10],47,8,true)
    run(g,6)
    assert(g.space.open.has(door.id))
    assert(team.members.some(a=>outside(g,a)))
    if(owner==='reopen'){
      assert(useDoor(g,door))
      assert(useDoor(g,door))
    }
    const saved=save(g)
    validateSurvivor(saved)
    const home=saved.raids.groups.find(group=>group.id===team.id)
    assert.equal(home.unlatched,owner==='watch'?true:undefined)
    assert(!validRaidState({...saved,raids:{...saved.raids,groups:[{...home,unlatched:'open'}]}}))
    const next=scene({saved})
    let closed=0
    next.g.sound=id=>{
      if(id!=='doorShut')return
      closed++
      assert(next.crew.every(a=>!outside(next.g,a)))
      assert(distance(next.crew,door.p)<1.61)
    }
    run(next.g,24)
    assert(next.crew.every(a=>!outside(next.g,a)))
    assert.equal(closed,owner==='watch'?1:0,owner)
    assert.equal(next.g.space.open.has(door.id),owner!=='watch')
    assert.equal(next.team.phase,'idle')
  }
})

test('a guard waits for the doorway to clear even when the last witness has moved away',()=>{
  const {g,site,team}=scene(),door=site.door
  let blocked=true,checks=0
  g.occupiedByPeer=f=>{
    if(f.id!==door.id)return false
    checks++
    return blocked
  }
  g.p=[-11,-24]
  g.crouch=true
  g.horde.hear([7,-10],47,8,true)
  for(let i=0;i<270&&!checks;i++)run(g,.1)
  assert(checks&&team.lockup)
  assert(g.space.open.has(door.id))
  assert(team.members.every(a=>!outside(g,a)))
  const guard=team.lockup.actor
  g.p=[-51,-12]
  run(g,.7)
  assert(g.space.open.has(door.id))
  assert.equal(guard.state,'guard')
  blocked=false
  run(g,.7)
  assert(!g.space.open.has(door.id))
  assert(!team.lockup)
})

test('real footsteps and distinct search signals reach both listeners without replay or idle chatter',()=>{
  const {g}=scene(),other=world({},house())
  const signals=new Set(['raidInvestigate','raidSearch','raidReturn'])
  const sync=()=>{other.time=g.time;receiveRaids(other,[raidRows(g,g.p),null],g.time)}
  const recording=t=>{
    const calls=[],steps=[]
    t.sound=(id,p,v,y,a)=>{
      if(signals.has(id))calls.push(id)
      if(a?.group&&(id==='floor'||id==='step'))steps.push([id,p,v,y])
    }
    return {calls,steps}
  }
  const local=recording(g),remote=recording(other)
  g.p=other.p=[-8,-20]
  g.crouch=true
  sync()
  for(let i=0;i<100;i++){run(g,.1);sync()}
  for(const r of [local,remote])assert.deepEqual(r.calls,[])
  g.horde.hear([5,-10],47,8,true)
  for(let i=0;i<240;i++){
    run(g,.1)
    sync()
    const n=remote.steps.length
    sync()
    assert.equal(n,remote.steps.length)
  }
  for(const r of [local,remote]){
    assert.deepEqual(r.calls,[...signals])
    assert(r.steps.some(s=>s[0]==='step'))
    assert(r.steps.some(s=>s[0]==='floor'))
  }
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
  const {g,crew,team,site}=scene()
  g.p=[6,-4]
  g.horde.hear(g.p,74,2)
  for(let i=0;i<80&&team.phase!=='warn';i++)run(g,.15)
  assert.equal(team.phase,'warn')
  assert(g.raids.notice.end-g.time>5)
  assert(distance(crew,g.raids.notice.p)<.4,'the call came from the investigator')
  assert(dist(g.raids.notice.p,site.p)>3,'the warning did not point back to an empty doorway')
  run(g,4.5)
  assert(!crew.some(a=>a.shots))
  g.p=[21,2]
  run(g,1)
  assert.equal(g.raids.notice?.phase,'safe')
  run(g,8)
  assert.equal(g.health,100)
  assert(crew.every(a=>!outside(g,a)))
})

test('a scout on a long detour gets one bounded extension that survives a checkpoint',()=>{
  const {g,team}=scene()
  g.p=[-11,-24]
  g.horde.hear([10,-5],47,8,true)
  run(g,2.5)
  const scout=team.scouts[0]
  assert(scout.speed>0)
  team.remaining=1.18
  team.trail.age=16.27
  team.think=0
  g.raids.update(.03)
  assert(team.remaining>6&&team.remaining<7.2)
  const restored=scene({saved:save(g)})
  restored.team.remaining=.1
  restored.team.trail.age=23
  run(restored.g,.6)
  assert.equal(restored.team.phase,'idle')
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

test('a running lure survives a checkpoint without a second throw or a new guard search timer',()=>{
  const {g,team}=scene()
  g.p=[-15,-9];g.camYaw=Math.PI/2
  assert(g.use('lure'))
  run(g,2)
  assert.equal(team.phase,'investigate')
  const saved=save(g)
  validateSurvivor(saved)
  assert.equal(saved.lures.length,1)
  const next=world({saved},house())
  next.readyAtSpawn(true)
  assert.deepEqual(next.lure,g.lure)
  assert(!next.bag.lure)
  const [e]=next.horde.sounds.events
  assert(e.decoy&&e.radius===47)
  assert.equal(e.at,g.lure.until-8)
  const before=team.remaining
  run(next,.5)
  const crew=next.raids.groups.get(team.id)
  assert(crew.remaining<before&&crew.trail.age>=2)
  const again=world({saved:save(next)},house())
  again.readyAtSpawn(true)
  assert.equal(again.lure.until,g.lure.until)
  run(again,5.6)
  assert(!again.horde.sounds.events.some(e=>e.lure))
  assert(!Object.hasOwn(save(again),'lures'))
})

test('overlapping lures use the remaining time on the room clock and reject implausible saves',()=>{
  const {g}=scene()
  g.p=[-15,-9];g.camYaw=Math.PI/2
  g.bag.lure=2
  assert(g.use('lure'))
  run(g,1)
  g.camYaw=0
  assert(g.use('lure'))
  run(g,.5)
  const s=save(g)
  assert.equal(s.lures.length,2)
  validateSurvivor(s)
  for(const [time,count] of [[0,2],[s.time,2],[s.time+7,1],[s.time+9,0]]){
    const next=world({saved:structuredClone(s)},house())
    next.time=time
    next.readyAtSpawn(true)
    assert.equal(next.horde.sounds.events.filter(e=>e.lure).length,count)
    if(count)assert(Math.abs(next.lure.until-(7.5+Math.min(time,s.time)))<.001)
    else assert(!next.lure)
  }
  const e=s.lures[0]
  for(const lures of [null,Array(9).fill(e),[null],[{...e,p:[]}],[{...e,until:s.time+9}],[{...e,until:0}],[{...e,y:32001}],s.lures.slice().reverse()]){
    assert.throws(()=>validateSurvivor({...s,lures}),/lure/i)
  }
  assert.throws(()=>validateSurvivor({...s,lures:[{...e,y:NaN}]}),/saved values/i)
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
  assert.equal(g.raids.danger(),false)
  assert.equal(g.raids.receive(chief,18),false)
  assert(!g.raids.notice||g.raids.notice.phase!=='hostile')
})

test('a warning brings a guard to the latch and a sustained gunfight makes a shooter change position',()=>{
  const {g,team,crew,site}=scene()
  g.p=[0,-11]
  run(g,3)
  assert.equal(team.phase,'warn')
  assert(distance(crew,site.p)<1.65)
  assert(!g.space.open.has(site.door.id))
  assert.equal(g.health,100)
  run(g,2.4)
  assert(!g.space.open.has(site.door.id))
  let moved=false
  const points=new Map()
  for(let i=0;i<40;i++){
    run(g,.13)
    for(const a of crew){
      if(!a.shots)continue
      if(!points.has(a))points.set(a,a.p.slice())
      if(dist(a.p,points.get(a))>.55)moved=true
    }
  }
  assert(g.space.open.has(site.door.id))
  assert(moved)
})

test('a reloading guard cannot fire on the first frame of rising from cover',()=>{
  const {g,crew,team,site}=scene()
  const [a,...rest]=crew
  for(const b of rest)g.raids.hurt(b,300,{infected:true})
  g.space.open.add(site.door.id)
  g.p=[0,-12]
  a.p=[0,-19]
  a.yaw=heading(sub(g.p,a.p))
  a.crouched=true
  a.state='reload'
  team.phase='hostile'
  team.think=0
  team.remaining=7
  run(g,.15)
  assert.equal(a.crouched,false)
  assert.equal(a.shots,0)
  run(g,.75)
  assert.equal(a.shots,1)
})
