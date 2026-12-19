import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {leftArm,rightLeg} from '../src/injury.js'
import {validateSurvivor} from '../src/survivor-save.js'

const save=g=>validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
function occupied(saved){
  const g=world({saved},house())
  g.raids.update(0)
  return g
}

test('a survivor returns to the same injured raider after a checkpoint and unloading the district',()=>{
  const g=occupied(),a=[...g.raids.actors.values()][0]
  assert(g.raids.hurt(a,147,{part:leftArm,weapon:'warden',from:[0,-14]}))
  assert.equal(a.missing,leftArm)
  assert(a.hp>0)
  const b=occupied(save(g)),injured=b.raids.actors.get(a.id)
  assert.equal(injured.missing,leftArm)
  const first=injured.hp
  assert.equal(b.raids.hurt(injured,147,{part:leftArm,weapon:'warden',from:[0,-14]}),false)
  assert.equal(injured.hp,first)
  assert(b.raids.hurt(injured,147,{part:rightLeg,weapon:'warden',from:[0,-14]}))
  b.p=[330,-60]
  b.raids.update(1)
  assert(!b.raids.actors.size)
  const away=save(b)
  const back=occupied({...away,p:[0,0]})
  assert.equal(back.raids.actors.get(a.id).missing,leftArm|rightLeg)
  assert.equal(back.raids.actors.get(a.id).hp,injured.hp)
  assert(!back.drops.length)
  for(const mask of [-1,16,1.1,true,null,'3']){
    const own=save(back)
    own.raids.groups[0].members[0].missing=mask
    assert.throws(()=>validateSurvivor(own),/raider/i)
    const split=structuredClone(away)
    split.raids.scars[0][2]=mask
    assert.throws(()=>validateSurvivor(split),/raider/i)
  }
})
