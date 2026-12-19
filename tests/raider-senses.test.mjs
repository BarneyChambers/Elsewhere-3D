import test from 'node:test'
import assert from 'node:assert/strict'
import {house} from './raid-house.mjs'
import {advance,world} from './fixture.mjs'
import {listenOut} from '../src/raider-senses.js'
import {useDoor} from '../src/interaction.js'
import {raidNotice,receiveRaids,validRaidChannel} from '../src/raid-channel.js'

function scene(){
  const g=world({},house())
  g.raids.update(0)
  const [team]=g.raids.groups.values()
  return {g,team}
}

test('a crouched survivor can slip behind the room watch, yet a direct approach is challenged',()=>{
  const {g,team}=scene()
  g.crouch=true
  g.p=[0,-24.9]
  advance(g,.96,{d:true,slow:true})
  assert(g.p[0]>.5,'walked behind the sentries')
  assert(!g.raids.notice)
  assert.equal(team.phase,'idle')
  g.p=[0,-10.2]
  advance(g,.89)
  assert(!g.raids.notice,'concealed below the closed entrance')
  g.crouch=false
  advance(g,.4)
  assert.equal(g.raids.notice?.phase,'warn')
  assert.equal(g.health,100)
})

test('a quiet glimpse through an open entrance takes longer to confirm than a torch in plain view',()=>{
  for(const light of [false,true]){
    const {g}=scene()
    g.space.open.add('willow/5')
    g.p=[0,-10.7]
    g.crouch=true
    g.torch=light
    advance(g,.32)
    if(light)assert.equal(g.raids.notice?.phase,'warn')
    else{
      assert(!g.raids.notice)
      advance(g,1.1)
      assert.equal(g.raids.notice?.phase,'warn')
    }
  }
})

test('a solid return wall hides a crouched player even with their torch on',()=>{
  const {g}=scene()
  g.p=[-6.72,-20]
  g.crouch=true
  g.torch=true
  advance(g,1.8)
  assert(!g.raids.notice)
  assert.equal(g.health,100)
})

test('crouching or dimming the torch in clear sight cannot reset the warning',()=>{
  for(const lit of [false,true]){
    const {g,team}=scene()
    g.space.open.add('willow/5')
    g.p=[0,-10.7];g.crouch=g.torch=lit
    advance(g,.19)
    assert.equal(team.phase,'warn')
    const end=g.raids.notice.end
    g.crouch=true;g.torch=false
    advance(g,.26)
    assert.equal(team.phase,'warn')
    assert.equal(g.raids.notice.end,end)
    advance(g,5.4)
    assert.equal(team.phase,'hostile')
  }
})

test('breaking sight after a challenge cannot revive the glimpse that led to it',()=>{
  const {g,team}=scene()
  g.space.open.add('willow/5')
  g.p=[0,-10.7];g.crouch=true
  for(let i=0;i<100&&team.phase==='idle';i++)advance(g,1/60)
  assert.equal(team.phase,'warn')
  g.p=[-8,-20]
  advance(g,.46)
  assert.equal(g.raids.notice.phase,'safe')
  assert.equal(team.phase,'idle')
  assert(!team.trail)
  advance(g,3)
  assert.equal(team.phase,'idle')
})

test('a listener hears a real sprint through the wall, never tracks the survivor from that clue',()=>{
  for(const crouch of [true,false]){
    const {g,team}=scene()
    g.p=[-7.1,-20]
    g.crouch=crouch
    g.speed=crouch?1.2:5
    g.volume=crouch?2.7:25
    g.horde.sounds.sample(g)
    const clue=listenOut(g,team)
    if(crouch)assert.equal(clue,undefined)
    else{
      assert.equal(clue.kind,'step')
      g.p[0]-=8
      assert.deepEqual(clue.p,[-7.1,-20])
      assert.equal(listenOut(g,team),undefined,'a single footfall is spent')
    }
  }
})

test('a live distraction wins over weaker sound and spent, underground or friendly noise is ignored',()=>{
  const {g,team}=scene()
  const heard=()=>listenOut(g,team)
  g.horde.hear([0,-16],74,1,true,0,team.id)
  g.horde.hear([-1,-14],130,.1)
  g.time+=.3
  g.horde.hear([0,-17],98,1,true,-6)
  g.horde.sounds.events.at(-1).metro=true
  assert.equal(heard(),undefined)
  g.horde.hear([0,-13],47,8,true)
  g.horde.hear([0,-16],14,.6)
  const clue=heard()
  assert.deepEqual(clue.p,[0,-13])
  assert.equal(clue.kind,'lure')
  assert.equal(heard(),undefined)
})

test('a point-blank lure throw stays on the survivor’s side of closed doors and walls',()=>{
  for(const x of [0,-4]){
    const {g,team}=scene()
    g.p=[x,-15.5]
    assert(g.use('lure'))
    const clue=listenOut(g,team)
    assert.equal(clue.kind,'lure')
    assert.deepEqual(clue.p,g.lure.p)
    assert(clue.p[1]>-16&&clue.p[1]<=g.p[1])
  }
})

test('an open entrance allows the lure through and the clue belongs on the landing floor',()=>{
  const {g,team}=scene()
  g.p=[0,-5];g.y=.38
  g.space.open.add('willow/5')
  assert(g.use('lure'))
  const clue=listenOut(g,team)
  assert(clue.p[1]<-16)
  assert.equal(clue.y,g.space.ground(g.lure.p,g.y))
  assert.equal(g.lure.y,clue.y)
  assert.notEqual(clue.y,g.y)
})

test('a latch carries inside the house but a scout opening their own door generates no new lead',()=>{
  const {g,team}=scene()
  const {door}=g.raids.sites.get(team.id)
  assert(useDoor(g,door))
  assert.deepEqual(listenOut(g,team).p,door.p)
  assert(useDoor(g,door,team.id))
  assert.equal(listenOut(g,team),undefined)
})

test('a glimpse builds in the open, vanishes behind cover and sends a guard to the old position',()=>{
  const {g,team}=scene()
  g.space.open.add('willow/5')
  g.p=[0,-10.7]
  g.crouch=true
  advance(g,.32)
  const low=g.raids.glance?.amount
  assert(low>0&&low<.75)
  advance(g,.24)
  const signal=raidNotice(g,null,g.raids.glance)
  assert(signal.amount>low&&signal.amount<1)
  assert(!signal.p,'no position for the compass or map')
  assert(!g.raids.notice)
  assert(validRaidChannel([[],signal]))
  for(const amount of [-1,1.2,NaN,null])assert(!validRaidChannel([[],{...signal,amount}]))
  const viewer=world()
  receiveRaids(viewer,[[],signal],g.time,5)
  assert(!viewer.raids.notice)
  assert.equal(viewer.raids.glance.amount,signal.amount)
  assert.equal(viewer.raids.glance.until,signal.until+5)
  g.p=[-8,-20]
  advance(g,1.1)
  assert(!g.raids.glance)
  assert(!g.raids.notice)
  assert.equal(team.phase,'investigate')
  assert.deepEqual(team.trail.p,[0,-10.7])
  assert.equal(team.trail.kind,'glimpse')
  assert.equal(g.health,100)
})
