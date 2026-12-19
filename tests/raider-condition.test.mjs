import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {SharedState,restoreState} from '../src/shared-state.js'
import {checkpoint} from '../src/coop-save.js'
import {applyFrame,encodeFrame} from '../src/server-frame.js'
import {house} from './raid-house.mjs'
import {leftArm,leftLeg,rightLeg} from '../src/injury.js'
import {raiderHeight} from '../src/raider-injury.js'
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
  for(const mask of [-1,15,16,1.1,true,null,'3']){
    const own=save(back)
    own.raids.groups[0].members[0].missing=mask
    assert.throws(()=>validateSurvivor(own),/raider/i)
    const split=structuredClone(away)
    split.raids.scars[0][2]=mask
    assert.throws(()=>validateSurvivor(split),/raider/i)
  }
})

test('a client sees the injured limb, the hit impulse and movement heading, then exports the same wound',()=>{
  const host=occupied(),viewer=occupied(),[a]=host.raids.actors.values()
  viewer.serverReplica=true
  const tx={},rx={}
  const send=()=>JSON.parse(encodeFrame(host,tx).raw)
  assert(applyFrame(viewer,send(),rx))
  assert(host.raids.hurt(a,148,{part:rightLeg,weapon:'warden',from:[0,-14]}))
  a.moveYaw=1.8
  const frame=send()
  assert(applyFrame(viewer,frame,rx))
  const copy=viewer.raids.actors.get(a.id)
  assert.equal(copy.hitPart,rightLeg)
  assert(Math.abs(a.hitYaw-copy.hitYaw)<.001)
  assert(Math.abs(a.hitForce-copy.hitForce)<.001)
  assert.equal(copy.missing,rightLeg)
  assert.equal(copy.moveYaw,1.8)
  assert.equal(occupied(save(viewer)).raids.actors.get(a.id).missing,rightLeg)
  for(const [index,value] of [[14,22],[14,15],[15,19],[16,Infinity],[17,1.2],[18,'2'],[19,1]]){
    const corrupt=structuredClone(frame)
    corrupt.raids[0].find(row=>row[0]===a.id)[index]=value
    assert.throws(()=>applyFrame(viewer,corrupt,{}),/Invalid actor/)
  }
})

test('a remote observer sees one continuous fall, even when another bullet lands during it',()=>{
  const host=occupied(),viewer=occupied(),[a]=host.raids.actors.values()
  viewer.serverReplica=true
  const tx={},rx={}
  const sync=()=>assert(applyFrame(viewer,JSON.parse(encodeFrame(host,tx).raw),rx))
  host.time=viewer.time=4
  a.missing=leftLeg
  sync()
  const standing=raiderHeight(a,host.time)
  assert(host.raids.hurt(a,148,{part:rightLeg,weapon:'warden',from:[0,-14]}))
  sync()
  const copy=viewer.raids.actors.get(a.id)
  assert.equal(raiderHeight(copy,viewer.time),standing)
  host.time=viewer.time=4.21
  assert(host.raids.hurt(a,6))
  sync()
  assert.equal(copy.groundedAt,4)
  assert(raiderHeight(copy,viewer.time)<standing)
  assert(raiderHeight(copy,viewer.time)>raiderHeight(copy,4.5))
  assert.equal(raiderHeight(copy,4.5),raiderHeight(copy))
})

test('a shared room preserves both independent wounds when private survivors reunite',()=>{
  const settings={seed:'Unit',mode:'survival',nonce:9}
  const home=()=>{
    const g=world(settings,house())
    g.readyAtSpawn()
    return g
  }
  const host=home(),visitor=home(),state=new SharedState(settings)
  state.bind('host',host)
  const [chief]=host.raids.actors.values()
  host.raids.hurt(chief,140,{part:leftArm,weapon:'warden',from:[0,-11]})
  const source=visitor.raids.actors.get(chief.id)
  visitor.raids.hurt(source,140,{part:rightLeg,weapon:'warden',from:[0,-11]})
  const {shared}=state.checkpoint('host')
  const old=checkpoint(visitor,false).personal
  const saved=restoreState(settings,old,shared)
  const back=world({...settings,saved},house())
  assert.equal(back.raids.actors.get(chief.id).missing,leftArm|rightLeg)
  state.bind('guest',back,old)
  assert.equal(host.raids.actors.get(chief.id).missing,leftArm|rightLeg)
  assert(!host.drops.some(d=>d.id==='drop/'+chief.id))
})
