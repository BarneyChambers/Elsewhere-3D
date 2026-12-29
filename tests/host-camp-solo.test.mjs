import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {restoreWorld} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {action,packAction} from '../src/server-actions.js'
import {moveAmount} from '../src/transfer-plan.js'
import {validateLocalCheckpoint,validateSurvivor} from '../src/survivor-save.js'
import {exportRun} from '../src/saves.js'

import {replayLocalCamp} from '../src/world-depth/host/owner/solo-camp.js'

const options={cacheScale:.06}
const source='drop/camp-kit'
const clone=value=>JSON.parse(JSON.stringify(value))

function spawn(world,saved){
  const {seed,home}=world
  const g=new Game({seed,p:home.p,centre:home.p,town:home.name,yaw:0},
    {mode:'explore',nonce:12,saved,testKit:false})
  g.integrate(new Land(world).generate(...home.p.map(tile),0))
  g.readyAtSpawn(Boolean(saved))
  const kit=g.drops.find(d=>d.id===source)
  assert.ok(kit)
  if(!saved){
    g.p=kit.p.slice()
    g.reveal(kit)
  }
  return {g,kit}
}

for(const seed of ['0','00']){
  test('one local camp wall and one owner receipt survive a cold Explore return on '+seed,async()=>{
    const {g,kit}=spawn(new World(seed,options))
    assert.equal(g.issuedCamp,true)
    assert.equal(g.bag.wall,undefined)
    assert.equal(g.cache[source].wall,1)
    const take=packAction('take','wall',kit,false,1)
    const untouched=clone(g.snapshot())
    const p=g.p.slice()
    g.p=[p[0]+12,p[1]-1]
    assert.equal(moveAmount(g,kit,'wall',1),0)
    assert.equal(g.cache[source].wall,1)
    assert.equal(g.campCommand,undefined)
    g.p=p
    const displaced={...kit,p:kit.p.slice()}
    assert.equal(moveAmount(g,displaced,'wall',1),0)
    assert.equal(g.cache[source].wall,1)
    assert.equal(g.campCommand,undefined)
    const files=Object.getOwnPropertyDescriptor(globalThis,'GAME_FILES')
    try{
      const pin=GENERATOR_ID.slice(0,40)
      globalThis.GAME_FILES={atlasPin:pin,release:{atlas:pin+'-wrong',generator:GENERATOR_ID}}
      assert.equal(action(g,take),false)
      assert.equal(g.campCommand,undefined)
      assert.equal(g.cache[source].wall,1)
    }finally{
      if(files)Object.defineProperty(globalThis,'GAME_FILES',files)
      else delete globalThis.GAME_FILES
    }
    const exchange=g.exchange
    try{
      g.exchange=()=>false
      assert.equal(g.transfer(kit,'wall',1),0)
      assert.equal(g.campCommand,undefined)
      assert.deepEqual(g.cache[source],untouched.cache[source])
      assert.deepEqual(g.bag,untouched.bag)
    }finally{g.exchange=exchange}
    g.tick=20
    assert.equal(action(g,take),true)
    assert.equal(g.bag.wall,1)
    assert.equal(g.cache[source].wall,undefined)
    assert.equal(g.campCommand?.worldRevision,1,'native pickup must commit the owner revision')
    const original=clone(g.campCommand)
    assert.equal(original.committed.length,1)
    const [{event,receipt}]=original.committed
    assert.equal(receipt.tick,20)
    assert.equal(receipt.cargo,'wall')
    assert.equal(receipt.count,1)
    assert.equal(receipt.world,JSON.stringify([GENERATOR_ID,seed,'world',1]))
    assert.equal(receipt.source,kit.id)
    assert.equal(receipt.remaining,0)
    assert.equal(event.cause,receipt.id)
    assert.equal(original.target.stock,0)
    const save=validateLocalCheckpoint(clone(g.snapshot()),seed)
    assert.deepEqual(save.campCommand,original)
    const text=await exportRun(save)
    const {world,progress}=await restoreWorld(text,options)
    const {g:restored,kit:again}=spawn(world,validateSurvivor(progress,seed))
    restored.tick=26
    const {id,actor,world:worldKey,kind,target,revision,payer,cargo,count}=receipt
    const ask={id,actor,world:worldKey,kind,target,revision,tick:26,payload:{payer,cargo,count}}
    const answer=replayLocalCamp(restored,ask)
    assert.equal(answer.ok,true,answer.reason)
    assert.deepEqual(answer.receipt,receipt)
    assert.deepEqual(answer.events,[])
    assert.equal(answer.next,restored.campCommand)
    const other=replayLocalCamp(restored,{...ask,payload:{...ask.payload,cargo:'wood'}})
    assert.equal(other.reason,'id_conflict')
    assert.deepEqual(other.receipt.prior,receipt)
    const stale=replayLocalCamp(restored,{...ask,id:id+'-later'})
    assert.equal(stale.reason,'stale_revision')
    assert.equal(stale.receipt.resync.remaining,0)
    assert.equal(stale.receipt.resync.revision,1)
    assert.equal(action(restored,take),false)
    assert.equal(restored.bag.wall,1)
    assert.equal(restored.cache[source].wall,undefined)
    assert.deepEqual(restored.snapshot().campCommand,original)
    assert.equal(moveAmount(restored,again,'wall',1),0)
    assert.equal(moveAmount(restored,again,'wood',1),1)
    assert.deepEqual(restored.snapshot().campCommand,original)
    for(const alter of [
      s=>s.campCommand.committed[0].receipt.cargo='food',
      s=>s.campCommand.committed[0].event.detail.count=2,
      s=>s.campCommand.worldRevision=0,
      s=>s.campCommand.target.stock=1,
      s=>s.campCommand.committed=[],
      s=>s.campCommand.grants[0].capacity=9,
      s=>s.cache[source].wall=1,
      s=>s.campCommand.world=JSON.stringify([GENERATOR_ID,seed==='0'?'00':'0','world',1])
    ]){
      const stale=clone(save)
      alter(stale)
      const before=clone(stale)
      assert.throws(()=>validateLocalCheckpoint(stale,seed))
      assert.throws(()=>validateSurvivor(stale,seed))
      assert.deepEqual(stale,before)
    }
    assert.deepEqual(save.campCommand,original)
    assert.deepEqual(restored.campCommand,original)
  })
}
