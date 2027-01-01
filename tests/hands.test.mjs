import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance,input} from './fixture.mjs'
import {useAction} from '../src/action-bar.js'
import {action,keyAction,packAction,menuAction} from '../src/server-actions.js'
import {applyFrame,encodeFrame} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {packing} from '../src/packing.js'

function play(){
  const g=world({testKit:false})
  g.readyAtSpawn()
  g.water=10
  return g
}

test('a shortcut equips water, the same key stows it and only a held drink can be used',()=>{
  const g=play(),before=packing(g),mass=g.load
  assert(!action(g,packAction('use','water')))
  assert(!action(g,menuAction('use','water')))
  assert(useAction(g,0))
  assert.equal(g.heldItem,'water')
  assert.equal(g.bag.water,2)
  assert.equal(g.water,10)
  assert.equal(g.load,mass)
  assert.deepEqual(packing(g),before)
  assert(action(g,keyAction('Digit1')))
  assert(!g.heldItem)
  assert.equal(g.bag.water,2)
  assert(action(g,packAction('hold','water')))
  assert(!action(g,packAction('use','beans')))
  assert(action(g,packAction('use','water')))
  assert.equal(g.bag.water,1)
  assert.equal(g.bag.empty,1)
  assert.equal(g.water,48)
  assert.equal(g.heldItem,'water')
})

test('the host checks the source again before an atomic pickup into hands',()=>{
  const g=play(),start=g.bag.water
  const drop=g.addDrop([0,1.1],'dropped',null,{water:2})
  const message=packAction('carry','water',drop,true)
  assert(!action(g,{...message,count:2}))
  assert(!g.heldItem)
  assert(action(g,message))
  assert.equal(g.heldItem,'water')
  assert.equal(g.bag.water,start+1)
  assert.equal(g.cache[drop.id].water,1)
  assert.equal(g.water,10)
  assert(g.holdItem('beans'))
  g.p=[45,0]
  assert(!action(g,message))
  assert.equal(g.heldItem,'beans')
  assert.equal(g.bag.water,start+1)
})

test('a short press cancels, one continuous hold takes one drink and cannot turn into a punch',()=>{
  const g=play()
  assert(useAction(g,0))
  const pressed={primary:true,hit:true}
  advance(g,.25,pressed)
  assert(g.handUse?.progress>0)
  assert(!g.attack)
  g.update(1/60,input)
  assert(!g.handUse)
  assert.equal(g.bag.water,2)
  advance(g,2.5,pressed)
  assert.equal(g.bag.water,1)
  assert.equal(g.bag.empty,1)
  g.update(1/60,input)
  advance(g,2.5,pressed)
  assert.equal(g.bag.water,undefined)
  assert.equal(g.bag.empty,2)
  assert(!g.heldItem&&!g.attack&&!g.melee.active)
})

test('changing hands cancels the hold, holsters weapons and clears a dropped last copy',()=>{
  const g=play()
  assert(g.give('sword')&&g.use('sword'))
  assert.equal(g.equip.blade,'sword')
  assert(useAction(g,0))
  assert(!g.equip.blade)
  advance(g,.25,{hit:true})
  assert(g.handUse)
  assert(g.use('sword'))
  assert(!g.heldItem&&!g.handUse)
  assert.equal(g.bag.water,2)
  assert.equal(g.equip.blade,'sword')
  assert(useAction(g,1))
  assert(g.drop('beans'))
  assert(!g.heldItem)
  assert(!action(g,packAction('hold','beans')))
})

test('held supplies round trip through a save and a dedicated frame without saving use progress',()=>{
  const g=play(),client=play()
  assert(useAction(g,0))
  advance(g,.3,{hit:true})
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  assert.equal(saved.heldItem,'water')
  assert(!saved.handUse)
  assert.equal(world({saved}).heldItem,'water')
  assert.throws(()=>validateSurvivor({...saved,heldItem:'absent'}),/held item/)
  assert(applyFrame(client,JSON.parse(encodeFrame(g,{}).raw),{}))
  assert.equal(client.heldItem,'water')
  assert.equal(client.bag.water,2)
  delete saved.heldItem
  assert(!world({saved:validateSurvivor(saved)}).heldItem)
})
