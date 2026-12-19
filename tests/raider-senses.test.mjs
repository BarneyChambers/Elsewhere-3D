import test from 'node:test'
import assert from 'node:assert/strict'
import {house} from './raid-house.mjs'
import {advance,world} from './fixture.mjs'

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
